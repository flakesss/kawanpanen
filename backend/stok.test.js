// Uji stok terhadap database pada .env. Jalankan: node --test stok.test.js
// Hanya memakai baris yang dibuatnya sendiri dan menghapusnya di akhir, jadi data demo tidak berubah.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pool, transaksi } = require('./db');
const { hariIni } = require('./umum');
const { muatPanen, kunciPanen, buatRencana, putuskanRencana, pilihSendiri, ubahPenawaran, perbaruiTahap } = require('./stok');
const { buatFungsi } = require('./agen/fungsi');

let petani, pembeliA, pembeliB;

before(async () => {
  const buat = async (nama, peran, jenis) => (await pool.query(
    'INSERT INTO pengguna (nama, peran, lokasi, jenis_pembeli, harga_terendah) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [nama, peran, 'Uji', jenis, peran === 'petani' ? 12_000 : null],
  )).rows[0].id;
  petani = await buat('Uji Petani', 'petani', null);
  pembeliA = await buat('Uji Pembeli A', 'pembeli', 'katering');
  pembeliB = await buat('Uji Pembeli B', 'pembeli', 'pedagang');
});

after(async () => {
  const pembeli = [pembeliA, pembeliB];
  await pool.query('DELETE FROM penawaran WHERE kebutuhan_id IN (SELECT id FROM kebutuhan WHERE pembeli_id = ANY($1))', [pembeli]);
  await pool.query('DELETE FROM kebutuhan WHERE pembeli_id = ANY($1)', [pembeli]);
  await pool.query('DELETE FROM rencana WHERE panen_id IN (SELECT id FROM panen WHERE petani_id = $1)', [petani]);
  await pool.query('DELETE FROM riwayat_agen WHERE panen_id IN (SELECT id FROM panen WHERE petani_id = $1)', [petani]);
  await pool.query('DELETE FROM catatan_harian WHERE panen_id IN (SELECT id FROM panen WHERE petani_id = $1)', [petani]);
  await pool.query('DELETE FROM panen_tertahan WHERE panen_id IN (SELECT id FROM panen WHERE petani_id = $1)', [petani]);
  await pool.query('DELETE FROM panen WHERE petani_id = $1', [petani]);
  await pool.query('DELETE FROM pengguna WHERE id = ANY($1)', [[petani, ...pembeli]]);
  await pool.end();
});

const buatPanen = async () => (await pool.query(
  `INSERT INTO panen (petani_id, berat_kg, sisa_kg, ukuran, lokasi, lat, lng, tanggal_siap, biaya_pakan)
   VALUES ($1, 400, 400, 'Uji', 'Uji', -7.3, 108.3, $2, 7000000) RETURNING id`,
  [petani, hariIni()],
)).rows[0].id;

const buatKebutuhan = async (pembeli, kg = 300) => (await pool.query(
  `INSERT INTO kebutuhan (pembeli_id, jumlah_kg, harga_maks_per_kg, lokasi, lat, lng, tanggal_mulai, tanggal_selesai)
   VALUES ($1, $2, 22000, 'Uji', -7.3, 108.3, $3, $3) RETURNING id`,
  [pembeli, kg, hariIni()],
)).rows[0].id;

const tawar = (kebutuhan_id, jumlah_kg, harga_per_kg = 20_000) => [{ kebutuhan_id, jumlah_kg, harga_per_kg }];

// Rencana yang menunggu persetujuan, seperti yang dibuat agen.
const usulkan = (panenId, draf) => transaksi(async (client) => {
  const panen = await kunciPanen(client, panenId);
  return (await buatRencana(client, panen, { pemicu: 'permintaan_petani', alasan: 'Uji' }, draf)).id;
});

const sisa = async (panenId) => (await muatPanen(pool, panenId)).sisa_kg;
const nomorPenawaran = async (rencanaId) => (await pool.query('SELECT id FROM penawaran WHERE rencana_id = $1', [rencanaId])).rows[0].id;

// Menjalankan semuanya bersamaan dan memastikan tepat satu yang berhasil, sisanya 409.
async function tepatSatuBerhasil(...pekerjaan) {
  const hasil = await Promise.allSettled(pekerjaan);
  assert.equal(hasil.filter((h) => h.status === 'fulfilled').length, 1);
  for (const h of hasil) if (h.status === 'rejected') assert.equal(h.reason.status, 409, h.reason.message);
}

test('uji 2 dan 4: stok 400, disetujui 300, diterima, lalu dibatalkan', async () => {
  const panen = await buatPanen();
  const rencana = await usulkan(panen, tawar(await buatKebutuhan(pembeliA), 300));
  assert.equal(await sisa(panen), 400, 'draf belum memakai stok');

  await putuskanRencana(rencana, petani, 'setujui');
  assert.equal(await sisa(panen), 100);

  const nomor = await nomorPenawaran(rencana);
  const { penawaran } = await ubahPenawaran(nomor, pembeliA, 'terkirim', 'diterima');
  assert.equal(penawaran.jadwal_kirim, hariIni());
  assert.equal(await sisa(panen), 100);

  await ubahPenawaran(nomor, pembeliA, 'diterima', 'dibatalkan');
  assert.equal(await sisa(panen), 400);
});

test('tombol yang ditekan berkali-kali hanya berlaku sekali', async () => {
  const panen = await buatPanen();
  const rencana = await usulkan(panen, tawar(await buatKebutuhan(pembeliA), 100));
  const setujui = () => putuskanRencana(rencana, petani, 'setujui');
  await tepatSatuBerhasil(setujui(), setujui(), setujui());
  assert.equal(await sisa(panen), 300);

  const nomor = await nomorPenawaran(rencana);
  const tolak = () => ubahPenawaran(nomor, pembeliA, 'terkirim', 'ditolak');
  await tepatSatuBerhasil(tolak(), tolak(), tolak());
  assert.equal(await sisa(panen), 400);
});

test('uji 6: dua persetujuan berebut stok yang sama', async () => {
  const panen = await buatPanen();
  const [a, b] = [await buatKebutuhan(pembeliA), await buatKebutuhan(pembeliB)];
  await tepatSatuBerhasil(pilihSendiri(panen, petani, tawar(a, 300)), pilihSendiri(panen, petani, tawar(b, 300)));
  assert.equal(await sisa(panen), 100);
});

test('dua panen berebut pembeli yang sama', async () => {
  const [satu, dua] = [await buatPanen(), await buatPanen()];
  const kebutuhan = await buatKebutuhan(pembeliA, 300);
  await tepatSatuBerhasil(pilihSendiri(satu, petani, tawar(kebutuhan, 200)), pilihSendiri(dua, petani, tawar(kebutuhan, 200)));
  assert.equal(await sisa(satu) + await sisa(dua), 600);
});

test('dua pembeli terakhir menerima bersamaan: panen menjadi terjual', async () => {
  const panen = await buatPanen();
  const pilihan = [...tawar(await buatKebutuhan(pembeliA), 250), ...tawar(await buatKebutuhan(pembeliB), 150)];
  await pilihSendiri(panen, petani, pilihan);
  const { rows } = await pool.query('SELECT w.id FROM penawaran w JOIN rencana r ON r.id = w.rencana_id WHERE r.panen_id = $1 ORDER BY w.id', [panen]);
  await Promise.all([
    ubahPenawaran(rows[0].id, pembeliA, 'terkirim', 'diterima'),
    ubahPenawaran(rows[1].id, pembeliB, 'terkirim', 'diterima'),
  ]);
  assert.equal((await muatPanen(pool, panen)).status, 'terjual');

  await ubahPenawaran(rows[1].id, pembeliB, 'diterima', 'dibatalkan');
  const { status, sisa_kg } = await muatPanen(pool, panen);
  assert.deepEqual([status, sisa_kg], ['aktif', 150]);
});

test('pesanan batal sesudah ikan ditahan: nilai dan tahap dihitung dari semua ikan', async () => {
  const panen = await buatPanen();
  const rencana = await usulkan(panen, tawar(await buatKebutuhan(pembeliA), 300));
  await putuskanRencana(rencana, petani, 'setujui');
  const nomor = await nomorPenawaran(rencana);
  await ubahPenawaran(nomor, pembeliA, 'terkirim', 'diterima');

  // Sisanya 100 kg ditahan dan 30 kg mati, jadi sudah tahap 3.
  await pool.query(
    `INSERT INTO panen_tertahan (panen_id, tanggal_mulai, berat_awal_kg, cara_tahan, biaya_per_hari, harga_perkiraan, tahap)
     VALUES ($1, $2, 100, 'Uji', 40000, 18000, 3)`,
    [panen, hariIni()],
  );
  await pool.query('INSERT INTO catatan_harian (panen_id, tanggal, mati_kg) VALUES ($1, $2, 30)', [panen, hariIni()]);
  const angka = ({ stok_bisa_dijual_kg, tertahan }) => [stok_bisa_dijual_kg, tertahan.bobot_kg, tertahan.nilai_hari_ini, tertahan.tahap];
  assert.deepEqual(angka(await muatPanen(pool, panen)), [70, 70, 1_190_000, 3]);

  await ubahPenawaran(nomor, pembeliA, 'diterima', 'dibatalkan');
  const sesudah = await muatPanen(pool, panen);
  assert.deepEqual(angka(sesudah), [370, 370, 6_290_000, 2]);
  assert.equal(await perbaruiTahap(pool, sesudah), false, 'tahap sudah tersimpan, jadi agen tidak dipicu dua kali');
});

test('uji 11: harga di bawah harga terendah ditolak dan stok tidak berubah', async () => {
  const panen = await buatPanen();
  const kebutuhan = await buatKebutuhan(pembeliA);
  await assert.rejects(pilihSendiri(panen, petani, tawar(kebutuhan, 100, 11_999)), { status: 400 });
  await assert.rejects(usulkan(panen, tawar(kebutuhan, 100, 22_001)).then((id) => putuskanRencana(id, petani, 'setujui')), { status: 400 });
  assert.equal(await sisa(panen), 400);
});

test('agen yang menyimpan dua kali sekaligus hanya menghasilkan satu rencana', async () => {
  const panenId = await buatPanen();
  const { fungsi } = buatFungsi({ panenId, pemicu: 'permintaan_petani', penyusunanKe: 0, sinyal: new AbortController().signal });
  const isi = {
    tafsir_tujuan: { batas_tanggal: null, harga_terendah: null, prioritas: null },
    pembagian: tawar(await buatKebutuhan(pembeliA), 100),
    alasan: 'Uji',
  };
  const hasil = await Promise.all([fungsi.simpan_rencana(isi), fungsi.simpan_rencana(isi)]);
  assert.deepEqual(hasil.map((h) => 'gagal' in h), [false, true]);
});

test('rencana pengganti menyebut penawaran yang memicunya', async () => {
  const panenId = await buatPanen();
  const lama = await usulkan(panenId, tawar(await buatKebutuhan(pembeliA), 100));
  const penawaranPemicuId = await nomorPenawaran(lama);
  const { fungsi } = buatFungsi({ panenId, pemicu: 'pesanan_batal', penawaranPemicuId, penyusunanKe: 0, sinyal: new AbortController().signal });
  const { rencana_id } = await fungsi.simpan_rencana({
    tafsir_tujuan: { batas_tanggal: null, harga_terendah: null, prioritas: null }, pembagian: [], alasan: 'Uji',
  });
  const { rows } = await pool.query('SELECT id, penawaran_pemicu_id FROM rencana WHERE panen_id = $1 ORDER BY id', [panenId]);
  assert.deepEqual(rows, [{ id: lama, penawaran_pemicu_id: null }, { id: rencana_id, penawaran_pemicu_id: penawaranPemicuId }]);
});

test('koneksi yang putus di tengah transaksi tidak mematikan server', async () => {
  await assert.rejects(transaksi((client) => client.query('SELECT pg_terminate_backend(pg_backend_pid())')));
  assert.equal((await pool.query('SELECT 1 AS ok')).rows[0].ok, 1);
});

test('uji 8: rencana dan penawaran milik orang lain tidak bisa diubah', async () => {
  const panen = await buatPanen();
  const rencana = await usulkan(panen, tawar(await buatKebutuhan(pembeliA), 100));
  await assert.rejects(putuskanRencana(rencana, pembeliB, 'setujui'), { status: 404 });
  await assert.rejects(ubahPenawaran(await nomorPenawaran(rencana), pembeliA, 'draf', 'diterima'), { status: 404 }); // draf belum terlihat
  await putuskanRencana(rencana, petani, 'setujui');
  await assert.rejects(ubahPenawaran(await nomorPenawaran(rencana), pembeliB, 'terkirim', 'diterima'), { status: 404 });
});
