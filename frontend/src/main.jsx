import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration, useMatches } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import './gaya.css';
import { bacaSesi, cobaLagi, keluar, pasangLayarTerputus } from './api.js';
import { nilaBiru } from './gambar.js';
import { Masuk, PilihAkun } from './halaman/Masuk.jsx';
import Catat from './halaman/Catat.jsx';
import { Beranda, Penjualan, Terjual } from './halaman/Petani.jsx';
import { Bandingkan, CaraMemilih, Rencana, Terkirim } from './halaman/Rencana.jsx';
import { PilihPembeli, UbahRencana } from './halaman/Pilih.jsx';
import { CatatMati, Pantau, Tahan } from './halaman/BelumLaku.jsx';
import { BerandaPembeli, CariIkan, Pesanan, Tawaran } from './halaman/Pembeli.jsx';

// Layar 19. Memakai <dialog> supaya tetap di atas lembar konfirmasi yang sedang terbuka.
function Terputus() {
  const ref = useRef(null);
  const buka = () => { if (ref.current && !ref.current.open) ref.current.showModal(); };
  useEffect(() => {
    buka();
    window.addEventListener('online', cobaLagi);
    return () => window.removeEventListener('online', cobaLagi);
  }, []);
  return (
    <dialog ref={ref} className="penutup" aria-label="Internet terputus" onCancel={(e) => e.preventDefault()} onClose={buka}>
      <div className="layar">
        <div className="tengah isi-tengah">
          <img src={nilaBiru} alt="" width="216" />
          <h1>Internet terputus</h1>
          <p className="redup">Periksa sinyal, lalu coba lagi.<br />Isian Anda masih ada di layar.</p>
        </div>
        <div className="kaki"><button className="tombol" onClick={cobaLagi}>Coba lagi</button></div>
      </div>
    </dialog>
  );
}

function Kerangka() {
  const [kabar, ubahKabar] = useState(null);
  const [putus, ubahPutus] = useState(false);
  const wadah = useRef(null);
  const { pathname, handle } = useMatches().at(-1);
  // Judul dan fokus ikut berpindah supaya pembaca layar tahu halamannya berganti.
  useEffect(() => {
    document.title = handle ? `${handle} - KawanPanen` : 'KawanPanen';
    wadah.current.focus({ preventScroll: true });
  }, [pathname, handle]);
  useEffect(() => pasangLayarTerputus(ubahPutus), []);
  useEffect(() => {
    if (!kabar) return undefined;
    const hapus = setTimeout(() => ubahKabar(null), 6000);
    return () => clearTimeout(hapus);
  }, [kabar]);

  return (
    <>
      <div ref={wadah} tabIndex={-1} className="wadah"><Outlet context={{ kabari: (teks) => ubahKabar({ teks }) }} /></div>
      {kabar && <div className="kabar" role="alert">{kabar.teks}</div>}
      {putus && <Terputus />}
      <ScrollRestoration />
    </>
  );
}

// Pengganti halaman kesalahan bawaan router yang berisi kode untuk pengembang.
function Rusak() {
  return (
    <main className="layar">
      <div className="tengah isi-tengah" role="alert">
        <img src={nilaBiru} alt="" width="216" />
        <h1>Halaman ini bermasalah</h1>
        <p className="redup">Data Anda tetap aman.<br />Muat ulang halaman untuk melanjutkan.</p>
      </div>
      <div className="kaki">
        <button className="tombol" onClick={() => window.location.reload()}>Muat ulang</button>
        <button className="tombol lembut" onClick={keluar}>Masuk ulang</button>
      </div>
    </main>
  );
}

// Halaman hanya dibuka untuk peran yang sesuai. Backend tetap memeriksa token di setiap permintaan.
function Khusus({ peran }) {
  const sesi = bacaSesi();
  if (!sesi) return <Navigate to="/" replace />;
  if (sesi.pengguna.peran !== peran) return <Navigate to={`/${sesi.pengguna.peran}`} replace />;
  return <Kerangka />;
}

const rute = createBrowserRouter([
  {
    element: <Kerangka />,
    errorElement: <Rusak />,
    children: [{ path: '/', element: <Masuk /> }, { path: '/masuk-pembeli', element: <PilihAkun />, handle: 'Pilih akun' }],
  },
  {
    path: '/petani',
    element: <Khusus peran="petani" />,
    errorElement: <Rusak />,
    children: [
      { index: true, element: <Beranda />, handle: 'Beranda' },
      { path: 'catat', element: <Catat />, handle: 'Catat panen' },
      { path: 'penjualan', element: <Penjualan />, handle: 'Penjualan' },
      { path: 'panen/:id/rencana', element: <Rencana />, handle: 'Rencana jual' },
      { path: 'panen/:id/cara', element: <CaraMemilih />, handle: 'Cara kami memilih' },
      { path: 'panen/:id/ubah', element: <UbahRencana />, handle: 'Ubah rencana' },
      { path: 'panen/:id/terkirim', element: <Terkirim />, handle: 'Tawaran terkirim' },
      { path: 'panen/:id/pilih', element: <PilihPembeli />, handle: 'Pilih pembeli' },
      { path: 'panen/:id/bandingkan', element: <Bandingkan />, handle: 'Bandingkan pilihan' },
      { path: 'panen/:id/tahan', element: <Tahan />, handle: 'Ikan belum laku' },
      { path: 'panen/:id/pantau', element: <Pantau />, handle: 'Pantau ikan' },
      { path: 'panen/:id/mati', element: <CatatMati />, handle: 'Catat ikan mati' },
      { path: 'panen/:id/terjual', element: <Terjual />, handle: 'Hasil penjualan' },
    ],
  },
  {
    path: '/pembeli',
    element: <Khusus peran="pembeli" />,
    errorElement: <Rusak />,
    children: [
      { index: true, element: <BerandaPembeli />, handle: 'Beranda' },
      { path: 'cari', element: <CariIkan />, handle: 'Cari ikan' },
      { path: 'pesanan', element: <Pesanan />, handle: 'Pesanan saya' },
      { path: 'tawaran/:id', element: <Tawaran />, handle: 'Tawaran' },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);

createRoot(document.getElementById('root')).render(<RouterProvider router={rute} />);
