import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ambilPanen, pilihSendiri, putuskan } from '../api.js';
import { angka, bacaAngka, kg, rupiah, untungRugi } from '../format.js';
import { gambarPembeli, toko } from '../gambar.js';
import { bagiStok, bulatKg, hargaTerendah, jumlahKg, nilaiRencana, untung } from '../hitung.js';
import { useAksi, useMuat } from '../kait.js';
import { Baris, Ikon, IsianTeks, Kepala, Lembar, Memuat, Pengatur } from '../komponen.jsx';

// Layar 14
export function PilihPembeli() {
  const { id } = useParams();
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  const [dipilih, ubahDipilih] = useState([]); // kebutuhan_id menurut urutan petani memilih
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id);
  if (!p) return <Memuat galat={galat} muat={muat} judul="Pilih pembeli" />;

  const calon = p.calon_pembeli;
  const bagian = bagiStok(p.stok_bisa_dijual_kg, dipilih.map((k) => calon.find((c) => c.kebutuhan_id === k)).filter(Boolean)).filter((b) => b.jumlah_kg > 0);
  const total = jumlahKg(bagian);
  const { nama, nilai } = nilaiRencana(p, bagian);
  const penuh = total >= p.stok_bisa_dijual_kg;
  const tekan = (k) => ubahDipilih((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  const kirim = () => jalankan(async () => {
    await pilihSendiri(id, bagian);
    pindah(`/petani/panen/${id}/terkirim`, { replace: true });
  }, () => { ubahDipilih([]); muat(); });

  if (!calon.length) {
    return (
      <main className="layar">
        <Kepala judul="Pilih pembeli" ke="/petani" />
        <div className="tengah isi-tengah">
          <img src={toko} alt="" width="210" />
          <h1>{p.stok_bisa_dijual_kg > 0 ? 'Belum ada pembeli yang cocok' : 'Semua ikan sudah ditawarkan'}</h1>
          <p className="redup">{p.stok_bisa_dijual_kg > 0 ? 'Coba lihat lagi nanti, pembeli baru akan muncul di sini.' : 'Tunggu jawaban pembeli di halaman Penjualan.'}</p>
        </div>
        <div className="kaki"><Link className="tombol" to="/petani">Ke beranda</Link></div>
      </main>
    );
  }

  return (
    <main className="layar">
      <Kepala judul="Pilih pembeli" ke="/petani" />
      <div><h1>Mau jual ke siapa?</h1><p className="redup">Boleh pilih lebih dari satu</p></div>
      <div style={{ display: 'grid', gap: 12 }}>
        {calon.map((c) => {
          const bagianku = bagian.find((b) => b.kebutuhan_id === c.kebutuhan_id);
          const jumlah = bagianku?.jumlah_kg ?? c.jumlah_kg;
          const hasil = untung(p, jumlah, c.harga_per_kg);
          return (
            <button key={c.kebutuhan_id} role="checkbox" aria-checked={!!bagianku} disabled={sibuk || (penuh && !bagianku)}
              className={`kartu butir${bagianku ? ' dipilih' : ''}`} style={{ padding: '12px 16px', opacity: penuh && !bagianku ? 0.55 : 1 }}
              onClick={() => tekan(c.kebutuhan_id)}>
              <span className={`centang${bagianku ? ' aktif' : ''}`}><Ikon nama="cek" ukuran={20} /></span>
              <div><strong>{c.nama}</strong><small>{kg(jumlah)}, {rupiah(c.harga_per_kg)}</small></div>
              <div className="kanan"><small>{hasil < 0 ? 'Rugi' : 'Untung'}</small><strong className={hasil < 0 ? 'rugi' : ''}>{rupiah(Math.abs(hasil))}</strong></div>
            </button>
          );
        })}
      </div>
      <div className="kaki">
        <dl className="kotak daftar" style={{ padding: '2px 18px' }}>
          <Baris nama="Dipilih">{angka(total)} dari {kg(p.stok_bisa_dijual_kg)}</Baris>
          <Baris nama={p.tertahan ? nama : 'Untung'} utama rugi={nilai < 0}>{untungRugi(nilai)}</Baris>
        </dl>
        <button className="tombol" disabled={sibuk || !bagian.length} onClick={kirim}>{sibuk ? 'Mengirim' : 'Kirim tawaran'}</button>
      </div>
    </main>
  );
}

// Layar 9
export function UbahRencana() {
  const { id } = useParams();
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id);
  if (!p) return <Memuat galat={galat} muat={muat} judul="Ubah rencana" />;
  if (p.rencana?.status !== 'menunggu' || !p.rencana.penawaran.length) return <Navigate to={`/petani/panen/${id}/rencana`} replace />;
  return <FormUbah key={p.rencana.id} p={p} muat={muat} />;
}

const keBaris = (w) => ({ kebutuhan_id: w.kebutuhan_id, nama: w.nama, jenis: w.jenis_pembeli, jumlah: String(w.jumlah_kg).replace('.', ','), harga: angka(w.harga_per_kg) });

function FormUbah({ p, muat }) {
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  const [daftar, ubahDaftar] = useState(() => p.rencana.penawaran.map(keBaris));
  const [ganti, ubahGanti] = useState(null);
  const terendah = hargaTerendah(p);
  const ubah = (i, isi) => ubahDaftar((l) => l.map((b, j) => (j === i ? { ...b, ...isi } : b)));

  const baris = daftar.map((b, i) => {
    const calon = p.calon_pembeli.find((c) => c.kebutuhan_id === b.kebutuhan_id);
    const jumlah_kg = bacaAngka(b.jumlah);
    const harga_per_kg = bacaAngka(b.harga);
    const lain = daftar.reduce((t, x, j) => (j === i ? t : t + (bacaAngka(x.jumlah) ?? 0)), 0);
    const maks = Math.max(0, bulatKg(Math.min(calon?.butuh_kg ?? 0, p.stok_bisa_dijual_kg - lain)));
    return {
      ...b, calon, jumlah_kg, harga_per_kg, maks,
      salahJumlah: !calon ? 'Pembeli ini sudah tidak bisa ditawari, ganti atau hapus'
        : !jumlah_kg ? 'Isi jumlah lebih dari 0 kg' : jumlah_kg > maks ? `Paling banyak ${kg(maks)}` : null,
      salahHarga: !calon ? null : !harga_per_kg ? 'Isi harga per kg'
        : harga_per_kg < terendah ? `Paling rendah ${rupiah(terendah)}` : harga_per_kg > calon.harga_per_kg ? `Paling tinggi ${rupiah(calon.harga_per_kg)}` : null,
    };
  });
  const benar = baris.every((b) => !b.salahJumlah && !b.salahHarga);
  const { nama, nilai } = nilaiRencana(p, baris.map((b) => ({ jumlah_kg: b.jumlah_kg ?? 0, harga_per_kg: b.harga_per_kg ?? 0 })));
  const sisaCalon = p.calon_pembeli.filter((c) => !daftar.some((b) => b.kebutuhan_id === c.kebutuhan_id));

  const kirim = () => jalankan(async () => {
    await putuskan(p.rencana.id, 'ubah', baris.map(({ kebutuhan_id, jumlah_kg, harga_per_kg }) => ({ kebutuhan_id, jumlah_kg, harga_per_kg })));
    pindah(`/petani/panen/${p.id}/terkirim`, { replace: true });
  }, () => muat());

  return (
    <main className="layar">
      <Kepala judul="Ubah rencana" ke={`/petani/panen/${p.id}/rencana`} />
      {baris.map((b, i) => (
        <section key={b.kebutuhan_id} style={{ display: 'grid', gap: 16 }}>
          <div className="isian">
            <span>{baris.length > 1 ? `Pembeli ${i + 1}` : 'Pembeli'}</span>
            <div className="kartu butir" style={{ padding: '12px 18px' }}>
              <img className="gambar" src={gambarPembeli[b.jenis]} alt="" />
              <div><strong>{b.nama}</strong></div>
              {sisaCalon.length > 0 && <button className="tautan biru" style={{ alignSelf: 'center' }} onClick={() => ubahGanti(i)}>Ganti</button>}
              {baris.length > 1 && <button className="tautan rugi" style={{ alignSelf: 'center' }} onClick={() => ubahDaftar((l) => l.filter((_, j) => j !== i))}>Hapus</button>}
            </div>
          </div>
          <div className="isian">
            <span>Jumlah</span>
            <Pengatur nama={`Jumlah untuk ${b.nama}`} nilai={b.jumlah} angka={b.jumlah_kg} ubah={(jumlah) => ubah(i, { jumlah })} langkah={10} min={1} maks={b.maks} />
            {b.salahJumlah ? <p className="pesan-salah" role="alert">{b.salahJumlah}</p>
              : <p className="catatan" style={{ marginTop: 6 }}>Pembeli ini butuh paling banyak {kg(b.calon.butuh_kg)}</p>}
          </div>
          <div>
            <IsianTeks nama="Harga per kg" awal="Rp" uang nilai={b.harga} ubah={(harga) => ubah(i, { harga })} salah={b.salahHarga} />
            {!b.salahHarga && b.calon && (
              <p className="catatan" style={{ marginTop: 6 }}>{terendah ? `Antara ${rupiah(terendah)} dan ${rupiah(b.calon.harga_per_kg)}` : `Paling tinggi ${rupiah(b.calon.harga_per_kg)}`}</p>
            )}
          </div>
        </section>
      ))}
      <dl className="kotak"><Baris nama={nilai < 0 || p.tertahan ? nama : 'Untung jadi'} utama rugi={nilai < 0}>{untungRugi(nilai)}</Baris></dl>
      <div className="kaki"><button className="tombol" disabled={sibuk || !benar} onClick={kirim}>{sibuk ? 'Mengirim' : 'Simpan dan kirim tawaran'}</button></div>

      {ganti !== null && (
        <Lembar judul="Ganti pembeli" tutup={() => ubahGanti(null)}>
          <div className="daftar">
            {sisaCalon.map((c) => (
              <button key={c.kebutuhan_id} className="butir" onClick={() => {
                const lain = daftar.reduce((t, x, j) => (j === ganti ? t : t + (bacaAngka(x.jumlah) ?? 0)), 0);
                ubah(ganti, keBaris({ ...c, jumlah_kg: Math.max(0, bulatKg(Math.min(c.butuh_kg, p.stok_bisa_dijual_kg - lain))) }));
                ubahGanti(null);
              }}>
                <img className="gambar" src={gambarPembeli[c.jenis_pembeli]} alt="" />
                <div><strong>{c.nama}</strong><small>Butuh {kg(c.butuh_kg)}, {rupiah(c.harga_per_kg)}</small></div>
                <Ikon nama="lanjut" ukuran={20} />
              </button>
            ))}
          </div>
        </Lembar>
      )}
    </main>
  );
}
