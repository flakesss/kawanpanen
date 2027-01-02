const { pool } = require('../db');
const { gagal } = require('../umum');
const { harga } = require('../hitung');
const { muatPanen } = require('../stok');
const { buatFungsi } = require('./fungsi');
const { jalankanAgen } = require('./index');

const BATAS_WAKTU = 30_000;
const SESI_PER_JAM = 100;
const MAKS_PENYUSUNAN_ULANG = 2;

// shortcut: antrean dan jatah disimpan di memori satu proses, pindahkan ke database jika server lebih dari satu.
const antrean = new Map();   // id panen -> sesi terakhir
const pemakaian = new Map(); // id petani -> waktu mulai sesi dalam satu jam terakhir

const agenBerjalan = (panenId) => antrean.has(panenId);

// Menjalankan agen untuk satu panen. Sesi untuk panen yang sama bergantian agar rencana lama tidak menimpa yang baru.
function picuAgen(panenId, pemicu, rencanaAwalId = null, penawaranPemicuId = null) {
  const sebelumnya = antrean.get(panenId) ?? Promise.resolve();
  const sesi = sebelumnya.catch(() => {}).then(() => jalankanSesi(panenId, pemicu, rencanaAwalId, penawaranPemicuId));
  antrean.set(panenId, sesi);
  const selesai = () => { if (antrean.get(panenId) === sesi) antrean.delete(panenId); };
  sesi.then(selesai, selesai);
  return sesi;
}

// Untuk pemicu yang tidak ditunggu pengguna, misalnya pembeli membatalkan pesanan.
function picuDiBelakang(panenId, pemicu, rencanaAwalId, penawaranPemicuId) {
  picuAgen(panenId, pemicu, rencanaAwalId, penawaranPemicuId).catch((err) => console.error(`Agen tidak menghasilkan rencana (panen ${panenId}, ${pemicu}):`, err.message));
}

async function jalankanSesi(panenId, pemicu, rencanaAwalId, penawaranPemicuId) {
  const { rows: [{ sudah }] } = await pool.query('SELECT count(*)::int AS sudah FROM rencana WHERE rencana_awal_id = $1', [rencanaAwalId]);
  if (sudah >= MAKS_PENYUSUNAN_ULANG) return; // selanjutnya petani memilih sendiri dari calon pembeli

  const panen = await muatPanen(pool, panenId);
  if (panen.stok_bisa_dijual_kg <= 0) throw gagal(409, 'Tidak ada stok yang bisa dijual');
  pakaiJatah(panen.petani_id);

  const pembatal = new AbortController();
  const { fungsi, sudahMenyimpan } = buatFungsi({
    panenId, pemicu, rencanaAwalId, penawaranPemicuId, penyusunanKe: rencanaAwalId ? sudah + 1 : 0, sinyal: pembatal.signal,
  });
  let pengukur;
  const waktuHabis = new Promise((_, tolak) => {
    pengukur = setTimeout(() => tolak(new Error('lewat 30 detik')), BATAS_WAKTU);
  });
  try {
    await Promise.race([
      jalankanAgen({ pemicu, panen: { ...panen, hitungan: harga(panen) }, fungsi, sinyal: pembatal.signal }),
      waktuHabis,
    ]);
  } catch (err) {
    console.error(`Agen berhenti (panen ${panenId}, ${pemicu}):`, err);
  } finally {
    clearTimeout(pengukur);
    pembatal.abort(); // agen yang terlambat tidak bisa lagi memanggil fungsi
  }
  if (!sudahMenyimpan()) throw gagal(503, 'Agen belum berhasil menyusun rencana. Pilih pembeli sendiri dari daftar.');
}

function pakaiJatah(petaniId) {
  const sejam = (pemakaian.get(petaniId) ?? []).filter((waktu) => waktu > Date.now() - 3_600_000);
  if (sejam.length >= SESI_PER_JAM) throw gagal(429, `Agen sudah dipakai ${SESI_PER_JAM} kali dalam satu jam. Pilih pembeli sendiri atau coba lagi nanti.`);
  pemakaian.set(petaniId, [...sejam, Date.now()]);
}

module.exports = { picuAgen, picuDiBelakang, agenBerjalan };
