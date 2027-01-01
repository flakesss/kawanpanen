// Uji rumus dengan angka contoh PRD. Jalankan: node --test hitung.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { harga, untung, jarakKm, kondisiTahan, stokBisaDijual, simulasi } = require('./hitung');

const panen = { berat_kg: 400, total_biaya: 7_000_000, ongkos_kirim_per_kg: 1000, target_untung_per_kg: 1000 };

// Ikan mulai ditahan 15 Januari, ongkos kirim nol seperti contoh di PRD.
const tahan = {
  tanggal_mulai: '2027-01-15', berat_awal_kg: 400, susut_persen_per_hari: 1,
  biaya_per_hari: 40_000, harga_perkiraan: 18_000, batas_hari: 14,
};
const kondisi = (catatan, hariIni = '2027-01-15', ubah = {}) => kondisiTahan(
  { ongkos_kirim_per_kg: 0, tahan: { ...tahan, ...ubah }, catatan: catatan.map(([tanggal, mati_kg]) => ({ tanggal, mati_kg })) },
  hariIni,
);

test('uji 1: harga impas, minimum, penawaran awal, dan untung', () => {
  assert.deepEqual(harga(panen), { impas: 17_500, minimum: 19_500, penawaran_awal: 20_500 });
  assert.equal(untung(panen, 300, 22_000), 1_050_000);
  assert.equal(untung(panen, 200.5, 15_000), -701_750); // berat berkoma dan harga di bawah modal
});

test('uji 9: jual hari ini, tunggu lalu laku, tunggu lalu tidak laku', () => {
  assert.equal(kondisi([], '2027-01-15', { harga_perkiraan: 16_000 }).nilai_hari_ini, 6_400_000);
  const hari14 = kondisi([['2027-01-29', 12]]);
  assert.equal(hari14.bobot_kg, 332);
  assert.equal(hari14.hasil_laku, 5_416_000);
  assert.equal(hari14.hasil_tidak_laku, -560_000);
});

test('uji 10: strategi pindah ke tahap 2 tepat pada hari ke-5', () => {
  const hari4 = kondisi([['2027-01-18', 12], ['2027-01-19', 16]]);
  assert.deepEqual([hari4.sisa_hari, hari4.tahap], [10, 1]);
  const hari5 = kondisi([['2027-01-18', 12], ['2027-01-19', 16], ['2027-01-20', 20]]);
  assert.deepEqual([hari5.hari, hari5.bobot_kg, hari5.nilai_hilang_persen, hari5.sisa_hari, hari5.tahap], [5, 332, 17, 6, 2]);
});

test('hari tetap berjalan walaupun petani tidak mencatat', () => {
  const k = kondisi([['2027-01-16', 0]], '2027-01-25');
  assert.deepEqual([k.hari, k.bobot_kg, k.sisa_hari, k.tahap], [10, 360, 4, 2]);
});

test('batas tahap: 9 hari tahap 1, 8 dan 4 hari tahap 2, 3 hari tahap 3', () => {
  const tanpaSusut = (hariIni) => kondisi([], hariIni, { susut_persen_per_hari: 0 });
  const hasil = ['2027-01-20', '2027-01-21', '2027-01-25', '2027-01-26'].map(tanpaSusut);
  assert.deepEqual(hasil.map((k) => [k.sisa_hari, k.tahap]), [[9, 1], [8, 2], [4, 2], [3, 3]]);
});

test('rata-rata kematian hanya memakai tiga hari terakhir', () => {
  const k = kondisi([['2027-01-16', 90], ['2027-01-19', 2], ['2027-01-21', 4]]);
  assert.equal(k.mati_kg, 96);
  assert.equal(k.rata_mati_kg, 2); // (2 + 0 + 4) / 3, hari tanpa catatan dianggap tidak ada yang mati
});

test('rata-rata kematian ikut menghitung hari pertama jika sudah ada catatannya', () => {
  assert.equal(kondisi([['2027-01-15', 12], ['2027-01-16', 16]]).rata_mati_kg, 14); // (12 + 16) / 2
  assert.equal(kondisi([['2027-01-15', 12], ['2027-01-16', 16], ['2027-01-17', 20]]).rata_mati_kg, 16);
  assert.equal(kondisi([['2027-01-15', 90], ['2027-01-18', 6]]).rata_mati_kg, 2); // hari pertama sudah di luar tiga hari terakhir
});

test('sisa hari tidak berkurang satu karena pembulatan biner', () => {
  // (200 - 16 - 37) / (4 + 37/3) tepat 9, tetapi komputer menghitungnya sedikit di bawah 9.
  const k = kondisi([['2027-01-17', 12], ['2027-01-18', 12], ['2027-01-19', 13]]);
  assert.deepEqual([k.sisa_hari, k.tahap], [9, 1]);
});

test('kerugian besar atau tanpa kerugian tidak menghasilkan angka aneh', () => {
  const habis = kondisi([['2027-01-16', 400]]);
  assert.deepEqual([habis.bobot_kg, habis.sisa_hari, habis.tahap], [0, 0, 3]);
  assert.equal(kondisi([], '2027-01-15', { susut_persen_per_hari: 0 }).sisa_hari, 14);
});

test('stok yang bisa dijual berkurang mengikuti susut', () => {
  const tertahan = { berat_awal_kg: 200, bobot_kg: 193 };
  assert.equal(stokBisaDijual({ sisa_kg: 400, tertahan: null }), 400);
  assert.equal(stokBisaDijual({ sisa_kg: 200, tertahan }), 193);
  assert.equal(stokBisaDijual({ sisa_kg: 5, tertahan }), 0);
});

test('uji 13: tiga skenario untuk sisa 200 kg dengan batas 2 hari', () => {
  const keadaan = { ongkos_kirim_per_kg: 0, biaya_per_hari: 40_000, susut_persen_per_hari: 1, rata_mati_kg: 0, bobot_kg: 200, tanggal: '2027-01-15' };
  const tujuan = { batas_tanggal: '2027-01-17', harga_terendah: 15_000 };
  const hitung = (lama_hari, harga_per_kg) => simulasi(keadaan, { jumlah_kg: 200, lama_hari, harga_per_kg }, tujuan);
  const hasil = [hitung(0, 15_000), hitung(3, 18_000), hitung(6, 18_000), hitung(2, 14_000)];
  assert.deepEqual(hasil.map((s) => s.hasil), [3_000_000, 3_372_000, 3_144_000, 2_664_000]);
  assert.deepEqual(hasil.map((s) => s.melanggar), [[], ['batas_tanggal'], ['batas_tanggal'], ['harga_terendah']]);
});

test('simulasi membagi perkiraan ikan mati sesuai porsi jumlah', () => {
  const keadaan = { ongkos_kirim_per_kg: 1000, biaya_per_hari: 0, susut_persen_per_hari: 0, rata_mati_kg: 16, bobot_kg: 400, tanggal: '2027-01-15' };
  const s = simulasi(keadaan, { jumlah_kg: 100, lama_hari: 3, harga_per_kg: 11_000 });
  assert.deepEqual([s.bobot_kg, s.hasil], [88, 880_000]);
});

test('jarak satu derajat lintang sekitar 111 km', () => {
  assert.equal(jarakKm({ lat: -7, lng: 108 }, { lat: -8, lng: 108 }), 111.2);
});
