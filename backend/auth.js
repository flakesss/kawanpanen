const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { pool } = require('./db');
const { gagal } = require('./umum');

// shortcut: masuk cukup dengan nomor akun demo tanpa kata sandi, ganti sebelum ada data pengguna sungguhan.
async function masukDemo(req, res) {
  const { pengguna_id } = z.object({ pengguna_id: z.int32().positive() }).parse(req.body);
  const { rows: [pengguna] } = await pool.query('SELECT * FROM pengguna WHERE id = $1', [pengguna_id]);
  if (!pengguna) throw gagal(404, 'Akun demo tidak ditemukan');
  const token = jwt.sign({ id: pengguna.id, peran: pengguna.peran }, process.env.JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, pengguna });
}

// Dipasang di depan rute. Sesudahnya, req.pengguna.id bisa dipercaya karena berasal dari token.
const wajibMasuk = (peran) => (req, res, next) => {
  try {
    req.pengguna = jwt.verify(req.get('Authorization')?.replace('Bearer ', ''), process.env.JWT_SECRET);
  } catch {
    throw gagal(401, 'Silakan masuk dulu');
  }
  if (req.pengguna.peran !== peran) throw gagal(403, `Akses ditolak, halaman ini khusus ${peran}`);
  next();
};

module.exports = { masukDemo, wajibMasuk };
