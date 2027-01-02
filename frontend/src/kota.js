// Backend memerlukan titik lokasi untuk menghitung jarak, jadi petani cukup memilih nama kota.
// Titiknya pusat kota, cukup untuk mengurutkan pembeli terdekat.
export const KOTA = {
  Ciamis: [-7.3272, 108.3531],
  Banjar: [-7.3707, 108.5342],
  Cijeungjing: [-7.3394, 108.3902],
  Cikoneng: [-7.3088, 108.2861],
  Cipaku: [-7.2486, 108.3689],
  Tasikmalaya: [-7.3274, 108.2207],
  Pangandaran: [-7.6967, 108.6541],
  Bandung: [-6.9175, 107.6191],
  Bekasi: [-6.2383, 106.9756],
  Bogor: [-6.5971, 106.8060],
  Cianjur: [-6.8168, 107.1425],
  Cilacap: [-7.7167, 109.0150],
  Cirebon: [-6.7320, 108.5523],
  Depok: [-6.4025, 106.7942],
  Garut: [-7.2279, 107.9087],
  Indramayu: [-6.3264, 108.3200],
  Jakarta: [-6.2088, 106.8456],
  Karawang: [-6.3227, 107.3376],
  Kuningan: [-6.9758, 108.4830],
  Majalengka: [-6.8364, 108.2274],
  Purwakarta: [-6.5569, 107.4431],
  Purwokerto: [-7.4245, 109.2302],
  Subang: [-6.5716, 107.7587],
  Sukabumi: [-6.9277, 106.9300],
  Sumedang: [-6.8586, 107.9164],
};

export const titik = (lokasi) => ({ lokasi, lat: KOTA[lokasi][0], lng: KOTA[lokasi][1] });
