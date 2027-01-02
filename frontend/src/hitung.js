// Pratinjau angka saat petani mengubah isian, memakai rumus yang sama dengan backend/hitung.js.
// Angka yang disimpan tetap dihitung dan diperiksa ulang oleh backend.
import { selisihHari } from './format.js';

export const bulatKg = (kg) => Math.round(kg * 100) / 100;
export const jumlahKg = (daftar) => bulatKg(daftar.reduce((t, w) => t + w.jumlah_kg, 0));

// Sama dengan nilai bawaan backend untuk panen baru.
export const ONGKOS_KIRIM = 1000;
export const TARGET_UNTUNG = 1000;

export function untung(panen, jumlah, harga) {
  return Math.round((harga - panen.ongkos_kirim_per_kg - panen.total_biaya / panen.berat_kg) * jumlah);
}

// Ikan tertahan dinilai dari hasil bersih, karena modalnya sudah terlanjur keluar.
function hasilBersih(panen, daftar) {
  const kotor = daftar.reduce((t, w) => t + w.jumlah_kg * (w.harga_per_kg - panen.ongkos_kirim_per_kg), 0);
  const kirim = daftar.map((w) => w.jadwal_kirim ?? panen.tanggal_kirim).sort().at(-1);
  const hari = Math.max(0, selisihHari(panen.tertahan.tanggal_mulai, kirim));
  return Math.round(kotor - panen.tertahan.biaya_per_hari * hari);
}

// Angka utama satu rencana beserta namanya.
export function nilaiRencana(panen, daftar) {
  return panen.tertahan
    ? { nama: 'Hasil bersih', nilai: daftar.length ? hasilBersih(panen, daftar) : 0 }
    : { nama: 'Perkiraan untung', nilai: daftar.reduce((t, w) => t + untung(panen, w.jumlah_kg, w.harga_per_kg), 0) };
}

// Stok dibagi menurut urutan petani memilih. Yang terakhir mendapat sisanya.
export function bagiStok(stok, dipilih) {
  let sisa = stok;
  return dipilih.map((c) => {
    const jumlah_kg = Math.min(c.butuh_kg, sisa);
    sisa = bulatKg(sisa - jumlah_kg);
    return { kebutuhan_id: c.kebutuhan_id, jumlah_kg, harga_per_kg: c.harga_per_kg };
  });
}

// Ikan yang mati atau susut setelah rencana dibuat bisa membuat rencananya melebihi sisa stok. Backend pasti menolaknya.
export const rencanaBasi = (panen) =>
  panen.rencana?.status === 'menunggu' && jumlahKg(panen.rencana.penawaran) > panen.stok_bisa_dijual_kg;

export const hargaTerendah = (panen) =>
  Math.max(panen.preferensi.harga_terendah ?? 0, panen.rencana?.tafsir_tujuan?.harga_terendah ?? 0);
