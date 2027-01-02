const express = require('express');
const { pool } = require('./db');
const { bacaGagal } = require('./umum');
const { masukDemo } = require('./auth');

const app = express();

// Aman dibuka untuk semua alamat karena login memakai token di header, bukan cookie.
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', process.env.FRONTEND_URL || '*');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json());

app.get('/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});
app.post('/masuk-demo', masukDemo);
app.use('/panen', require('./rute/panen').rute);
app.use('/rencana', require('./rute/rencana').rute);
app.use('/kebutuhan', require('./rute/kebutuhan').rute);
app.use('/penawaran', require('./rute/penawaran').rute);

app.use((req, res) => res.status(404).json({ pesan: 'Alamat tidak ditemukan' }));

// Express mengenali penanganan error dari empat parameternya, jadi next tetap ditulis walaupun tidak dipakai.
app.use((err, req, res, next) => {
  const dikenal = bacaGagal(err);
  if (!dikenal) console.error(err);
  const { status, pesan } = dikenal ?? { status: 500, pesan: 'Terjadi kesalahan di server' };
  res.status(status).json({ pesan });
});

const port = process.env.PORT || 3000;
app.listen(port, (err) => {
  if (err) throw err; // Express 5 mengirim kegagalan seperti port terpakai ke sini
  console.log(`Backend berjalan di http://localhost:${port}`);
});
