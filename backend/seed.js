// Mengosongkan SEMUA tabel, lalu mengisi ulang data demo. Jalankan: npm run seed
const { pool, transaksi } = require('./db');
const { hariIni } = require('./umum');

// Semua nama dan angka adalah data simulasi.
const PEMBELI = [
  { nama: 'Katering Bu Sari', jenis: 'katering', lokasi: 'Ciamis', lat: -7.3272, lng: 108.3531, kg: 300, harga: 22_000 },
  { nama: 'RM Saung Nila', jenis: 'rumah_makan', lokasi: 'Cijeungjing', lat: -7.3394, lng: 108.3902, kg: 200, harga: 21_000 },
  { nama: 'Pedagang Pak Asep', jenis: 'pedagang', lokasi: 'Cikoneng', lat: -7.3088, lng: 108.2861, kg: 100, harga: 20_000 },
  { nama: 'Warga RW 05', jenis: 'warga', lokasi: 'Cipaku', lat: -7.2486, lng: 108.3689, kg: 50, harga: 18_000 },
  { nama: 'Abon Ikan Galuh', jenis: 'pengolah', lokasi: 'Banjar', lat: -7.3707, lng: 108.5342, kg: 400, harga: 16_000 },
];

async function isiUlang(client) {
  const hari = hariIni();
  await client.query(
    `TRUNCATE riwayat_agen, catatan_harian, panen_tertahan, penawaran, rencana, kebutuhan, panen, pengguna RESTART IDENTITY`,
  );

  const { rows: [petani] } = await client.query(
    `INSERT INTO pengguna (nama, peran, lokasi, harga_terendah, cara_tahan, biaya_tahan_per_hari, susut_persen_per_hari)
     VALUES ('Pak Budi', 'petani', 'Cipaku, Ciamis', 12000, 'Kolam penampungan', 40000, 1) RETURNING id`,
  );
  await client.query(
    `INSERT INTO panen (petani_id, berat_kg, sisa_kg, ukuran, lokasi, lat, lng, tanggal_siap,
       biaya_bibit, biaya_pakan, biaya_listrik, biaya_vitamin, biaya_lain, tujuan)
     VALUES ($1, 400, 400, '4-5 ekor per kg', 'Cipaku, Ciamis', -7.2551, 108.3746, $2::date + 14,
       1000000, 5200000, 400000, 200000, 200000, 'Jangan di bawah Rp15.000/kg, utamakan pembeli yang ambil banyak.')`,
    [petani.id, hari],
  );

  for (const p of PEMBELI) {
    const { rows: [pembeli] } = await client.query(
      `INSERT INTO pengguna (nama, peran, lokasi, jenis_pembeli) VALUES ($1, 'pembeli', $2, $3) RETURNING id`,
      [p.nama, p.lokasi, p.jenis],
    );
    // Rentang 60 hari supaya data tetap cocok sampai penjurian selesai, termasuk saat waktu demo dipercepat.
    await client.query(
      `INSERT INTO kebutuhan (pembeli_id, jumlah_kg, harga_maks_per_kg, lokasi, lat, lng, tanggal_mulai, tanggal_selesai)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, $7::date + 60)`,
      [pembeli.id, p.kg, p.harga, p.lokasi, p.lat, p.lng, hari],
    );
  }
}

async function jalankan() {
  await transaksi(isiUlang);
  const { rows } = await pool.query('SELECT id AS pengguna_id, nama, peran FROM pengguna ORDER BY id');
  console.table(rows);
  await pool.end();
}
jalankan();
