import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { bacaSesi, masuk } from '../api.js';
import { gambarPembeli, keranjang } from '../gambar.js';
import { useAksi } from '../kait.js';
import { Ikon, Kepala } from '../komponen.jsx';

// Nomor dan nama akun mengikuti backend/seed.js, urutannya mengikuti desain.
const PETANI = 1;
const PEMBELI = [
  { id: 2, nama: 'Katering Bu Sari', jenis: 'katering', sebutan: 'Katering' },
  { id: 3, nama: 'RM Saung Nila', jenis: 'rumah_makan', sebutan: 'Rumah makan' },
  { id: 4, nama: 'Pedagang Pak Asep', jenis: 'pedagang', sebutan: 'Pedagang pasar' },
  { id: 6, nama: 'Abon Ikan Galuh', jenis: 'pengolah', sebutan: 'Pengolah ikan' },
  { id: 5, nama: 'Warga RW 05', jenis: 'warga', sebutan: 'Warga sekitar' },
];

// Layar 1
export function Masuk() {
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  useEffect(() => {
    const sesi = bacaSesi();
    if (sesi) pindah(`/${sesi.pengguna.peran}`, { replace: true });
  }, [pindah]);

  return (
    <main className="layar">
      <div className="merek"><Ikon nama="ikan" ukuran={28} />KawanPanen</div>
      <div>
        <h1 className="judul-besar">Ikan laku sebelum hari panen</h1>
        <p className="redup" style={{ marginTop: 12 }}>Kami carikan pembelinya,<br />Anda yang memutuskan.</p>
      </div>
      <div className="tengah isi-tengah"><img src={keranjang} alt="Keranjang berisi ikan nila" width="306" style={{ maxWidth: '100%' }} /></div>
      <div className="kaki">
        <button className="tombol" disabled={sibuk}
          onClick={() => jalankan(async () => { await masuk(PETANI); pindah('/petani', { replace: true }); })}>
          Masuk sebagai petani
        </button>
        <button className="tombol lembut" disabled={sibuk} onClick={() => pindah('/masuk-pembeli')}>Masuk sebagai pembeli</button>
      </div>
    </main>
  );
}

// Layar 26
export function PilihAkun() {
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  return (
    <main className="layar">
      <Kepala judul="Masuk sebagai pembeli" ke="/" />
      <div>
        <h1>Pilih akun contoh</h1>
        <p className="redup">Semua akun berisi data contoh</p>
      </div>
      <div className="kartu daftar">
        {PEMBELI.map((p) => (
          <button key={p.id} className="butir" disabled={sibuk}
            onClick={() => jalankan(async () => { await masuk(p.id); pindah('/pembeli', { replace: true }); })}>
            <img className="gambar" src={gambarPembeli[p.jenis]} alt="" />
            <div><strong>{p.nama}</strong>{!p.nama.startsWith(p.sebutan) && <small>{p.sebutan}</small>}</div>
            <Ikon nama="lanjut" ukuran={20} />
          </button>
        ))}
      </div>
    </main>
  );
}
