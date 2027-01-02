require('dotenv').config({ path: `${__dirname}/.env`, quiet: true });
const { Pool, types } = require('pg');

types.setTypeParser(1700, Number);   // NUMERIC jadi angka
types.setTypeParser(1082, (v) => v); // DATE tetap '2027-01-15'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  connectionTimeoutMillis: 10_000,
  // shortcut: sertifikat server tidak diperiksa, pasang berkas CA dari dasbor Supabase sebelum dipakai pengguna sungguhan.
  ssl: { rejectUnauthorized: false },
});

// Koneksi bisa diputus dari sisi Supabase kapan saja, saat menganggur maupun di tengah transaksi.
// Tanpa dua baris ini, seluruh server ikut mati.
pool.on('error', (err) => console.error('Koneksi database terputus:', err.message));
pool.on('connect', (client) => client.on('error', () => {})); // kueri yang sedang berjalan sudah melempar errornya sendiri

// Semua kueri di dalam fn berhasil bersama atau batal bersama. Pakai client yang diberikan, bukan pool.
async function transaksi(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hasil = await fn(client);
    await client.query('COMMIT');
    return hasil;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {}); // gagal hanya jika koneksinya putus, dan itu sudah membatalkan semuanya
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, transaksi };
