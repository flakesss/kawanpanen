const { Router } = require('express');
const { z } = require('zod');
const { pool, transaksi } = require('../db');
const { gagal, hariIni, ambilId, isian } = require('../umum');
const { wajibMasuk } = require('../auth');
const { selisihHari, harga, untung } = require('../hitung');
const { cariPembeli } = require('../pembeli');
const { skemaPembagian, muatPanen, kunciPanen, pilihSendiri, perbaruiTahap } = require('../stok');
const { picuAgen, picuDiBelakang, agenBerjalan } = require('../agen/pemicu');

const rute = Router();
rute.use(wajibMasuk('petani'));

const skemaPanen = z.object({
  berat_kg: isian.kg.positive(),
  ukuran: isian.teks,
  lokasi: isian.teks,
  lat: isian.lat,
  lng: isian.lng,
  tanggal_siap: isian.tanggal.refine((t) => t >= hariIni(), 'Tanggal siap panen sudah lewat'),
  biaya_bibit: isian.biaya.default(0),
  biaya_pakan: isian.biaya.default(0),
  biaya_listrik: isian.biaya.default(0),
  biaya_vitamin: isian.biaya.default(0),
  biaya_lain: isian.biaya.default(0),
  target_untung_per_kg: isian.biaya.default(1000),
  ongkos_kirim_per_kg: isian.biaya.default(1000),
  tujuan: isian.tujuan.optional(),
  harga_terendah: isian.harga.optional(),
});

const skemaTertahan = z.object({
  tanggal_mulai: isian.tanggal,
  cara_tahan: isian.teks,
  biaya_per_hari: isian.biaya,
  susut_persen_per_hari: z.number().min(0).max(100).multipleOf(0.01).default(1),
  harga_perkiraan: isian.harga,
  batas_hari: z.int().min(1).max(365).default(14),
  harga_terendah: isian.harga.optional(),
});

// Isi halaman petani. Semua POST milik petani membalas bentuk yang sama, jadi frontend cukup mengenal satu bentuk.
async function detailPanen(id, petaniId) {
  // Dibaca sebelum datanya. Jika sesudahnya, agen yang selesai di sela itu membuat frontend berhenti memuat ulang dengan rencana lama.
  const agen_berjalan = agenBerjalan(id);
  const panen = await muatPanen(pool, id, petaniId);
  const [calon_pembeli, { rows: [rencana] }, { rows: penawaran }] = await Promise.all([
    cariPembeli(pool, panen),
    pool.query('SELECT * FROM rencana WHERE panen_id = $1 ORDER BY id DESC LIMIT 1', [id]),
    pool.query(
      `SELECT w.*, u.nama, u.jenis_pembeli
       FROM penawaran w
       JOIN rencana r ON r.id = w.rencana_id
       JOIN kebutuhan k ON k.id = w.kebutuhan_id
       JOIN pengguna u ON u.id = k.pembeli_id
       WHERE r.panen_id = $1 ORDER BY w.id`,
      [id],
    ),
  ]);
  for (const w of penawaran) w.untung = untung(panen, w.jumlah_kg, w.harga_per_kg);

  return {
    ...panen,
    hitungan: harga(panen),
    calon_pembeli,
    rencana: rencana ? { ...rencana, penawaran: penawaran.filter((w) => w.rencana_id === rencana.id) } : null,
    penawaran: penawaran.filter((w) => w.status !== 'draf'),
    agen_berjalan,
  };
}

rute.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM panen WHERE petani_id = $1 ORDER BY id DESC', [req.pengguna.id]);
  res.json(rows);
});

rute.post('/', async (req, res) => {
  const p = skemaPanen.parse(req.body);
  const id = await transaksi(async (client) => {
    if (p.harga_terendah) await client.query('UPDATE pengguna SET harga_terendah = $1 WHERE id = $2', [p.harga_terendah, req.pengguna.id]);
    const { rows: [panen] } = await client.query(
      `INSERT INTO panen (petani_id, berat_kg, sisa_kg, ukuran, lokasi, lat, lng, tanggal_siap,
         biaya_bibit, biaya_pakan, biaya_listrik, biaya_vitamin, biaya_lain,
         target_untung_per_kg, ongkos_kirim_per_kg, tujuan)
       VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
      [req.pengguna.id, p.berat_kg, p.ukuran, p.lokasi, p.lat, p.lng, p.tanggal_siap,
        p.biaya_bibit, p.biaya_pakan, p.biaya_listrik, p.biaya_vitamin, p.biaya_lain,
        p.target_untung_per_kg, p.ongkos_kirim_per_kg, p.tujuan || null],
    );
    return panen.id;
  });
  res.status(201).json(await detailPanen(id, req.pengguna.id));
});

rute.get('/:id', async (req, res) => {
  const id = ambilId(req);
  const detail = await detailPanen(id, req.pengguna.id);
  // Sisa hari berkurang walaupun petani tidak mencatat, jadi tahap juga diperiksa saat halaman dibuka.
  if (detail.status === 'tertahan' && await perbaruiTahap(pool, detail)) {
    picuDiBelakang(id, 'tahap_berubah');
    detail.agen_berjalan = true;
  }
  res.json(detail);
});

// Tanpa penawaran: agen yang menyusun rencana. Dengan penawaran: petani memilih pembeli sendiri.
rute.post('/:id/rencana', async (req, res) => {
  const id = ambilId(req);
  const { tujuan, harga_terendah, penawaran } = z.object({
    tujuan: isian.tujuan.optional(),
    harga_terendah: isian.harga.optional(),
    penawaran: skemaPembagian.min(1).optional(),
  }).parse(req.body ?? {});

  if (penawaran) {
    await pilihSendiri(id, req.pengguna.id, penawaran);
  } else {
    await muatPanen(pool, id, req.pengguna.id); // 404 jika bukan miliknya
    if (harga_terendah) await pool.query('UPDATE pengguna SET harga_terendah = $1 WHERE id = $2', [harga_terendah, req.pengguna.id]);
    if (tujuan !== undefined) await pool.query('UPDATE panen SET tujuan = $1 WHERE id = $2', [tujuan || null, id]);
    await picuAgen(id, 'permintaan_petani');
  }
  res.json(await detailPanen(id, req.pengguna.id));
});

// Menandai panen tertahan, atau memperbaiki angkanya jika sudah ditandai.
rute.post('/:id/tertahan', async (req, res) => {
  const id = ambilId(req);
  const t = skemaTertahan.parse(req.body);
  await transaksi(async (client) => {
    const panen = await kunciPanen(client, id, req.pengguna.id);
    if (panen.status === 'terjual' || panen.sisa_kg <= 0) throw gagal(409, 'Semua stok sudah terjual atau dijanjikan');
    if (panen.tertahan?.catatan.some((c) => c.tanggal < t.tanggal_mulai)) throw gagal(400, 'Sudah ada catatan harian sebelum tanggal mulai itu');

    // berat_awal_kg sengaja tidak ikut diperbarui, karena susut dihitung dari berat saat pertama ditahan.
    await client.query(
      `INSERT INTO panen_tertahan (panen_id, tanggal_mulai, berat_awal_kg, cara_tahan, biaya_per_hari,
         susut_persen_per_hari, harga_perkiraan, batas_hari, tahap)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1)
       ON CONFLICT (panen_id) DO UPDATE SET
         tanggal_mulai = EXCLUDED.tanggal_mulai, cara_tahan = EXCLUDED.cara_tahan, biaya_per_hari = EXCLUDED.biaya_per_hari,
         susut_persen_per_hari = EXCLUDED.susut_persen_per_hari, harga_perkiraan = EXCLUDED.harga_perkiraan, batas_hari = EXCLUDED.batas_hari`,
      [id, t.tanggal_mulai, panen.sisa_kg, t.cara_tahan, t.biaya_per_hari, t.susut_persen_per_hari, t.harga_perkiraan, t.batas_hari],
    );
    await client.query(`UPDATE panen SET status = 'tertahan' WHERE id = $1`, [id]);
    await client.query( // diingat untuk panen berikutnya
      `UPDATE pengguna SET cara_tahan = $1, biaya_tahan_per_hari = $2, susut_persen_per_hari = $3,
         harga_terendah = COALESCE($4, harga_terendah) WHERE id = $5`,
      [t.cara_tahan, t.biaya_per_hari, t.susut_persen_per_hari, t.harga_terendah ?? null, req.pengguna.id],
    );
    await perbaruiTahap(client, await muatPanen(client, id));
  });
  picuDiBelakang(id, 'panen_tertahan');
  res.json(await detailPanen(id, req.pengguna.id));
});

rute.post('/:id/catatan-harian', async (req, res) => {
  const id = ambilId(req);
  const { tanggal, mati_kg } = z.object({ tanggal: isian.tanggal, mati_kg: isian.kg.min(0) }).parse(req.body);
  const tahap_berubah = await transaksi(async (client) => {
    const { status, tertahan } = await kunciPanen(client, id, req.pengguna.id);
    if (status !== 'tertahan') throw gagal(409, 'Panen ini tidak sedang ditahan');
    // Tanggal maju boleh untuk mempercepat demo, tetapi salah ketik tahun harus tertangkap karena catatan tidak bisa dihapus.
    const hariKe = selisihHari(tertahan.tanggal_mulai, tanggal);
    if (hariKe < 0 || (tanggal > hariIni() && hariKe > tertahan.batas_hari)) throw gagal(400, 'Tanggal catatan di luar masa ikan ditahan');
    if (mati_kg > tertahan.berat_awal_kg) throw gagal(400, `Ikan mati melebihi berat yang ditahan, yaitu ${tertahan.berat_awal_kg} kg`);
    await client.query(
      `INSERT INTO catatan_harian (panen_id, tanggal, mati_kg) VALUES ($1, $2, $3)
       ON CONFLICT (panen_id, tanggal) DO UPDATE SET mati_kg = EXCLUDED.mati_kg`,
      [id, tanggal, mati_kg],
    );
    return perbaruiTahap(client, await muatPanen(client, id));
  });
  if (tahap_berubah) picuDiBelakang(id, 'tahap_berubah');
  res.json({ ...(await detailPanen(id, req.pengguna.id)), tahap_berubah });
});

rute.get('/:id/riwayat-agen', async (req, res) => {
  const { id } = await muatPanen(pool, ambilId(req), req.pengguna.id);
  const { rows } = await pool.query(
    'SELECT sesi, pemicu, langkah, fungsi, masukan, hasil, waktu FROM riwayat_agen WHERE panen_id = $1 ORDER BY id',
    [id],
  );
  res.json(rows);
});

module.exports = { rute, detailPanen };
