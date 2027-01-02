// Cara menulis dan membaca angka serta tanggal. Tidak memakai React, jadi bisa diuji langsung.

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const angka = (n) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
export const kg = (n) => `${angka(n)} kg`;
export const rupiah = (n) => `Rp${angka(Math.round(n))}`;
export const rupiahKg = (n) => `${rupiah(n)}/kg`;
// Kerugian ditulis dengan kata supaya tanda minus tidak terlewat.
export const untungRugi = (n) => (n < 0 ? `Rugi ${rupiah(-n)}` : rupiah(n));

// '2027-01-15' dipecah sebagai teks, karena new Date() bisa mundur sehari sesuai zona waktu HP.
const pecah = (t) => t.split('-').map(Number);
export const tanggal = (t) => { const [, b, h] = pecah(t); return `${h} ${BULAN[b - 1]}`; };
export const tanggalTahun = (t) => `${tanggal(t)} ${pecah(t)[0]}`;
export const tanggalPendek = (t) => { const [, b, h] = pecah(t); return `${h} ${BULAN[b - 1].slice(0, 3)}`; };
export function rentang(a, b) {
  return a.slice(0, 7) === b.slice(0, 7) ? `${pecah(a)[2]}–${tanggalPendek(b)}` : `${tanggalPendek(a)}–${tanggalPendek(b)}`;
}

const HARI = 86_400_000;
export const selisihHari = (dari, sampai) => (Date.parse(sampai) - Date.parse(dari)) / HARI;
export const tambahHari = (t, n) => new Date(Date.parse(t) + n * HARI).toISOString().slice(0, 10);
export const hariIni = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });

export const ukuran = (teks) => teks.replace(/\s*per\s*/, '/');

// '1.000' dibaca seribu, '200,5' dan '200.5' dibaca dua ratus setengah. Isian kosong atau salah menjadi null.
export function bacaAngka(teks) {
  const bersih = String(teks).trim().replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(bersih) ? Number(bersih) : null;
}

export function salam() {
  const jam = Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit' }).slice(0, 2));
  return `Selamat ${jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam'}`;
}
