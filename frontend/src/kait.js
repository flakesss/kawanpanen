import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';

// Memuat data saat halaman dibuka, lalu mengulanginya tiap `jeda` milidetik selama layar terlihat.
// ambil(diam) dipanggil ulang jika kunci berubah. jeda boleh berupa fungsi dari data terakhir, 0 berarti berhenti.
export function useMuat(ambil, kunci, jeda = 0) {
  const [data, ubahData] = useState(null);
  const [galat, ubahGalat] = useState(null);
  const nomor = useRef(0);
  const berjalan = useRef(0);
  const ambilRef = useRef(ambil);
  ambilRef.current = ambil;

  const muat = useCallback(async (diam = false) => {
    const ini = ++nomor.current;
    berjalan.current++;
    try {
      const hasil = await ambilRef.current(diam);
      if (ini === nomor.current) { ubahData(hasil); ubahGalat(null); }
    } catch (err) {
      if (ini === nomor.current && !diam) ubahGalat(err);
    } finally {
      berjalan.current--;
    }
  }, []);

  // Jawaban pemuatan yang sedang berjalan diabaikan, karena isinya lebih lama daripada data ini.
  const setData = useCallback((baru) => { nomor.current++; ubahData(baru); ubahGalat(null); }, []);

  useEffect(() => {
    ubahData(null);
    muat();
    return () => { nomor.current++; };
  }, [kunci, muat]);

  const ms = typeof jeda === 'function' ? jeda(data) : jeda;
  useEffect(() => {
    if (!ms) return undefined;
    const ulang = () => { if (!document.hidden) muat(true); };
    // Saat sinyal lambat, tunggu jawaban sebelumnya. Permintaan baru akan membatalkannya dan halaman tidak pernah diperbarui.
    const pengulang = setInterval(() => { if (!berjalan.current) ulang(); }, ms);
    document.addEventListener('visibilitychange', ulang);
    return () => { clearInterval(pengulang); document.removeEventListener('visibilitychange', ulang); };
  }, [ms, muat]);

  return { data, galat, muat, setData };
}

// Menjalankan satu aksi tombol: mencegah tekan ganda dan menampilkan pesan jika gagal.
export function useAksi() {
  const { kabari } = useOutletContext();
  const [sibuk, ubahSibuk] = useState(false);
  const kunci = useRef(false);
  const jalankan = async (aksi, jikaGagal) => {
    if (kunci.current) return;
    kunci.current = true;
    ubahSibuk(true);
    try {
      await aksi();
    } catch (err) {
      kabari(err.message);
      jikaGagal?.(err);
    } finally {
      kunci.current = false;
      ubahSibuk(false);
    }
  };
  return { sibuk, jalankan };
}
