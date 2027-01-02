# Aturan kode KawanPanen

Baca file ini dan `backend/schema.sql` sebelum menulis kode. Nama tabel, kolom, dan status harus mengikuti `schema.sql`, jangan mengarang. Kontrak API dan urutan kerja ada di `backend/RENCANA.md`.

## Stack
- Backend: Node.js, Express, JavaScript (CommonJS), di folder `backend/`.
- Database: PostgreSQL di Supabase, diakses dengan `pg` dan SQL langsung. Jangan memakai `supabase-js` atau ORM.
- Validasi masukan dengan Zod, login dengan `jsonwebtoken`.
- Deploy: backend dan agen berjalan di Docker pada server kampus, database tetap di Supabase.
- Perintah terminal di laptop ditulis untuk CMD Windows.

## Tipe data
- Berat memakai `NUMERIC(10,2)` karena timbangan di lapangan bisa berkoma, misalnya 200,5 kg. Jangan diganti ke `INTEGER`.
- Harga dan biaya memakai `INTEGER` rupiah. Bulatkan dengan `Math.round()` setelah dikali berat.
- `pg` membaca `NUMERIC` sebagai teks dan `DATE` sebagai objek Date yang bisa mundur sehari. Karena itu `backend/db.js` wajib memuat dua baris ini, jangan dihapus:
  ```js
  types.setTypeParser(1700, Number);   // NUMERIC jadi angka
  types.setTypeParser(1082, (v) => v); // DATE tetap '2027-01-15'
  ```
- Semua kueri memakai `pool` dari `backend/db.js`. Jangan membuat `Pool` atau `Client` baru. `Pool` memakai `max: 5` karena session pooler Supabase dibatasi 15 koneksi.
- Kolom `JSONB` diisi dengan `JSON.stringify()`. Kolom `TEXT[]` diisi array biasa.

## Stok
- `panen.sisa_kg` adalah stok yang belum dijanjikan. Berkurang saat penawaran menjadi `terkirim`, kembali saat `ditolak` atau `dibatalkan`.
- Tambah dan kurangi stok di SQL, jangan di JavaScript: `UPDATE panen SET sisa_kg = sisa_kg - $1 WHERE id = $2`.
- Perubahan stok dan status berjalan dalam satu transaksi (`BEGIN`, `SELECT ... FOR UPDATE` pada baris `panen`, `COMMIT`) dengan satu client dari `pool.connect()`.
- Ubah status dengan syarat status lama (`WHERE id = $1 AND status = 'terkirim'`) agar tombol aman ditekan dua kali.
- Aturan penawaran hanya diperiksa di `periksaPenawaran` pada `backend/stok.js`. Jangan membuat pemeriksaan kedua di tempat lain.
- Setelah mengubah `hitung.js` atau `stok.js`, jalankan `npm test` di folder `backend`.

## Batas agen AI
- Backend menghitung uang, stok, dan simulasi. Agen hanya memilih, mengusulkan, dan menjelaskan.
- Penawaran tidak boleh menjadi `terkirim` sebelum petani menyetujui rencana.
- Harga di bawah harga terendah ditolak backend. Jika tujuan dan memori berbeda, yang lebih tinggi berlaku.
- Penyusunan ulang paling banyak 2 kali per rencana awal, dan 8 panggilan fungsi per sesi.

## Keamanan
- Identitas pengguna diambil dari token login, bukan dari isi permintaan. Periksa peran dan kepemilikan data di setiap endpoint.
- Nilai selalu dikirim sebagai parameter (`$1`), jangan digabung ke teks SQL.
- `.env` tidak boleh masuk Git.

Jika sebuah aturan perlu berubah, ubah file ini dan `schema.sql` bersamaan.

Tabel sudah dibuat di Supabase dari `schema.sql`. Mengubah file itu tidak mengubah database, jadi jalankan juga `ALTER TABLE` yang sesuai.
