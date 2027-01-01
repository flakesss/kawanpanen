const { Router } = require('express');
const { z } = require('zod');
const { pool } = require('../db');
const { hariIni, isian } = require('../umum');
const { wajibMasuk } = require('../auth');

const rute = Router();
rute.use(wajibMasuk('pembeli'));

const skemaKebutuhan = z.object({
  jumlah_kg: isian.kg.positive(),
  harga_maks_per_kg: isian.harga,
  lokasi: isian.teks,
  lat: isian.lat,
  lng: isian.lng,
  tanggal_mulai: isian.tanggal,
  tanggal_selesai: isian.tanggal.refine((t) => t >= hariIni(), 'Tanggal selesai sudah lewat'),
}).refine((k) => k.tanggal_selesai >= k.tanggal_mulai, { path: ['tanggal_selesai'], message: 'Tanggal selesai harus setelah tanggal mulai' });

rute.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT k.*, (
       SELECT COALESCE(json_agg(json_build_object(
         'id', w.id, 'petani', u.nama, 'lokasi', p.lokasi, 'ukuran', p.ukuran, 'jumlah_kg', w.jumlah_kg,
         'harga_per_kg', w.harga_per_kg, 'jadwal_kirim', w.jadwal_kirim, 'status', w.status) ORDER BY w.id DESC), '[]')
       FROM penawaran w
       JOIN rencana r ON r.id = w.rencana_id
       JOIN panen p ON p.id = r.panen_id
       JOIN pengguna u ON u.id = p.petani_id
       WHERE w.kebutuhan_id = k.id AND w.status <> 'draf') AS penawaran -- draf belum disetujui petani
     FROM kebutuhan k WHERE k.pembeli_id = $1 ORDER BY k.id DESC`,
    [req.pengguna.id],
  );
  res.json(rows);
});

rute.post('/', async (req, res) => {
  const k = skemaKebutuhan.parse(req.body);
  const { rows: [kebutuhan] } = await pool.query(
    `INSERT INTO kebutuhan (pembeli_id, jumlah_kg, harga_maks_per_kg, lokasi, lat, lng, tanggal_mulai, tanggal_selesai)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [req.pengguna.id, k.jumlah_kg, k.harga_maks_per_kg, k.lokasi, k.lat, k.lng, k.tanggal_mulai, k.tanggal_selesai],
  );
  res.status(201).json({ ...kebutuhan, penawaran: [] });
});

module.exports = { rute };
