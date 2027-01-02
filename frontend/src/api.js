// Satu-satunya tempat frontend memanggil backend. Kontraknya ada di backend/RENCANA.md bagian 3.
// Tanpa VITE_API_URL, backend dianggap berjalan di laptop yang sama, jadi HP di Wi-Fi yang sama juga bisa memakainya.
const ALAMAT = (import.meta.env.VITE_API_URL || `http://${window.location.hostname}:3000`).replace(/\/$/, '');
const KUNCI = 'kawanpanen_sesi';

// Tiap tab punya sesi sendiri supaya petani dan pembeli bisa dibuka berdampingan. Tab baru memakai akun terakhir.
export const bacaSesi = () => JSON.parse(sessionStorage.getItem(KUNCI) ?? localStorage.getItem(KUNCI));
function simpanSesi(sesi) {
  for (const s of [sessionStorage, localStorage]) s.setItem(KUNCI, JSON.stringify(sesi));
}
export function keluar() {
  for (const s of [sessionStorage, localStorage]) s.removeItem(KUNCI);
  sessionStorage.removeItem('kawanpanen_panen');
  window.location.replace('/');
}

const terputus = () => Object.assign(new Error('Internet terputus'), { terputus: true });

async function sekali(metode, alamat, isi) {
  let res;
  try {
    res = await fetch(ALAMAT + alamat, {
      method: metode,
      headers: {
        ...(isi && { 'Content-Type': 'application/json' }),
        ...(bacaSesi() && { Authorization: `Bearer ${bacaSesi().token}` }),
      },
      body: isi && JSON.stringify(isi),
      signal: AbortSignal.timeout(45_000), // agen dibatasi 30 detik oleh backend
    });
  } catch {
    throw terputus();
  }
  const hasil = await res.json().catch(() => null);
  if (res.ok && hasil) return hasil;
  if (res.status === 401) keluar();
  throw Object.assign(new Error(hasil?.pesan ?? 'Server sedang bermasalah. Coba lagi sebentar.'), { status: res.status });
}

// Layar "Internet terputus" dipasang di App dan menutupi halaman, sehingga isian di bawahnya tidak hilang.
let tampilkan = () => {};
const menunggu = new Set();
export const pasangLayarTerputus = (fn) => { tampilkan = fn; };
export function cobaLagi() {
  tampilkan(false);
  for (const lanjut of menunggu) lanjut();
  menunggu.clear();
}
const tungguCobaLagi = () => new Promise((lanjut) => { menunggu.add(lanjut); tampilkan(true); });

// pulih dijalankan sebelum mengulang. Jika mengembalikan sesuatu, berarti permintaan pertama ternyata sudah sampai.
async function minta(metode, alamat, isi, pulih) {
  for (;;) {
    try {
      return await sekali(metode, alamat, isi);
    } catch (err) {
      if (!err.terputus) throw err;
      await tungguCobaLagi();
      const sudahSampai = pulih && await pulih();
      if (sudahSampai) return sudahSampai;
    }
  }
}

// Mencatat data baru tanpa risiko tercatat dua kali saat sinyal putus setelah tombol ditekan.
async function catatBaru(alamat, isi, kolom) {
  const lama = new Set((await minta('GET', alamat)).map((b) => b.id));
  return minta('POST', alamat, isi, async () =>
    (await minta('GET', alamat)).find((b) => !lama.has(b.id) && kolom.every((k) => b[k] === isi[k])));
}

export async function masuk(penggunaId) {
  const sesi = await minta('POST', '/masuk-demo', { pengguna_id: penggunaId });
  sessionStorage.removeItem('kawanpanen_panen');
  simpanSesi(sesi);
  return sesi.pengguna;
}

// diam: pembaruan berkala di belakang layar, tidak menampilkan layar terputus.
const baca = (alamat, diam) => (diam ? sekali : minta)('GET', alamat);

export const daftarPanen = (diam) => baca('/panen', diam);
export const ambilPanen = (id, diam) => baca(`/panen/${id}`, diam);
export const riwayatAgen = (id, diam) => baca(`/panen/${id}/riwayat-agen`, diam);
export const daftarKebutuhan = (diam) => baca('/kebutuhan', diam);

export const catatPanen = (isi) => catatBaru('/panen', isi, ['berat_kg', 'tanggal_siap', 'lokasi']);
export const pasangKebutuhan = (isi) => catatBaru('/kebutuhan', isi, ['jumlah_kg', 'harga_maks_per_kg', 'tanggal_mulai']);

// Keputusan hanya boleh terjadi sekali. Saat sinyal kembali, keadaannya dibaca dulu sebelum tombolnya diulang.
export const pilihSendiri = (panen, penawaran) =>
  minta('POST', `/panen/${panen.id}/rencana`, { penawaran }, async () => {
    const { rencana } = await ambilPanen(panen.id);
    return rencana?.id !== panen.rencana?.id && rencana?.pemicu === 'pilihan_petani' ? rencana : null;
  });
export const putuskan = (panen, keputusan, penawaran) =>
  minta('POST', `/rencana/${panen.rencana.id}/keputusan`, { keputusan, penawaran }, async () => {
    const { rencana } = await ambilPanen(panen.id);
    const hasil = keputusan === 'tolak' ? 'ditolak' : 'disetujui';
    return rencana?.id === panen.rencana.id && rencana.status === hasil ? rencana : null;
  });
const tawaranBerstatus = (id, status) => async () =>
  (await daftarKebutuhan()).flatMap((k) => k.penawaran).find((w) => w.id === id && w.status === status);
export const tandaiTertahan = (id, isi) => minta('POST', `/panen/${id}/tertahan`, isi);
export const catatMati = (id, isi) => minta('POST', `/panen/${id}/catatan-harian`, isi);
export const jawabTawaran = (id, jawaban) => minta('POST', `/penawaran/${id}/jawab`, { jawaban }, tawaranBerstatus(id, jawaban === 'terima' ? 'diterima' : 'ditolak'));
export const batalkanPesanan = (id) => minta('POST', `/penawaran/${id}/batal`, undefined, tawaranBerstatus(id, 'dibatalkan'));

// Meminta agen menyusun rencana. Dijalankan dari tombol dan tetap berjalan walaupun petani pindah halaman.
const pencarian = new Map(); // id panen -> { janji, sesiLama }
export const sedangMencari = (id) => pencarian.get(Number(id)) ?? null;
// isi boleh memuat tujuan dan harga_terendah yang baru.
export function cariPembeli(id, isi = {}) {
  id = Number(id);
  if (pencarian.has(id)) return pencarian.get(id);
  const kerja = { sesiLama: null };
  kerja.janji = (async () => {
    const riwayat = await riwayatAgen(id);
    kerja.sesiLama = riwayat.at(-1)?.sesi ?? '';
    const rencanaLama = (await ambilPanen(id)).rencana?.id;
    return minta('POST', `/panen/${id}/rencana`, isi, async () => {
      const panen = await ambilPanen(id);
      return panen.agen_berjalan || panen.rencana?.id !== rencanaLama ? panen : null;
    });
  })().finally(() => pencarian.delete(id));
  kerja.janji.catch(() => {}); // kegagalannya ditampilkan halaman rencana
  pencarian.set(id, kerja);
  return kerja;
}
