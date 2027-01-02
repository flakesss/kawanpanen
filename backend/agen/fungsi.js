const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const { pool, transaksi } = require('../db');
const { gagal, bacaGagal, isian } = require('../umum');
const { simulasi } = require('../hitung');
const { cariPembeli } = require('../pembeli');
const { skemaPembagian, muatPanen, kunciPanen, periksaPenawaran, buatRencana } = require('../stok');

const MAKS_LANGKAH = 8;

const skemaSkenario = z.array(z.object({
  jumlah_kg: isian.kg.positive(),
  lama_hari: z.int().min(0).max(60),
  harga_per_kg: isian.harga,
})).max(5);
const batas_tanggal = isian.tanggal.nullable().describe('Tanggal terakhir ikan harus terjual menurut tujuan petani, null jika tidak disebut');
const harga_terendah = isian.harga.nullable().describe('Harga terendah per kg menurut tujuan petani, null jika tidak disebut');

// Bentuk masukan tiap fungsi. Untuk definisi fungsi di model bahasa: z.toJSONSchema(skema.cari_pembeli, { io: 'input' }).
const skema = {
  ambil_preferensi: z.object({})
    .describe('Membaca tanggal hari ini, tujuan petani, harga terendah yang tersimpan, dan cara menahan ikan.'),
  cari_pembeli: z.object({ harga_minimal: isian.harga.optional() })
    .describe('Membaca sisa stok dan pembeli yang cocok, diurutkan dari untung terbesar. Pembeli yang pernah menolak tidak ikut.'),
  hitung_opsi_tahan: z.object({
    skenario: skemaSkenario.min(1), batas_tanggal: batas_tanggal.default(null), harga_terendah: harga_terendah.default(null),
  }).describe('Menghitung hasil tiap skenario menjual atau menahan ikan dan menandai yang melanggar tujuan.'),
  simpan_rencana: z.object({
    tafsir_tujuan: z.object({
      batas_tanggal, harga_terendah, prioritas: z.string().max(200).nullable().describe('Hal yang diutamakan petani, misalnya jumlah_besar'),
    }),
    pembagian: skemaPembagian,
    skenario: skemaSkenario.default([]),
    alasan: z.string().trim().min(1).max(2000),
    peringatan: z.array(z.string().max(300)).max(10).default([]),
  }).describe('Menyimpan satu usulan rencana untuk disetujui petani. Pembagian boleh kosong jika tidak ada pembeli yang cocok.'),
};

// Angka hasil selalu dihitung di sini dari masukan skenario, bukan diambil dari tulisan model.
function hitungSkenario(panen, daftar, tujuan) {
  const cara = panen.tertahan ?? panen.preferensi;
  const keadaan = {
    ongkos_kirim_per_kg: panen.ongkos_kirim_per_kg,
    biaya_per_hari: cara.biaya_per_hari ?? 0,
    susut_persen_per_hari: cara.susut_persen_per_hari ?? 1,
    rata_mati_kg: panen.tertahan?.rata_mati_kg ?? 0,
    bobot_kg: panen.tertahan?.bobot_kg ?? panen.stok_bisa_dijual_kg,
    tanggal: panen.tanggal_kirim,
  };
  const terendah = Math.max(panen.preferensi.harga_terendah ?? 0, tujuan.harga_terendah ?? 0);
  return daftar.map((s) => {
    if (s.jumlah_kg > panen.stok_bisa_dijual_kg) throw gagal(409, `Skenario melebihi stok ${panen.stok_bisa_dijual_kg} kg`);
    return simulasi(keadaan, s, { batas_tanggal: tujuan.batas_tanggal, harga_terendah: terendah });
  });
}

// Empat fungsi yang sudah terikat ke satu panen, sehingga agen tidak bisa membuka data petani lain.
function buatFungsi({ panenId, pemicu, rencanaAwalId, penawaranPemicuId, penyusunanKe, sinyal }) {
  const sesi = randomUUID();
  let langkah = 0;
  let rencanaId = null;

  const isi = {
    async ambil_preferensi() {
      const { hari_ini, tujuan, preferensi } = await muatPanen(pool, panenId);
      return { hari_ini, tujuan, ...preferensi };
    },

    async cari_pembeli({ harga_minimal }) {
      const panen = await muatPanen(pool, panenId);
      const { stok_bisa_dijual_kg, tanggal_kirim } = panen;
      return { stok_bisa_dijual_kg, tanggal_kirim, pembeli: await cariPembeli(pool, panen, harga_minimal) };
    },

    async hitung_opsi_tahan({ skenario, ...tujuan }) {
      const panen = await muatPanen(pool, panenId);
      return { tertahan: panen.tertahan, skenario: hitungSkenario(panen, skenario, tujuan) };
    },

    async simpan_rencana({ tafsir_tujuan, pembagian, skenario, alasan, peringatan }) {
      if (rencanaId) throw gagal(409, 'Rencana sudah disimpan, satu pemicu hanya menghasilkan satu rencana');
      rencanaId = await transaksi(async (client) => {
        const panen = await kunciPanen(client, panenId);
        const batas = tafsir_tujuan.batas_tanggal;
        if (pembagian.length && batas && panen.tanggal_kirim > batas) {
          throw gagal(400, `Ikan paling cepat dikirim ${panen.tanggal_kirim}, melewati batas ${batas}`);
        }
        await periksaPenawaran(client, panen, pembagian, tafsir_tujuan.harga_terendah);
        const rencana = await buatRencana(client, panen, {
          pemicu,
          rencana_awal_id: rencanaAwalId,
          penawaran_pemicu_id: penawaranPemicuId,
          penyusunan_ke: penyusunanKe,
          tafsir_tujuan,
          skenario: hitungSkenario(panen, skenario, tafsir_tujuan),
          alasan,
          peringatan,
        }, pembagian);
        return rencana.id;
      });
      return { rencana_id: rencanaId, status: 'menunggu' };
    },
  };

  const catat = (nama) => async (masukan = {}) => {
    sinyal.throwIfAborted();
    const nomor = ++langkah;
    if (nomor > MAKS_LANGKAH) throw gagal(409, `Agen hanya boleh memanggil ${MAKS_LANGKAH} fungsi`);

    let hasil;
    try {
      hasil = await isi[nama](skema[nama].parse(masukan));
    } catch (err) {
      const dikenal = bacaGagal(err);
      if (!dikenal) throw err;
      hasil = { gagal: dikenal.pesan }; // dibaca agen supaya ia bisa memperbaiki pilihannya
    }
    await pool.query(
      `INSERT INTO riwayat_agen (panen_id, sesi, pemicu, langkah, fungsi, masukan, hasil)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [panenId, sesi, pemicu, nomor, nama, JSON.stringify(masukan), JSON.stringify(hasil)],
    );
    return hasil;
  };

  // Model bisa memanggil beberapa fungsi sekaligus. Dikerjakan bergantian supaya catatannya urut dan rencana tidak tersimpan dua kali.
  let giliran = Promise.resolve();
  const bergantian = (jalankan) => (masukan) => {
    const hasil = giliran.then(() => jalankan(masukan));
    giliran = hasil.catch(() => {});
    return hasil;
  };

  const fungsi = Object.fromEntries(Object.keys(skema).map((nama) => [nama, bergantian(catat(nama))]));
  return { fungsi, sudahMenyimpan: () => rencanaId !== null };
}

module.exports = { skema, buatFungsi };
