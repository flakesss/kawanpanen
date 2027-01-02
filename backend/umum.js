const { z } = require('zod');

z.config(z.locales.id()); // pesan kesalahan isian dalam Bahasa Indonesia

// Kesalahan yang pesannya boleh dibaca pengguna, misalnya: throw gagal(409, 'Stok tidak cukup')
const gagal = (status, pesan) => Object.assign(new Error(pesan), { status });

// Mengubah kesalahan yang dikenal menjadi { status, pesan }. Hasil null berarti kerusakan di server.
function bacaGagal(err) {
  if (err instanceof z.ZodError) {
    const pesan = err.issues.map((i) => [i.path.join('.'), i.message].filter(Boolean).join(': '));
    return { status: 400, pesan: pesan.join('; ') };
  }
  return err.status ? { status: err.status, pesan: err.message } : null;
}

// Tanggal di WIB, karena container berjalan dengan jam UTC.
const hariIni = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });

const rupiah = (angka) => `Rp${angka.toLocaleString('id-ID')}`;

// Nomor pada alamat seperti /panen/1.
function ambilId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) throw gagal(404, 'Data tidak ditemukan');
  return id;
}

// Aturan isian yang dipakai berulang, disesuaikan dengan batas kolom di schema.sql.
const isian = {
  teks: z.string().trim().min(1).max(200),
  tujuan: z.string().trim().max(500),
  kg: z.number().max(1_000_000).multipleOf(0.01),
  harga: z.int().positive().max(10_000_000),
  biaya: z.int().min(0).max(400_000_000), // lima biaya dijumlahkan dalam satu kolom INTEGER
  tanggal: z.iso.date(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
};

module.exports = { gagal, bacaGagal, hariIni, rupiah, ambilId, isian };
