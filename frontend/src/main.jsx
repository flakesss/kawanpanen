import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import './gaya.css';
import { bacaSesi, cobaLagi, pasangLayarTerputus } from './api.js';
import { nilaBiru } from './gambar.js';
import { Masuk, PilihAkun } from './halaman/Masuk.jsx';
import Catat from './halaman/Catat.jsx';
import { Beranda, Penjualan, Terjual } from './halaman/Petani.jsx';
import { Bandingkan, CaraMemilih, Rencana, Terkirim } from './halaman/Rencana.jsx';
import { PilihPembeli, UbahRencana } from './halaman/Pilih.jsx';
import { CatatMati, Pantau, Tahan } from './halaman/BelumLaku.jsx';
import { BerandaPembeli, CariIkan, Pesanan, Tawaran } from './halaman/Pembeli.jsx';

function Kerangka() {
  const [kabar, ubahKabar] = useState(null);
  const [putus, ubahPutus] = useState(false);
  const tombol = useRef(null);
  useEffect(() => pasangLayarTerputus(ubahPutus), []);
  useEffect(() => { if (putus) tombol.current?.focus(); }, [putus]);
  useEffect(() => {
    if (!kabar) return undefined;
    const hapus = setTimeout(() => ubahKabar(null), 6000);
    return () => clearTimeout(hapus);
  }, [kabar]);

  return (
    <>
      <div inert={putus}><Outlet context={{ kabari: (teks) => ubahKabar({ teks }) }} /></div>
      {kabar && <div className="kabar" role="alert">{kabar.teks}</div>}
      {putus && (
        <div className="penutup" role="alertdialog" aria-label="Internet terputus">
          <div className="layar">
            <div className="tengah isi-tengah">
              <img src={nilaBiru} alt="" width="216" />
              <h1>Internet terputus</h1>
              <p className="redup">Periksa sinyal, lalu coba lagi.<br />Isian Anda masih ada di layar.</p>
            </div>
            <div className="kaki"><button ref={tombol} className="tombol" onClick={cobaLagi}>Coba lagi</button></div>
          </div>
        </div>
      )}
      <ScrollRestoration />
    </>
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
    children: [{ path: '/', element: <Masuk /> }, { path: '/masuk-pembeli', element: <PilihAkun /> }],
  },
  {
    path: '/petani',
    element: <Khusus peran="petani" />,
    children: [
      { index: true, element: <Beranda /> },
      { path: 'catat', element: <Catat /> },
      { path: 'penjualan', element: <Penjualan /> },
      { path: 'panen/:id/rencana', element: <Rencana /> },
      { path: 'panen/:id/cara', element: <CaraMemilih /> },
      { path: 'panen/:id/ubah', element: <UbahRencana /> },
      { path: 'panen/:id/terkirim', element: <Terkirim /> },
      { path: 'panen/:id/pilih', element: <PilihPembeli /> },
      { path: 'panen/:id/bandingkan', element: <Bandingkan /> },
      { path: 'panen/:id/tahan', element: <Tahan /> },
      { path: 'panen/:id/pantau', element: <Pantau /> },
      { path: 'panen/:id/mati', element: <CatatMati /> },
      { path: 'panen/:id/terjual', element: <Terjual /> },
    ],
  },
  {
    path: '/pembeli',
    element: <Khusus peran="pembeli" />,
    children: [
      { index: true, element: <BerandaPembeli /> },
      { path: 'cari', element: <CariIkan /> },
      { path: 'pesanan', element: <Pesanan /> },
      { path: 'tawaran/:id', element: <Tawaran /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);

createRoot(document.getElementById('root')).render(<RouterProvider router={rute} />);
