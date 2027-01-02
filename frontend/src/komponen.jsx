import { useEffect, useId, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { tanggalPendek, tanggalTahun } from './format.js';
import { bulatKg } from './hitung.js';
import { nilaBiru } from './gambar.js';

const GARIS = {
  kembali: 'M15 5l-7 7 7 7',
  lanjut: 'M9 5l7 7-7 7',
  panah: 'M4 12h16M14 6l6 6-6 6',
  tambah: 'M12 5v14M5 12h14',
  kurang: 'M5 12h14',
  cek: 'M5 12.500l4.500 4.500L19 7.500',
  rumah: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  nota: 'M6 3h12v18H6zM9 8h6M9 12h6',
  kalender: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  awas: 'M12 4l9 16H3zM12 10v4M12 17v.01',
  ikan: 'M2 12c2.500-4 5.500-5.500 9-5.500 4 0 6.500 2.500 8 4.500l3-3v8l-3-3c-1.500 2-4 4.500-8 4.500-3.500 0-6.500-1.500-9-5.500zM7.500 11v.01',
};
export function Ikon({ nama, ukuran = 24 }) {
  return (
    <svg width={ukuran} height={ukuran} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={GARIS[nama]} />
    </svg>
  );
}

// ke kosong berarti kembali ke halaman sebelumnya, atau ke beranda jika halaman ini dibuka langsung dari tautan.
export const adaSebelumnya = () => (window.history.state?.idx ?? 0) > 0;
export function Kepala({ judul, ke, kembali }) {
  const pindah = useNavigate();
  const mundur = kembali ?? (() => (ke ? pindah(ke) : adaSebelumnya() ? pindah(-1) : pindah('/')));
  return (
    <header className="kepala">
      <button type="button" className="bulat" onClick={mundur} aria-label="Kembali"><Ikon nama="kembali" /></button>
      <h1>{judul}</h1>
    </header>
  );
}

export function Nav({ peran }) {
  const petani = peran === 'petani';
  return (
    <>
    <div className="jarak-nav" />
    <nav className="nav">
      <NavLink to={petani ? '/petani' : '/pembeli'} end><Ikon nama="rumah" />Beranda</NavLink>
      <NavLink to={petani ? '/petani/catat' : '/pembeli/cari'} className="tambah" aria-label={petani ? 'Catat panen' : 'Cari ikan'}>
        <Ikon nama="tambah" ukuran={28} />
      </NavLink>
      <NavLink to={petani ? '/petani/penjualan' : '/pembeli/pesanan'}><Ikon nama="nota" />{petani ? 'Penjualan' : 'Pesanan'}</NavLink>
    </nav>
    </>
  );
}

export const Baris = ({ nama, children, utama, rugi }) => (
  <div className={`baris${utama ? ' utama' : ''}`}><dt>{nama}</dt><dd className={rugi ? 'rugi' : undefined}>{children}</dd></div>
);

export const Peringatan = ({ children }) => (
  <div className="peringatan"><Ikon nama="awas" ukuran={22} /><div>{children}</div></div>
);

// Halaman selama data dimuat atau gagal dimuat.
export function Memuat({ galat, muat, judul }) {
  const [lama, ubahLama] = useState(false);
  useEffect(() => {
    const pengingat = setTimeout(() => ubahLama(true), 6000);
    return () => clearTimeout(pengingat);
  }, []);
  return (
    <main className="layar">
      {judul && <Kepala judul={judul} />}
      <div className="tengah isi-tengah" role="status">
        <img src={nilaBiru} alt="" width="160" />
        <p className="redup">{galat ? galat.message : lama ? 'Sinyal lambat, masih mencoba' : 'Sebentar, sedang memuat'}</p>
      </div>
      {galat && <div className="kaki"><button className="tombol" onClick={() => muat()}>Coba lagi</button></div>}
    </main>
  );
}

function Isian({ nama, salah, children }) {
  return (
    <label className={`isian${salah ? ' salah' : ''}`}>
      <span>{nama}</span>
      {children}
      {salah && <em className="pesan-salah" style={{ fontStyle: 'normal' }} role="alert">{salah}</em>}
    </label>
  );
}

// Nilai disimpan sebagai teks apa adanya dan dibaca dengan bacaAngka(). uang menambahkan titik ribuan sambil mengetik.
export const titikRibuan = (teks) => {
  const digit = teks.replace(/\D/g, '').slice(0, 9);
  return digit && Number(digit).toLocaleString('id-ID');
};
export function IsianTeks({ nama, nilai, ubah, salah, awal, akhir, uang, ...lain }) {
  return (
    <Isian nama={nama} salah={salah}>
      <div className="kolom">
        {awal && <i>{awal}</i>}
        <input value={nilai} onChange={(e) => ubah(uang ? titikRibuan(e.target.value) : e.target.value)}
          aria-invalid={!!salah} inputMode={uang ? 'numeric' : undefined} autoComplete="off" {...lain} />
        {akhir && <i>{akhir}</i>}
      </div>
    </Isian>
  );
}
export function IsianPilih({ nama, nilai, ubah, salah, pilihan }) {
  return (
    <Isian nama={nama} salah={salah}>
      <div className="kolom">
        <select value={nilai} onChange={(e) => ubah(e.target.value)} aria-invalid={!!salah}>
          <option value="" disabled>Pilih</option>
          {pilihan.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
    </Isian>
  );
}
// Kolom tanggal bawaan HP dibuat tembus pandang di atas tulisan tanggal Indonesia.
export function IsianTanggal({ nama, nilai, ubah, salah, pendek }) {
  return (
    <Isian nama={nama} salah={salah}>
      <div className="kolom tanggal">
        <b className={nilai ? '' : 'kosong'}>{nilai ? (pendek ? tanggalPendek : tanggalTahun)(nilai) : 'Pilih'}</b>
        <Ikon nama="kalender" ukuran={22} />
        <input type="date" value={nilai} onChange={(e) => ubah(e.target.value)} aria-invalid={!!salah}
          onClick={(e) => { try { e.target.showPicker(); } catch { /* browser lama membuka pemilihnya sendiri */ } }} />
      </div>
    </Isian>
  );
}

// Tombol kurang dan tambah, angkanya juga bisa diketik. nilai berupa teks, angka = hasil bacanya atau null.
export function Pengatur({ nama, nilai, angka, ubah, langkah, min = 0, maks }) {
  const geser = (n) => ubah(String(bulatKg(Math.min(maks, Math.max(min, (angka ?? 0) + n)))).replace('.', ','));
  return (
    <div className="kartu pengatur">
      <button type="button" onClick={() => geser(-langkah)} disabled={(angka ?? 0) <= min} aria-label={`Kurangi ${langkah} kg`}><Ikon nama="kurang" /></button>
      <label>
        <input aria-label={nama} inputMode="decimal" value={nilai} onChange={(e) => ubah(e.target.value)}
          onFocus={(e) => e.target.select()} />
        <i>kg</i>
      </label>
      <button type="button" onClick={() => geser(langkah)} disabled={(angka ?? 0) >= maks} aria-label={`Tambah ${langkah} kg`}><Ikon nama="tambah" /></button>
    </div>
  );
}

// Lembar dari bawah layar. <dialog> sudah mengurus fokus dan tombol Esc.
export function Lembar({ judul, tutup, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => { if (!ref.current.open) ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className="lembar" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); tutup(); }}
      onClick={(e) => { if (e.target === ref.current) tutup(); }}>
      <h1 id={id}>{judul}</h1>
      {children}
    </dialog>
  );
}
export function Yakin({ judul, children, ya, tutup, sibuk, lakukan }) {
  return (
    <Lembar judul={judul} tutup={tutup}>
      {children}
      <div style={{ display: 'grid', gap: 12 }}>
        <button className="tombol" onClick={tutup} disabled={sibuk}>Tidak jadi</button>
        <button className="tombol bahaya" onClick={lakukan} disabled={sibuk}>{ya}</button>
      </div>
    </Lembar>
  );
}
