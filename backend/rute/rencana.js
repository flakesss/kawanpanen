const { Router } = require('express');
const { z } = require('zod');
const { ambilId } = require('../umum');
const { wajibMasuk } = require('../auth');
const { skemaPembagian, putuskanRencana } = require('../stok');
const { detailPanen } = require('./panen');

const rute = Router();

const skemaKeputusan = z.discriminatedUnion('keputusan', [
  z.object({ keputusan: z.enum(['setujui', 'tolak']) }),
  z.object({ keputusan: z.literal('ubah'), penawaran: skemaPembagian.min(1) }),
]);

rute.post('/:id/keputusan', wajibMasuk('petani'), async (req, res) => {
  const { keputusan, penawaran } = skemaKeputusan.parse(req.body);
  const panenId = await putuskanRencana(ambilId(req), req.pengguna.id, keputusan, penawaran);
  res.json(await detailPanen(panenId, req.pengguna.id));
});

module.exports = { rute };
