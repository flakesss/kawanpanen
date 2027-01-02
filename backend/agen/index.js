// PENGGANTI SEMENTARA, BUKAN AGEN AI. Langkahnya tetap dan tidak memanggil model bahasa, jadi belum memenuhi syarat
// agen di guidebook. Gunanya agar backend dan frontend bisa diuji sebelum agen Fakhri siap.
//
// Yang diganti Fakhri hanya isi jalankanAgen. Masukannya tetap:
//   pemicu  alasan agen dijalankan, misalnya 'permintaan_petani' atau 'pesanan_batal'
//   panen   data panen dari database, ditambah hitungan harga
//   fungsi  ambil_preferensi, cari_pembeli, hitung_opsi_tahan, simpan_rencana. Bentuk masukannya ada di skema (fungsi.js)
//   sinyal  AbortSignal, teruskan ke fetch supaya panggilan ke model berhenti saat waktu habis
// Jika sebuah fungsi membalas { gagal: '...' }, agen boleh memperbaiki masukannya lalu memanggil lagi.
async function jalankanAgen({ panen, fungsi }) {
  const { harga_terendah } = await fungsi.ambil_preferensi();
  const { stok_bisa_dijual_kg, pembeli } = await fungsi.cari_pembeli();

  let sisa = stok_bisa_dijual_kg;
  const pembagian = [];
  for (const p of pembeli) {
    if (sisa <= 0) break;
    const jumlah_kg = Math.min(p.jumlah_kg, sisa);
    pembagian.push({ kebutuhan_id: p.kebutuhan_id, jumlah_kg, harga_per_kg: p.harga_per_kg });
    sisa = Math.round((sisa - jumlah_kg) * 100) / 100;
  }

  let skenario = [];
  if (sisa > 0) {
    skenario = [0, 3, 6].map((lama_hari) => ({ jumlah_kg: sisa, lama_hari, harga_per_kg: panen.hitungan.minimum }));
    await fungsi.hitung_opsi_tahan({ skenario });
  }

  await fungsi.simpan_rencana({
    tafsir_tujuan: { batas_tanggal: null, harga_terendah, prioritas: null },
    pembagian,
    skenario,
    alasan: pembagian.length
      ? '[Contoh tanpa AI] Stok dibagi ke pembeli dengan perkiraan untung tertinggi.'
      : '[Contoh tanpa AI] Belum ada pembeli yang cocok. Coba ubah jumlah, harga, atau tanggal.',
  });
}

module.exports = { jalankanAgen };
