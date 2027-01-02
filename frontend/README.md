# Frontend KawanPanen

React dan Vite, CSS biasa. Tampilan mengikuti `Desain KawanPanen.pdf`, kontrak API mengikuti `backend/RENCANA.md`.

## Menjalankan

Nyalakan backend dulu (`npm run dev` di folder `backend`), lalu di folder `frontend`:

| Perintah | Kegunaan |
|---|---|
| `npm install` | Memasang dependency |
| `npm run dev` | Menyalakan halaman di `http://localhost:5173` |
| `npm test` | Menguji format angka, tanggal, dan rumus pratinjau |
| `npm run build` | Membuat hasil akhir di `dist` |

Uji di HP: sambungkan HP ke Wi-Fi yang sama, lalu buka alamat `Network` yang dicetak `npm run dev`.

## Deploy ke Vercel

1. Root Directory: `frontend`. Framework: Vite.
2. Environment variable `VITE_API_URL`: alamat HTTPS backend, tanpa garis miring di akhir. Build di Vercel sengaja gagal jika ini kosong. Setelah diubah, deploy ulang.
3. Header keamanan (CSP dan lainnya) sudah diatur di `vercel.json`. Jika menambah layanan luar, izinkan alamatnya di sana.
4. Isi `FRONTEND_URL` di backend dengan alamat Vercel.

## Susunan file

| File | Isi |
|---|---|
| `src/main.jsx` | Alamat halaman, penjagaan peran, layar internet terputus (19) |
| `src/api.js` | Semua panggilan ke backend, sesi login, dan pencarian pembeli oleh agen |
| `src/kait.js` | `useMuat` memuat dan memperbarui data, `useAksi` mencegah tombol ditekan dua kali |
| `src/hitung.js` | Pratinjau angka saat isian diubah. Rumusnya harus sama dengan `backend/hitung.js` |
| `src/format.js` | Penulisan rupiah, berat, dan tanggal |
| `src/kota.js` | Daftar kota dan titiknya |
| `src/halaman/Masuk.jsx` | Layar 1, 26. Nomor akun mengikuti `backend/seed.js` |
| `src/halaman/Catat.jsx` | Layar 3, 4, 5, 18 |
| `src/halaman/Petani.jsx` | Layar 2, 11, 15, 25 |
| `src/halaman/Rencana.jsx` | Layar 6, 7, 8, 10, 12, 13, 16, 17, 23, 24 |
| `src/halaman/Pilih.jsx` | Layar 9, 14 |
| `src/halaman/BelumLaku.jsx` | Layar 20, 21, 22 |
| `src/halaman/Pembeli.jsx` | Layar 27 sampai 33 |

Tiap tab browser punya sesi sendiri, jadi petani dan pembeli bisa dibuka berdampingan saat demo.
