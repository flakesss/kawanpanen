import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ambilPanen, bacaSesi, cariPembeli, daftarPanen, keluar, sedangMencari } from '../api.js';
import { kg, rupiahKg, salam, selisihHari, tanggal, tanggalPendek, untungRugi } from '../format.js';
import { gambarPembeli, keranjang, kolam, nilaMerah, toko, truk } from '../gambar.js';
import { jumlahKg, nilaiRencana, rencanaBasi } from '../hitung.js';
import { useMuat } from '../kait.js';
import { Baris, Ikon, Memuat, Nav } from '../komponen.jsx';

const KUNCI = 'kawanpanen_panen';
export const simpanPilihan = (id) => sessionStorage.setItem(KUNCI, id);

// Panen yang sedang dibuka di Beranda dan Penjualan: pilihan petani, atau yang terbaru dan belum terjual.
// Yang tampil pertama langsung disimpan, supaya tidak berganti sendiri saat ada panen baru atau panennya terjual.
function usePanenDipilih() {
  const [kunci, ubahKunci] = useState(0);
  const { data, galat, muat } = useMuat(async (diam) => {
    const daftar = await daftarPanen(diam);
    const pilihan = Number(sessionStorage.getItem(KUNCI));
    let dipilih = daftar.find((p) => p.id === pilihan);
    if (!dipilih && daftar.length) {
      dipilih = daftar.find((p) => p.status !== 'terjual') ?? daftar[0];
      simpanPilihan(dipilih.id);
    }
    return { daftar, panen: dipilih ? await ambilPanen(dipilih.id, diam) : null };
  }, kunci, (d) => (d?.panen?.agen_berjalan ? 3000 : 10_000));
  return { data, galat, muat, pilih: (id) => { simpanPilihan(id); ubahKunci(id); } };
}

function PilihanPanen({ daftar, panen, pilih }) {
  if (daftar.length < 2) return null;
  return (
    <div className="pilihan" role="group" aria-label="Pilih panen">
      {daftar.map((p) => (
        <button key={p.id} aria-pressed={p.id === panen.id} onClick={() => pilih(p.id)}>
          {kg(p.berat_kg)}, {tanggalPendek(p.tanggal_siap)}
        </button>
      ))}
    </div>
  );
}

function siapPanen(p) {
  const hari = selisihHari(p.hari_ini, p.tanggal_siap);
  return hari > 0 ? `${hari} hari lagi` : hari === 0 ? 'Hari ini' : 'Sudah siap';
}

export const namaPembeli = (daftar) => (daftar.length === 1 ? daftar[0].nama : `${daftar.length} pembeli`);

// Satu kartu di beranda untuk hal terpenting yang menunggu petani.
function kartuUtama(p) {
  const ke = (halaman) => `/petani/panen/${p.id}/${halaman}`;
  const ditunggu = p.penawaran.filter((w) => w.status === 'terkirim');
  const r = rencanaBasi(p) ? null : p.rencana;
  if (p.status === 'terjual') return { gambar: keranjang, judul: 'Semua ikan terjual', isi: 'Lihat hasil penjualan Anda', tombol: 'Lihat hasil', ke: ke('terjual') };
  if (p.agen_berjalan || sedangMencari(p.id)) return { gambar: kolam, judul: 'Sedang mencari pembeli', isi: 'Paling lama 30 detik', tombol: 'Lihat', ke: ke('rencana') };
  if (r?.status === 'menunggu' && r.penawaran.length) {
    const judul = ['pesanan_batal', 'penawaran_ditolak'].includes(r.pemicu) ? 'Rencana pengganti siap' : p.tertahan ? 'Ada usulan jual baru' : 'Rencana jual siap';
    return { gambar: truk, judul, isi: `${namaPembeli(r.penawaran)}, ${kg(jumlahKg(r.penawaran))}`, tombol: 'Lihat rencana', ke: ke('rencana') };
  }
  if (r?.status === 'menunggu') return { gambar: toko, judul: 'Belum ada pembeli yang cocok', isi: 'Ada yang bisa Anda ubah', tombol: 'Lihat saran', ke: ke('rencana') };
  if (p.stok_bisa_dijual_kg > 0) {
    return { gambar: toko, judul: `${kg(p.stok_bisa_dijual_kg)} belum dijual`, isi: ditunggu.length ? `${ditunggu.length} tawaran menunggu jawaban` : 'Kami carikan pembelinya', tombol: 'Cari pembeli', ke: ke('rencana'), cari: true };
  }
  if (ditunggu.length) return { gambar: truk, judul: 'Menunggu jawaban', isi: `${namaPembeli(ditunggu)}, ${kg(jumlahKg(ditunggu))}`, tombol: 'Lihat penjualan', ke: '/petani/penjualan' };
  return null;
}

// Layar 2 dan 11
export function Beranda() {
  const pindah = useNavigate();
  const { data, galat, muat, pilih } = usePanenDipilih();
  if (!data) return <Memuat galat={galat} muat={muat} />;
  const { daftar, panen: p } = data;
  const sapaan = (
    <header className="sapaan">
      <div><p className="redup">{p ? salam() : 'Selamat datang'}</p><h1>{bacaSesi()?.pengguna.nama}</h1></div>
      <button onClick={keluar}>Keluar</button>
    </header>
  );

  if (!p) {
    return (
      <main className="layar">
        {sapaan}
        <div className="tengah isi-tengah">
          <img src={kolam} alt="" width="242" />
          <h1>Belum ada panen</h1>
          <p className="redup">Catat ikan yang mau dijual.<br />Kami carikan pembelinya.</p>
          <Link className="tombol" to="/petani/catat" style={{ marginTop: 14 }}>Catat panen</Link>
        </div>
        <Nav peran="petani" />
      </main>
    );
  }

  const kartu = kartuUtama(p);
  return (
    <main className="layar">
      {sapaan}
      <PilihanPanen daftar={daftar} panen={p} pilih={pilih} />
      <section className="pahlawan">
        <img src={nilaMerah} alt="" />
        <p>Panen nila</p>
        <p className="berat">{kg(p.berat_kg)}</p>
        <div className="berdua">
          {p.tertahan && p.status !== 'terjual'
            ? <div><small>{p.tertahan.sisa_hari > 0 ? 'Jual dalam' : 'Jual sekarang'}</small><strong>{p.tertahan.sisa_hari > 0 ? `${p.tertahan.sisa_hari} hari` : 'Hari ini'}</strong></div>
            : <div><small>Siap panen</small><strong>{siapPanen(p)}</strong></div>}
          <div><small>Harga aman</small><strong>{rupiahKg(p.hitungan.minimum)}</strong></div>
        </div>
      </section>

      {kartu && (
        <section className="kartu">
          <div className="butir" style={{ padding: 0, marginBottom: 14 }}>
            <img className="gambar" src={kartu.gambar} alt="" style={{ width: 84, height: 54 }} />
            <div><strong>{kartu.judul}</strong><small>{kartu.isi}</small></div>
          </div>
          <button className="tombol" onClick={() => { if (kartu.cari) cariPembeli(p.id); pindah(kartu.ke); }}>{kartu.tombol}</button>
        </section>
      )}

      {p.status !== 'terjual' && (p.sisa_kg > 0 || p.tertahan) && (
        <div className="kartu daftar">
          {p.stok_bisa_dijual_kg > 0 && <Menu ke={`/petani/panen/${p.id}/pilih`}>Lihat pembeli lain</Menu>}
          {p.tertahan
            ? <Menu ke={`/petani/panen/${p.id}/pantau`}>Pantau ikan belum laku</Menu>
            : p.sisa_kg > 0 && <Menu ke={`/petani/panen/${p.id}/tahan`}>Ikan siap tapi belum laku</Menu>}
        </div>
      )}
      <Nav peran="petani" />
    </main>
  );
}

export const Menu = ({ ke, children, ...lain }) => {
  const isi = <><div><strong>{children}</strong></div><Ikon nama="lanjut" ukuran={20} /></>;
  return ke ? <Link className="butir" to={ke} {...lain}>{isi}</Link> : <button className="butir" {...lain}>{isi}</button>;
};

const STATUS = {
  terkirim: () => ['Menunggu jawaban', 'kuning'],
  diterima: (w) => [`Diterima, kirim ${tanggal(w.jadwal_kirim)}`, ''],
  ditolak: () => ['Ditolak', 'abu'],
  dibatalkan: () => ['Dibatalkan', 'abu'],
};

// Layar 15
export function Penjualan() {
  const { data, galat, muat, pilih } = usePanenDipilih();
  if (!data) return <Memuat galat={galat} muat={muat} />;
  const { daftar, panen: p } = data;
  const penawaran = p ? [...p.penawaran].reverse() : [];
  return (
    <main className="layar">
      <h1 style={{ paddingTop: 8 }}>Penjualan</h1>
      {p && <PilihanPanen daftar={daftar} panen={p} pilih={pilih} />}
      {penawaran.length > 0 ? (
        <div className="kartu daftar">
          {penawaran.map((w) => {
            const [teks, warna] = STATUS[w.status](w);
            return (
              <div key={w.id} className="butir">
                <img className="gambar" src={gambarPembeli[w.jenis_pembeli]} alt="" />
                <div>
                  <strong>{w.nama}</strong>
                  <small>{kg(w.jumlah_kg)}, {rupiahKg(w.harga_per_kg)}</small>
                  <span className={`lencana ${warna}`} style={{ marginTop: 6 }}>{teks}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="tengah isi-tengah">
          <img src={truk} alt="" width="220" />
          <h1>Belum ada tawaran terkirim</h1>
          <p className="redup">Tawaran muncul di sini setelah Anda setujui.</p>
        </div>
      )}
      {p && p.status !== 'terjual' && <dl className="kotak"><Baris nama="Belum dijual">{kg(p.stok_bisa_dijual_kg)}</Baris></dl>}
      {p?.status === 'terjual' && <Link className="tombol lembut" to={`/petani/panen/${p.id}/terjual`}>Lihat hasil akhir</Link>}
      <Nav peran="petani" />
    </main>
  );
}

// Layar 25
export function Terjual() {
  const { id } = useParams();
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id);
  if (!p) return <Memuat galat={galat} muat={muat} />;
  const laku = p.penawaran.filter((w) => w.status === 'diterima');
  const { nama, nilai } = nilaiRencana(p, laku);
  const habis = p.status === 'terjual';
  return (
    <main className="layar">
      <div className="tengah isi-tengah" style={{ marginBottom: 0 }}>
        <img src={keranjang} alt="" width="246" />
        <h1>{habis ? 'Semua ikan terjual' : 'Belum semua ikan terjual'}</h1>
        {laku.length > 0 && <p className="redup">{namaPembeli(laku)} menerima tawaran Anda</p>}
      </div>
      <dl className="kartu daftar">
        <Baris nama="Jumlah">{kg(jumlahKg(laku))}</Baris>
        {laku.length === 1
          ? <Baris nama="Harga">{rupiahKg(laku[0].harga_per_kg)}</Baris>
          : laku.map((w) => <Baris key={w.id} nama={w.nama}>{kg(w.jumlah_kg)}, {rupiahKg(w.harga_per_kg)}</Baris>)}
        <Baris nama={nama} utama rugi={nilai < 0}>{untungRugi(nilai)}</Baris>
      </dl>
      <div className="kaki">
        <Link className="tombol" to="/petani/catat">Catat panen berikutnya</Link>
        <Link className="tombol lembut" to="/petani">Ke beranda</Link>
      </div>
    </main>
  );
}
