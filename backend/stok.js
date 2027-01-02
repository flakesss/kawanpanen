const { z } = require('zod');
const { transaksi } = require('./db');
const { gagal, hariIni, rupiah, isian } = require('./umum');
const { bulatKg, harga, kondisiTahan, stokBisaDijual } = require('./hitung');
const { cariPembeli } = require('./pembeli');

// Daftar penawaran, baik dari petani yang memilih sendiri maupun dari agen.
const skemaPembagian = z.array(z.object({
  kebutuhan_id: z.int32().positive(),
  jumlah_kg: isian.kg.positive(),
  harga_per_kg: isian.harga,
})).max(50).refine(
  (daftar) => new Set(daftar.map((p) => p.kebutuhan_id)).size === daftar.length,
  'Satu kebutuhan cukup satu penawaran',
);

// Baris panen ditambah memori petani, kondisi tertahan, stok yang bisa dijual, dan tanggal kirim tercepat.
async function muatPanen(db, id, petaniId = null) {
  const { rows: [baris] } = await db.query(
    `SELECT p.*,
            (SELECT json_build_object(
               'harga_terendah', u.harga_terendah, 'cara_tahan', u.cara_tahan,
               'biaya_per_hari', u.biaya_tahan_per_hari, 'susut_persen_per_hari', u.susut_persen_per_hari)
             FROM pengguna u WHERE u.id = p.petani_id) AS preferensi,
            (SELECT to_json(t) FROM panen_tertahan t WHERE t.panen_id = p.id) AS tahan,
            (SELECT COALESCE(json_agg(c ORDER BY c.tanggal), '[]') FROM catatan_harian c WHERE c.panen_id = p.id) AS catatan
     FROM panen p
     WHERE p.id = $1 AND ($2::int IS NULL OR p.petani_id = $2)`,
    [id, petaniId],
  );
  if (!baris) throw gagal(404, 'Panen tidak ditemukan');

  const { tahan, catatan, ...panen } = baris;
  panen.tertahan = tahan && { ...tahan, ...kondisiTahan(baris, hariIni()), catatan };
  // Waktu panen tertahan mengikuti catatan terakhir, supaya demo yang dipercepat tetap konsisten.
  panen.hari_ini = panen.tertahan?.tanggal ?? hariIni();
  panen.stok_bisa_dijual_kg = stokBisaDijual(panen);
  // Ikan tertahan bisa dikirim hari itu juga, panen biasa menunggu tanggal siap.
  panen.tanggal_kirim = tahan || panen.tanggal_siap < panen.hari_ini ? panen.hari_ini : panen.tanggal_siap;
  return panen;
}

// Mengunci panen sampai transaksi selesai. Isinya dibaca sesudah terkunci supaya angkanya pasti terbaru.
async function kunciPanen(client, id, petaniId) {
  await client.query('SELECT 1 FROM panen WHERE id = $1 FOR UPDATE', [id]);
  return muatPanen(client, id, petaniId);
}

// Satu-satunya tempat aturan penawaran diperiksa. Mengembalikan jumlah kg seluruhnya.
async function periksaPenawaran(db, panen, penawaran, hargaTerendahTujuan) {
  const total = bulatKg(penawaran.reduce((jumlah, p) => jumlah + p.jumlah_kg, 0));
  if (total > panen.stok_bisa_dijual_kg) throw gagal(409, `Stok yang bisa dijual tinggal ${panen.stok_bisa_dijual_kg} kg`);

  // Jika harga terendah pada tujuan dan memori berbeda, yang lebih tinggi berlaku.
  const terendah = Math.max(panen.preferensi.harga_terendah ?? 0, hargaTerendahTujuan ?? 0);
  const calon = new Map((await cariPembeli(db, panen)).map((c) => [c.kebutuhan_id, c]));
  for (const p of penawaran) {
    if (p.harga_per_kg < terendah) throw gagal(400, `Harga ${rupiah(p.harga_per_kg)}/kg di bawah harga terendah ${rupiah(terendah)}/kg`);
    const c = calon.get(p.kebutuhan_id);
    if (!c) throw gagal(409, `Kebutuhan nomor ${p.kebutuhan_id} tidak bisa ditawari: tanggalnya tidak cocok, sudah terpenuhi, atau pembelinya pernah menolak`);
    if (p.harga_per_kg > c.harga_per_kg) throw gagal(400, `${c.nama} membeli paling tinggi ${rupiah(c.harga_per_kg)}/kg`);
    if (p.jumlah_kg > c.butuh_kg) throw gagal(409, `${c.nama} hanya membutuhkan ${c.butuh_kg} kg lagi`);
  }
  return total;
}

async function tulisPenawaran(client, rencanaId, penawaran, jadwalKirim, status) {
  for (const p of penawaran) {
    await client.query(
      `INSERT INTO penawaran (rencana_id, kebutuhan_id, jumlah_kg, harga_per_kg, jadwal_kirim, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [rencanaId, p.kebutuhan_id, p.jumlah_kg, p.harga_per_kg, jadwalKirim, status],
    );
  }
}

// Menyimpan rencana baru beserta draf penawarannya. Rencana lama yang belum dijawab menjadi 'diganti'.
async function buatRencana(client, panen, rencana, draf) {
  const { minimum } = harga(panen);
  const peringatan = [...(rencana.peringatan ?? [])];
  if (draf.some((p) => p.harga_per_kg < minimum)) peringatan.push(`Ada penawaran di bawah harga minimum ${rupiah(minimum)}/kg`);

  await client.query(`UPDATE rencana SET status = 'diganti' WHERE panen_id = $1 AND status = 'menunggu'`, [panen.id]);
  const { rows: [baru] } = await client.query(
    `INSERT INTO rencana (panen_id, pemicu, rencana_awal_id, penyusunan_ke, tafsir_tujuan, skenario, alasan, peringatan, status, penawaran_pemicu_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [panen.id, rencana.pemicu, rencana.rencana_awal_id ?? null, rencana.penyusunan_ke ?? 0,
      JSON.stringify(rencana.tafsir_tujuan ?? {}), JSON.stringify(rencana.skenario ?? []),
      rencana.alasan, peringatan, rencana.status ?? 'menunggu', rencana.penawaran_pemicu_id ?? null],
  );
  await tulisPenawaran(client, baru.id, draf, panen.tanggal_kirim, 'draf');
  return baru;
}

// Memeriksa ulang, memotong stok, lalu mengganti draf dengan penawaran yang benar-benar terkirim ke pembeli.
async function kirimPenawaran(client, panen, rencana, penawaran) {
  // Kebutuhan ikut dikunci karena pembeli yang sama bisa diperebutkan panen lain. NO KEY supaya tidak saling mengunci
  // dengan agen yang sedang menyimpan draf untuk kebutuhan yang sama.
  await client.query('SELECT 1 FROM kebutuhan WHERE id = ANY($1) ORDER BY id FOR NO KEY UPDATE', [penawaran.map((p) => p.kebutuhan_id)]);
  const total = await periksaPenawaran(client, panen, penawaran, rencana.tafsir_tujuan.harga_terendah);
  await client.query('UPDATE panen SET sisa_kg = sisa_kg - $1 WHERE id = $2', [total, panen.id]);
  await client.query('DELETE FROM penawaran WHERE rencana_id = $1', [rencana.id]);
  await tulisPenawaran(client, rencana.id, penawaran, panen.tanggal_kirim, 'terkirim');
}

// Jawaban petani atas rencana agen: 'setujui', 'ubah' (dengan pilihan sendiri), atau 'tolak'.
function putuskanRencana(id, petaniId, keputusan, pilihan) {
  return transaksi(async (client) => {
    const { rows: [asal] } = await client.query(
      'SELECT r.panen_id FROM rencana r JOIN panen p ON p.id = r.panen_id WHERE r.id = $1 AND p.petani_id = $2',
      [id, petaniId],
    );
    if (!asal) throw gagal(404, 'Rencana tidak ditemukan');
    const panen = await kunciPanen(client, asal.panen_id);

    // Syarat status lama membuat tombol aman ditekan dua kali.
    const { rows: [rencana] } = await client.query(
      `UPDATE rencana SET status = $1 WHERE id = $2 AND status = 'menunggu' RETURNING *`,
      [keputusan === 'tolak' ? 'ditolak' : 'disetujui', id],
    );
    if (!rencana) throw gagal(409, 'Rencana ini sudah diproses atau sudah diganti');

    if (keputusan !== 'tolak') {
      const { rows: draf } = await client.query('SELECT kebutuhan_id, jumlah_kg, harga_per_kg FROM penawaran WHERE rencana_id = $1', [id]);
      await kirimPenawaran(client, panen, rencana, keputusan === 'ubah' ? pilihan : draf);
    }
    return panen.id;
  });
}

// Petani memilih pembeli tanpa agen. Menekan kirim sudah berarti menyetujui.
function pilihSendiri(panenId, petaniId, penawaran) {
  return transaksi(async (client) => {
    const panen = await kunciPanen(client, panenId, petaniId);
    const rencana = await buatRencana(
      client, panen, { pemicu: 'pilihan_petani', alasan: 'Dipilih sendiri oleh petani.', status: 'disetujui' }, [],
    );
    await kirimPenawaran(client, panen, rencana, penawaran);
  });
}

// Terima, tolak, dan batal oleh pembeli. Selain diterima, stok kembali ke petani.
function ubahPenawaran(id, pembeliId, dari, ke) {
  return transaksi(async (client) => {
    const { rows: [asal] } = await client.query(
      `SELECT r.panen_id, COALESCE(r.rencana_awal_id, r.id) AS rencana_awal_id
       FROM penawaran w
       JOIN rencana r ON r.id = w.rencana_id
       JOIN kebutuhan k ON k.id = w.kebutuhan_id
       WHERE w.id = $1 AND k.pembeli_id = $2 AND w.status <> 'draf'`,
      [id, pembeliId],
    );
    if (!asal) throw gagal(404, 'Penawaran tidak ditemukan');
    await client.query('SELECT 1 FROM panen WHERE id = $1 FOR UPDATE', [asal.panen_id]);

    const { rows: [penawaran] } = await client.query(
      `UPDATE penawaran SET status = $1 WHERE id = $2 AND status = $3
       RETURNING id, kebutuhan_id, jumlah_kg, harga_per_kg, jadwal_kirim, status`,
      [ke, id, dari],
    );
    if (!penawaran) throw gagal(409, 'Penawaran ini sudah diproses');
    if (ke !== 'diterima') {
      await client.query('UPDATE panen SET sisa_kg = sisa_kg + $1 WHERE id = $2', [penawaran.jumlah_kg, asal.panen_id]);
      // Ikan yang batal dibeli ikut ditahan. Tanpa ini nilai dan sisa harinya dihitung dari berat yang lama.
      await client.query(
        `UPDATE panen_tertahan t SET berat_awal_kg = p.sisa_kg FROM panen p
         WHERE p.id = $1 AND t.panen_id = p.id AND t.berat_awal_kg < p.sisa_kg`,
        [asal.panen_id],
      );
    }
    const panen = await muatPanen(client, asal.panen_id);
    await perbaruiStatusPanen(client, panen);
    // Penolakan dan pembatalan sudah memicu agen, jadi tahap yang ikut berubah cukup disimpan.
    if (ke !== 'diterima' && panen.tertahan) await perbaruiTahap(client, panen);
    return { penawaran, ...asal };
  });
}

// 'terjual' jika stok habis, ada yang diterima, dan tidak ada lagi jawaban pembeli yang ditunggu.
async function perbaruiStatusPanen(client, { id, tertahan, stok_bisa_dijual_kg }) {
  const { rows: [{ ditunggu, diterima }] } = await client.query(
    `SELECT bool_or(w.status = 'terkirim') AS ditunggu, bool_or(w.status = 'diterima') AS diterima
     FROM penawaran w JOIN rencana r ON r.id = w.rencana_id WHERE r.panen_id = $1`,
    [id],
  );
  const terjual = stok_bisa_dijual_kg === 0 && diterima && !ditunggu;
  await client.query('UPDATE panen SET status = $1 WHERE id = $2', [terjual ? 'terjual' : tertahan ? 'tertahan' : 'aktif', id]);
}

// Menyimpan tahap panen tertahan. Hasilnya true jika tahapnya berubah.
async function perbaruiTahap(db, { id, tertahan }) {
  const { rowCount } = await db.query('UPDATE panen_tertahan SET tahap = $1 WHERE panen_id = $2 AND tahap <> $1', [tertahan.tahap, id]);
  return rowCount === 1;
}

module.exports = {
  skemaPembagian, muatPanen, kunciPanen, periksaPenawaran, buatRencana, putuskanRencana, pilihSendiri, ubahPenawaran, perbaruiTahap,
};
