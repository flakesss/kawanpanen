const { untung, jarakKm } = require('./hitung');

// Pembeli yang bisa ditawari, dari untung terbesar lalu yang terdekat. panen berasal dari muatPanen() di stok.js.
async function cariPembeli(db, panen, hargaMinimal = 0) {
  const { rows } = await db.query(
    `SELECT k.id, k.lat, k.lng, k.harga_maks_per_kg, u.nama, u.jenis_pembeli,
            k.jumlah_kg - COALESCE((
              SELECT sum(w.jumlah_kg) FROM penawaran w
              WHERE w.kebutuhan_id = k.id AND w.status IN ('terkirim', 'diterima')), 0) AS butuh_kg
     FROM kebutuhan k
     JOIN pengguna u ON u.id = k.pembeli_id
     WHERE $1::date BETWEEN k.tanggal_mulai AND k.tanggal_selesai
       -- Pembeli yang pernah menolak atau membatalkan panen ini tidak ditawari lagi.
       AND NOT EXISTS (
         SELECT 1 FROM penawaran w
         JOIN rencana r ON r.id = w.rencana_id
         JOIN kebutuhan lama ON lama.id = w.kebutuhan_id
         WHERE r.panen_id = $2 AND lama.pembeli_id = k.pembeli_id AND w.status IN ('ditolak', 'dibatalkan'))`,
    [panen.tanggal_kirim, panen.id],
  );

  const batasHarga = Math.max(hargaMinimal, panen.preferensi.harga_terendah ?? 0);
  return rows
    .map((k) => {
      const jumlah_kg = Math.min(k.butuh_kg, panen.stok_bisa_dijual_kg);
      return {
        kebutuhan_id: k.id,
        nama: k.nama,
        jenis_pembeli: k.jenis_pembeli,
        butuh_kg: k.butuh_kg,
        jumlah_kg,
        harga_per_kg: k.harga_maks_per_kg, // usulan selalu harga maksimal pembeli, karena di atas itu pasti ditolak
        untung: untung(panen, jumlah_kg, k.harga_maks_per_kg),
        jarak_km: jarakKm(panen, k),
      };
    })
    .filter((c) => c.jumlah_kg > 0 && c.harga_per_kg >= batasHarga)
    .sort((a, b) => b.untung - a.untung || a.jarak_km - b.jarak_km);
}

module.exports = { cariPembeli };
