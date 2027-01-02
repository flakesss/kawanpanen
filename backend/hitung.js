// Semua rumus KawanPanen. Tidak menyentuh database, jadi bisa diuji tanpa koneksi.

const bulatKg = (kg) => Math.round(kg * 100) / 100;

// 'YYYY-MM-DD' dibaca sebagai UTC, jadi selisihnya selalu bilangan bulat.
const selisihHari = (dari, sampai) => (Date.parse(sampai) - Date.parse(dari)) / 86_400_000;

// Harga per kg yang ditampilkan ke petani.
function harga(panen) {
  const impas = Math.round(panen.total_biaya / panen.berat_kg);
  const minimum = impas + panen.ongkos_kirim_per_kg + panen.target_untung_per_kg;
  // Ruang tawar 5%, dibulatkan ke atas per Rp500.
  return { impas, minimum, penawaran_awal: Math.ceil((minimum * 1.05) / 500) * 500 };
}

// Perkiraan untung satu penawaran setelah ongkos kirim dan modal.
function untung(panen, jumlahKg, hargaPerKg) {
  const modalPerKg = panen.total_biaya / panen.berat_kg;
  return Math.round((hargaPerKg - panen.ongkos_kirim_per_kg - modalPerKg) * jumlahKg);
}

// Jarak garis lurus (haversine), bukan jarak jalan.
function jarakKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

// Keadaan panen tertahan: bobot, sisa hari, tahap, dan hasil bersih jika dijual atau ditunggu.
// tahan = baris panen_tertahan, catatan = baris catatan_harian berurutan menurut tanggal.
function kondisiTahan({ ongkos_kirim_per_kg, tahan, catatan }, hariIni) {
  const mulai = tahan.tanggal_mulai;
  const catatanTerakhir = catatan.at(-1)?.tanggal ?? mulai;
  // Catatan boleh bertanggal maju agar waktu demo bisa dipercepat.
  const tanggal = [hariIni, mulai, catatanTerakhir].sort().at(-1);
  const hari = selisihHari(mulai, tanggal);

  const jumlahMati = (daftar) => daftar.reduce((total, c) => total + c.mati_kg, 0);
  const mati = jumlahMati(catatan);
  const tigaHari = catatan.filter((c) => selisihHari(c.tanggal, catatanTerakhir) < 3);
  // Hari pertama ikut dihitung hanya jika sudah ada catatannya.
  const lamaCatatan = Math.min(3, Math.max(1, selisihHari(mulai, catatanTerakhir) + (catatan[0]?.tanggal === mulai ? 1 : 0)));
  const rataMati = jumlahMati(tigaHari) / lamaCatatan;

  const susut = (tahan.berat_awal_kg * tahan.susut_persen_per_hari) / 100; // kg per hari
  const hilang = susut * hari + mati;
  // Ikan dianggap tidak layak ditahan lagi setelah separuh nilainya hilang.
  const bolehHilang = tahan.berat_awal_kg / 2 - hilang;
  const hariSampaiSeparuh = bolehHilang > 0 ? bolehHilang / (susut + rataMati) : 0;
  // 1e-9 mencegah hasil seperti 5,9999999 turun menjadi 5.
  const sisaHari = Math.max(0, Math.floor(Math.min(tahan.batas_hari - hari, hariSampaiSeparuh) + 1e-9));

  const bobotPada = (h) => Math.max(0, bulatKg(tahan.berat_awal_kg - susut * h - mati - rataMati * (h - hari)));
  const hasilPada = (h) => Math.round(bobotPada(h) * (tahan.harga_perkiraan - ongkos_kirim_per_kg) - tahan.biaya_per_hari * h);

  return {
    tanggal,
    hari,
    bobot_kg: bobotPada(hari),
    mati_kg: bulatKg(mati),
    rata_mati_kg: rataMati,
    nilai_hilang_persen: Math.round((hilang / tahan.berat_awal_kg) * 1000) / 10,
    sisa_hari: sisaHari,
    tahap: sisaHari > 8 ? 1 : sisaHari > 3 ? 2 : 3,
    nilai_hari_ini: hasilPada(hari),
    hasil_laku: hasilPada(hari + sisaHari),
    hasil_tidak_laku: -tahan.biaya_per_hari * (hari + sisaHari),
  };
}

// Ikan tertahan menyusut dan mati, jadi yang bisa dijual lebih sedikit daripada sisa_kg.
function stokBisaDijual({ sisa_kg, tertahan }) {
  if (!tertahan) return sisa_kg;
  return Math.max(0, bulatKg(sisa_kg - (tertahan.berat_awal_kg - tertahan.bobot_kg)));
}

// Hasil satu skenario { jumlah_kg, lama_hari, harga_per_kg }, diberi tanda jika melanggar tujuan petani.
// keadaan = { ongkos_kirim_per_kg, biaya_per_hari, susut_persen_per_hari, rata_mati_kg, bobot_kg, tanggal }
function simulasi(keadaan, skenario, tujuan = {}) {
  const { jumlah_kg, lama_hari, harga_per_kg } = skenario;
  const porsi = jumlah_kg / keadaan.bobot_kg;
  const mati = keadaan.rata_mati_kg * porsi * lama_hari;
  const susut = (jumlah_kg * keadaan.susut_persen_per_hari * lama_hari) / 100;
  const bobot_kg = Math.max(0, bulatKg(jumlah_kg - susut - mati));
  const biaya_menahan = keadaan.biaya_per_hari * lama_hari;

  const melanggar = [];
  if (tujuan.batas_tanggal && lama_hari > selisihHari(keadaan.tanggal, tujuan.batas_tanggal)) melanggar.push('batas_tanggal');
  if (tujuan.harga_terendah && harga_per_kg < tujuan.harga_terendah) melanggar.push('harga_terendah');

  return {
    jumlah_kg,
    lama_hari,
    harga_per_kg,
    bobot_kg,
    biaya_menahan,
    hasil: Math.round(bobot_kg * (harga_per_kg - keadaan.ongkos_kirim_per_kg) - biaya_menahan),
    melanggar,
  };
}

module.exports = { bulatKg, selisihHari, harga, untung, jarakKm, kondisiTahan, stokBisaDijual, simulasi };
