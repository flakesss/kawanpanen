# Rencana server dan backend KawanPanen

Aturan kode ada di `AGENTS.md`, struktur tabel di `backend/schema.sql`. Dokumen ini berisi urutan kerja, kontrak API, dan cara deploy.

## 1. Susunan server

```
Frontend (Vercel)
   |  HTTPS lewat Cloudflare Tunnel
Server kampus, Docker
   └─ container backend: Express + agen  ---->  API model bahasa (port 443)
   |  pg, session pooler (port 5432)
PostgreSQL (Supabase, Singapura)
```

| Keputusan | Alasan |
|---|---|
| Backend dan agen dalam satu container | Satu proses, satu log, dan agen memanggil fungsi backend langsung. Jika agen memakai Python, tambahkan container kedua yang tidak dibuka ke internet |
| Database tetap di Supabase | Data aman walaupun server kampus bermasalah, dan pindah server tidak perlu memindahkan data |
| `max: 5` pada `Pool` | Session pooler dibatasi 15 koneksi. Bawaan `pg` 10, jadi laptop dan server bersamaan bisa melewati batas |
| Render sebagai cadangan | Memakai Dockerfile yang sama, sehingga bisa dinyalakan cepat jika server kampus mati |

Variabel lingkungan: `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, kunci API model, dan `PORT`.

## 2. Susunan file

```
backend/
  index.js          menyalakan server, CORS, memasang rute, /health, penanganan error
  db.js             pool, dua setTypeParser, transaksi(fn)
  umum.js           gagal(status, pesan), hariIni() dalam WIB, aturan isian
  auth.js           /masuk-demo, wajibMasuk(peran)
  hitung.js         semua rumus, tanpa database
  pembeli.js        cariPembeli
  stok.js           membaca panen, memeriksa, mengirim, dan melepas penawaran
  rute/panen.js     7 API panen
  rute/rencana.js   keputusan petani
  rute/kebutuhan.js 2 API kebutuhan
  rute/penawaran.js jawab dan batal
  agen/fungsi.js    empat fungsi agen dan pencatat langkah
  agen/pemicu.js    kapan agen dijalankan, batas waktu dan jumlah
  agen/index.js     jalankanAgen. Sekarang pengganti sementara tanpa AI, isinya diganti Fakhri
  seed.js           mengosongkan dan mengisi ulang data demo
  hitung.test.js    uji angka contoh PRD
  stok.test.js      uji stok, tombol ganda, dan dua persetujuan bersamaan
```

Rute hanya memeriksa masukan, memanggil fungsi, dan membalas. Logika yang dipakai lebih dari satu rute ada di file bersama:

| File | Fungsi | Dipakai oleh |
|---|---|---|
| `db.js` | `transaksi(fn)`: `BEGIN`, `COMMIT`, `ROLLBACK`, lalu melepas client | Semua perubahan stok dan rencana |
| `hitung.js` | `harga`, `untung`, `jarakKm`, `kondisiTahan` (bobot, sisa hari, tahap), `simulasi`, `stokBisaDijual` | `pembeli.js`, `stok.js`, `rute/panen.js`, `agen/fungsi.js` |
| `pembeli.js` | `cariPembeli`: saring tanggal, sisa kebutuhan, dan yang pernah menolak; urutkan untung lalu jarak | `GET /panen/:id`, `cari_pembeli`, `periksaPenawaran` |
| `stok.js` | `muatPanen` dan `kunciPanen`: panen beserta memori petani, kondisi tertahan, dan stok | Semua yang membaca panen |
| `stok.js` | `periksaPenawaran`: harga terendah, harga maksimal, sisa kebutuhan, stok | `simpan_rencana`, setujui, ubah, pilih sendiri |
| `stok.js` | `putuskanRencana`, `pilihSendiri`, `ubahPenawaran` | Setujui, ubah, tolak rencana; pilih sendiri; terima, tolak, batal penawaran |
| `stok.js` | `perbaruiTahap`: menyimpan tahap panen tertahan, hasilnya `true` jika berubah | Membuka panen, tandai tertahan, catatan harian, tolak dan batal penawaran |
| `agen/pemicu.js` | `picuAgen` (ditunggu) dan `picuDiBelakang` (tidak ditunggu): batas 30 detik, 100 kali per jam, 2 penyusunan ulang | `rute/panen.js`, `rute/penawaran.js` |

Fitur dan tempatnya:

| Fitur | File |
|---|---|
| AK-1 | `auth.js` |
| PN-1, PN-2, PN-3 | `rute/panen.js`, `hitung.js`; total biaya oleh database |
| KB-1 | `rute/kebutuhan.js` |
| CP-1 | `pembeli.js` |
| RC-1, RC-3 | `agen/index.js`, `agen/fungsi.js` |
| RC-2 | `rute/rencana.js`, `stok.js` |
| RC-4, TH-4 | `agen/pemicu.js` |
| PW-1, PW-2 | `rute/penawaran.js`, `stok.js` |
| TH-1, TH-2, TH-3 | `rute/panen.js`, `hitung.js` |
| TH-5 | `stok.js` |
| TH-6 | `hitung.js`, `agen/fungsi.js` |
| RW-1 | `agen/fungsi.js`, `rute/panen.js` |

## 3. Kontrak API

Semua permintaan selain `/health` dan `/masuk-demo` membawa `Authorization: Bearer <token>`.
Angka dikirim sebagai angka JSON, bukan teks dari kolom formulir. Tanggal ditulis `"2027-01-15"`.

| Alamat | Peran | Isi permintaan | Hasil |
|---|---|---|---|
| `GET /health` | - | - | `{status}` |
| `POST /masuk-demo` | - | `pengguna_id`: 1 Pak Budi, 2 sampai 6 pembeli | `{token, pengguna}` |
| `GET /panen` | petani | - | Daftar panen miliknya |
| `POST /panen` | petani | `berat_kg`, `ukuran`, `lokasi`, `lat`, `lng`, `tanggal_siap`. Tidak wajib: `biaya_bibit`, `biaya_pakan`, `biaya_listrik`, `biaya_vitamin`, `biaya_lain`, `target_untung_per_kg`, `ongkos_kirim_per_kg`, `tujuan`, `harga_terendah` | Detail panen |
| `GET /panen/:id` | petani | - | Detail panen |
| `POST /panen/:id/rencana` | petani | `tujuan` dan `harga_terendah` (tidak wajib, menggantikan yang tersimpan) untuk meminta agen, atau `penawaran[]` untuk memilih sendiri | Detail panen |
| `POST /rencana/:id/keputusan` | petani | `keputusan`: `setujui`, `ubah`, `tolak`; `penawaran[]` jika `ubah` | Detail panen |
| `POST /panen/:id/tertahan` | petani | `tanggal_mulai`, `cara_tahan`, `biaya_per_hari`, `harga_perkiraan`. Tidak wajib: `susut_persen_per_hari` (1), `batas_hari` (14), `harga_terendah`. Kirim lagi untuk memperbaiki angkanya | Detail panen |
| `POST /panen/:id/catatan-harian` | petani | `tanggal`, `mati_kg`. Tanggal yang sama menimpa catatan lama | Detail panen dan `tahap_berubah` |
| `GET /panen/:id/riwayat-agen` | petani | - | Langkah agen berurutan: `sesi`, `pemicu`, `langkah`, `fungsi`, `masukan`, `hasil`, `waktu` |
| `GET /kebutuhan` | pembeli | - | Kebutuhan miliknya beserta `penawaran[]`, tanpa `draf` |
| `POST /kebutuhan` | pembeli | `jumlah_kg`, `harga_maks_per_kg`, `lokasi`, `lat`, `lng`, `tanggal_mulai`, `tanggal_selesai` | Kebutuhan |
| `POST /penawaran/:id/jawab` | pembeli | `jawaban`: `terima`, `tolak` | Penawaran |
| `POST /penawaran/:id/batal` | pembeli | - | Penawaran |

`penawaran[]` berisi `{ "kebutuhan_id": 1, "jumlah_kg": 300, "harga_per_kg": 22000 }`.

Error selalu berbentuk `{ "pesan": "..." }`:

| Kode | Arti |
|---|---|
| 400 | Isian salah |
| 401 | Belum masuk atau token tidak berlaku |
| 403 | Peran tidak sesuai, misalnya pembeli membuka data petani |
| 404 | Tidak ada atau bukan miliknya |
| 409 | Stok kurang atau sudah diproses. Baca ulang datanya |
| 429 | Agen sudah dipakai 100 kali dalam satu jam |
| 503 | Agen gagal atau melewati 30 detik. Petani memilih sendiri dari `calon_pembeli` |

### Detail panen
Semua kolom tabel `panen`, ditambah:

```json
{
  "preferensi": { "harga_terendah": 12000, "cara_tahan": "Kolam penampungan", "biaya_per_hari": 40000, "susut_persen_per_hari": 1 },
  "hari_ini": "2027-01-01",
  "stok_bisa_dijual_kg": 400,
  "tanggal_kirim": "2027-01-15",
  "hitungan": { "impas": 17500, "minimum": 19500, "penawaran_awal": 20500 },
  "calon_pembeli": [
    { "kebutuhan_id": 1, "nama": "Katering Bu Sari", "jenis_pembeli": "katering", "butuh_kg": 300,
      "jumlah_kg": 300, "harga_per_kg": 22000, "untung": 1050000, "jarak_km": 8.4 }
  ],
  "rencana": {
    "id": 1, "pemicu": "permintaan_petani", "penawaran_pemicu_id": null, "penyusunan_ke": 0, "status": "menunggu",
    "tafsir_tujuan": { "batas_tanggal": "2027-01-17", "harga_terendah": 15000, "prioritas": "jumlah_besar" },
    "skenario": [
      { "jumlah_kg": 100, "lama_hari": 3, "harga_per_kg": 18000, "bobot_kg": 97, "biaya_menahan": 120000,
        "hasil": 1529000, "melanggar": ["batas_tanggal"] }
    ],
    "alasan": "...", "peringatan": [],
    "penawaran": [
      { "id": 1, "kebutuhan_id": 1, "nama": "Katering Bu Sari", "jenis_pembeli": "katering", "jumlah_kg": 300,
        "harga_per_kg": 22000, "untung": 1050000, "jadwal_kirim": "2027-01-15", "status": "draf" }
    ]
  },
  "penawaran": [],
  "tertahan": null,
  "agen_berjalan": false
}
```

Saat ikan ditahan, `tertahan` berisi:

```json
{
  "tanggal_mulai": "2027-01-15", "berat_awal_kg": 400, "cara_tahan": "Kolam penampungan", "biaya_per_hari": 40000,
  "susut_persen_per_hari": 1, "harga_perkiraan": 16000, "batas_hari": 14,
  "tanggal": "2027-01-20", "hari": 5, "bobot_kg": 332, "mati_kg": 48, "rata_mati_kg": 16,
  "nilai_hilang_persen": 17, "sisa_hari": 6, "tahap": 2,
  "nilai_hari_ini": 4780000, "hasil_laku": 2740000, "hasil_tidak_laku": -440000,
  "catatan": [
    { "tanggal": "2027-01-18", "mati_kg": 12 },
    { "tanggal": "2027-01-19", "mati_kg": 16 },
    { "tanggal": "2027-01-20", "mati_kg": 20 }
  ]
}
```

- `rencana` adalah rencana terakhir, atau `null`. Tombol Setuju, Ubah, dan Tolak hanya untuk `status` `menunggu`.
- `rencana.penawaran_pemicu_id` adalah `id` penawaran yang batal atau ditolak sehingga rencana ini dibuat, dan ada di daftar `penawaran`. Nilainya `null` untuk pemicu lain.
- `penawaran` berisi semua yang sudah terkirim ke pembeli dari semua rencana.
- `nilai_hari_ini`, `hasil_laku`, dan `hasil_tidak_laku` adalah hasil bersih: dijual hari ini, ditahan sampai `sisa_hari` habis lalu laku, atau ditahan dan tidak laku.
- `tahap`: 1 pertahankan harga, 2 turunkan bertahap, 3 selamatkan nilai.
- `hari_ini` mengikuti catatan terakhir saat ikan ditahan, jadi pakai nilai ini untuk mengisi tanggal di formulir.
- `preferensi` dipakai untuk mengisi otomatis formulir panen tertahan.
- Selama halaman terbuka, baca ulang `GET /panen/:id` tiap 10 sampai 15 detik, atau tiap 3 detik jika `agen_berjalan` bernilai `true`. Saat dibaca, backend juga memanggil agen jika tahap berganti karena hari berjalan.

## 4. Alur penting

### Setujui rencana
Satu transaksi dengan satu client:
1. Pastikan rencana milik petani itu, lalu kunci baris `panen` dengan `FOR UPDATE`.
2. Ubah rencana ke `disetujui` dengan syarat masih `menunggu`. Jika tidak ada baris yang berubah, balas 409.
3. Kunci baris `kebutuhan` yang dituju, karena pembeli yang sama bisa diperebutkan panen lain.
4. Periksa lagi harga terendah, harga maksimal pembeli, sisa kebutuhan pembeli, dan stok yang bisa dijual.
5. Kurangi `sisa_kg`, lalu ganti `draf` dengan penawaran `terkirim`. Jika `ubah`, isinya pilihan petani.
6. `COMMIT`. Setiap kegagalan menjalankan `ROLLBACK`.

### Terima, tolak, batal
- Ubah status hanya jika status lama cocok: `terkirim` untuk terima dan tolak, `diterima` untuk batal.
- Tolak dan batal mengembalikan `sisa_kg` dalam transaksi yang sama. Jika ikan sedang ditahan, `berat_awal_kg` ikut naik ke `sisa_kg` yang baru supaya nilai dan sisa harinya benar.
- Panen menjadi `terjual` jika stok yang bisa dijual habis, ada penawaran `diterima`, dan tidak ada yang masih `terkirim`. Jika ada yang batal, status kembali ke `tertahan` atau `aktif`.

### Stok yang bisa dijual
- Panen biasa: `sisa_kg`.
- Panen tertahan: `sisa_kg - (berat_awal_kg - bobot hari ini)`, paling kecil 0. Contoh: 200 - (200 - 193) = 193 kg.

### Tanggal
- Hari ini memakai WIB: `new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' })`. Container memakai UTC.
- Untuk panen tertahan, hari berjalan adalah yang paling akhir di antara hari ini, `tanggal_mulai`, dan `tanggal` catatan terakhir. Waktu demo bisa dipercepat dengan mengisi catatan bertanggal maju, paling jauh sampai `batas_hari`.

## 5. Sambungan dengan agen

Fakhri mengganti isi `jalankanAgen({ pemicu, panen, fungsi, sinyal })` di `agen/index.js`. Isinya sekarang hanya langkah tetap tanpa model bahasa, supaya backend dan frontend bisa diuji lebih dulu. Selama belum diganti, syarat agen di guidebook belum terpenuhi.

Backend memberi `fungsi` yang sudah terikat ke satu panen, sehingga model tidak bisa membuka data petani lain.

| Fungsi | Masukan | Yang dikerjakan backend |
|---|---|---|
| `ambil_preferensi` | - | Hari ini, tujuan, harga terendah, dan cara menahan |
| `cari_pembeli` | `harga_minimal` (tidak wajib) | Sisa stok dan pembeli cocok, diurutkan dari untung lalu jarak. Yang pernah menolak atau batal tidak ikut |
| `hitung_opsi_tahan` | `skenario[]`, `batas_tanggal`, `harga_terendah` | Menghitung tiap skenario dan menandai yang melanggar tujuan |
| `simpan_rencana` | Lihat contoh | Memeriksa bentuk, harga, stok, pembeli, dan batas tanggal. Mengisi `jadwal_kirim`, mengganti rencana lama yang masih `menunggu` |

Contoh masukan `simpan_rencana`:

```json
{
  "tafsir_tujuan": { "batas_tanggal": null, "harga_terendah": 15000, "prioritas": "jumlah_besar" },
  "pembagian": [{ "kebutuhan_id": 2, "jumlah_kg": 200, "harga_per_kg": 21000 }],
  "skenario": [{ "jumlah_kg": 200, "lama_hari": 3, "harga_per_kg": 18000 }],
  "alasan": "Rumah makan menyerap separuh stok dengan harga tertinggi.",
  "peringatan": []
}
```

Dua hal berbeda dari contoh di PRD: nama kolomnya `kebutuhan_id` agar sama dengan tabel, dan `id_panen`, `pemicu`, `penyusunan_ke` diisi backend. Hasil skenario juga selalu dihitung ulang backend, jadi angka karangan model tidak ikut tersimpan.

- Definisi fungsi untuk model bahasa bisa dibuat dari `skema` di `agen/fungsi.js`: `z.toJSONSchema(skema.simpan_rencana, { io: 'input' })`.
- Masukan yang salah dibalas `{ "gagal": "..." }`, bukan error, supaya agen bisa memperbaikinya pada langkah berikutnya.
- `pembagian` boleh kosong jika tidak ada pembeli yang cocok. Isi `alasan` dengan penjelasan dan usulan perubahan.
- Jika semua harga di bawah modal, urutan untung menaruh pembeli kecil di atas karena ruginya paling kecil. Pada tahap 3, agen perlu juga melihat jumlah kg yang terserap, jangan hanya mengambil urutan teratas.
- Setiap pemanggilan dicatat ke `riwayat_agen`. Panggilan ke-9 ditolak, dan satu pemicu hanya menghasilkan satu rencana.
- Model boleh memanggil beberapa fungsi sekaligus. Backend mengerjakannya bergantian sesuai urutan panggilan.
- Teruskan `sinyal` ke `fetch`, supaya panggilan ke model berhenti saat 30 detik habis. Sesudah itu semua fungsi menolak dipanggil.
- Hanya `POST /panen/:id/rencana` yang menunggu agen. Pemicu lain langsung membalas, lalu agen berjalan di belakang.
- Pemicu untuk panen yang sama dikerjakan bergantian.
- Setelah dua kali penyusunan ulang untuk satu rencana awal, agen tidak dipicu lagi.

## 6. Urutan kerja

Setiap tahap memakai hasil tahap sebelumnya. Lanjut hanya jika kolom terakhir sudah terpenuhi.

Kode tahap 1 sampai 7 sudah ada dan lulus uji di PostgreSQL 17 lokal pada 1 Januari. Yang belum: agen AI di `agen/index.js`, lalu tahap 8 dan 9.

| Tahap | Batas | File | Selesai jika |
|---|---|---|---|
| 1. Dasar | 1 Jan malam | `db.js`, `umum.js`, `index.js` | `/health` membalas `ok` |
| 2. Data dan masuk | 1 Jan malam | `seed.js`, `auth.js` | Masuk sebagai Pak Budi dan katering menghasilkan token |
| 3. Rumus | 2 Jan pagi | `hitung.js`, `hitung.test.js` | Uji PRD 1, 9, 10, 13 lulus |
| 4. Panen | 2 Jan 15.00 | `rute/panen.js` tanpa agen | Panen, tertahan, dan catatan harian berjalan |
| 5. Pembeli | 2 Jan malam | `rute/kebutuhan.js`, `pembeli.js` | `calon_pembeli` berurutan benar |
| 6. Stok | 3 Jan 15.00 | `stok.js`, `rute/rencana.js`, `rute/penawaran.js`, `stok.test.js` | Uji PRD 2, 3, 4, 6, 8 lulus |
| 7. Agen | 3 Jan 21.00 | `agen/fungsi.js`, `agen/pemicu.js` | Cerita lengkap berjalan dengan agen Fakhri |
| 8. Perbaikan | 4 Jan | Tanpa file baru | Uji PRD 5, 7, 11, 12, 14 lulus |
| 9. Rilis | 5 Jan | README, `Dockerfile`, `compose.yaml` | Aplikasi dibuka dari HP lain |

Deploy pertama ke server kampus dilakukan setelah tahap 4, tidak menunggu tahap 9.
Jika waktu kurang, lepaskan penyusunan ulang setelah penolakan (RC-4) lebih dulu.

## 7. Deploy dengan Docker di server kampus

### Yang harus dipastikan lebih dulu

| Pertanyaan | Cara memeriksa | Jika tidak bisa |
|---|---|---|
| Alamat Cloudflare Tunnel tetap sama setelah dinyalakan ulang? | Pakai tunnel bernama dengan domain sendiri, bukan alamat `trycloudflare.com` yang selalu berganti | Pakai Render |
| Bisa menghubungi Supabase di port 5432? | `docker run --rm postgres:17-alpine pg_isready -h aws-1-ap-southeast-1.pooler.supabase.com -p 5432` | Minta port keluar dibuka, atau pakai Render |
| Bisa menghubungi API model di port 443? | `curl -I https://alamat-api-model` | Sama seperti di atas |
| Menyala terus sampai 19 Januari, termasuk akhir pekan? | Tanya pengelola soal jadwal pemeliharaan | Siapkan Render sebagai cadangan |

### `backend/Dockerfile`

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
USER node
EXPOSE 3000
CMD ["node", "index.js"]
```

`backend/.dockerignore` berisi `node_modules` dan `.env`, agar rahasia tidak ikut masuk ke image.

### `compose.yaml`

```yaml
services:
  backend:
    build: ./backend
    env_file: ./backend/.env
    ports: ["127.0.0.1:3000:3000"]
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 5m
```

Port 3000 hanya dibuka untuk server itu sendiri; akses dari luar lewat Cloudflare Tunnel ke `http://localhost:3000`. `restart: unless-stopped` menyalakan lagi container setelah server dinyalakan ulang. `healthcheck` juga menjaga Supabase tetap aktif, karena proyek gratis dijeda setelah seminggu sepi.

### Langkah di server
1. `git clone` repositori, lalu buat `backend/.env` langsung di server.
2. `docker compose up -d --build`
3. Untuk pembaruan: `git pull`, lalu ulangi langkah 2.

Setelah 6 Januari 23.59 WIB kode dibekukan, jadi jangan `git pull` lagi.

### Cadangan
Jika alamat tunnel belum bisa dibuka dari HP dengan data seluler pada **3 Januari 21.00**, pakai Render (region Singapore, Docker, Root Directory `backend`). Paket gratisnya tidur setelah 15 menit sepi, sehingga `/health` perlu dipanggil dari luar tiap 10 menit. Jatah 750 jam per bulan hanya cukup untuk satu layanan yang menyala terus.

## 8. Menjalankan dan menguji

Di folder `backend`:

| Perintah | Kegunaan |
|---|---|
| `npm run seed` | Mengosongkan **semua** tabel, lalu mengisi ulang data demo |
| `npm run dev` | Menyalakan server dan memuat ulang saat kode berubah |
| `npm test` | Menguji rumus dan stok. Uji stok memakai database di `.env`, tetapi hanya menyentuh baris buatannya sendiri |

Yang masih harus diuji bersama sebelum dikumpulkan:
- Cerita lengkap dengan agen Fakhri, termasuk tujuan dengan batas waktu (uji PRD 12).
- Kunci API model dikosongkan: daftar calon pembeli tetap tampil (uji PRD 7).
- Token pembeli dipakai membuka `GET /panen/1` dari alamat server kampus: ditolak (uji PRD 8).
- Dua orang menekan Setuju dan Terima dari HP yang berbeda.
