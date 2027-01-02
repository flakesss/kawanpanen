const { Router } = require('express');
const { z } = require('zod');
const { ambilId } = require('../umum');
const { wajibMasuk } = require('../auth');
const { ubahPenawaran } = require('../stok');
const { picuDiBelakang } = require('../agen/pemicu');

const rute = Router();
rute.use(wajibMasuk('pembeli'));

rute.post('/:id/jawab', async (req, res) => {
  const { jawaban } = z.object({ jawaban: z.enum(['terima', 'tolak']) }).parse(req.body);
  const ke = jawaban === 'terima' ? 'diterima' : 'ditolak';
  const { penawaran, panen_id, rencana_awal_id } = await ubahPenawaran(ambilId(req), req.pengguna.id, 'terkirim', ke);
  if (ke === 'ditolak') picuDiBelakang(panen_id, 'penawaran_ditolak', rencana_awal_id, penawaran.id);
  res.json(penawaran);
});

rute.post('/:id/batal', async (req, res) => {
  const { penawaran, panen_id } = await ubahPenawaran(ambilId(req), req.pengguna.id, 'diterima', 'dibatalkan');
  picuDiBelakang(panen_id, 'pesanan_batal', null, penawaran.id); // hitungan penyusunan ulang mulai lagi dari nol
  res.json(penawaran);
});

module.exports = { rute };
