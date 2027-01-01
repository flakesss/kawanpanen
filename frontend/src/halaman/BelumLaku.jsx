import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { ambilPanen, cariPembeli, catatMati, tandaiTertahan } from '../api.js';
import { angka, bacaAngka, hariIni, kg, tambahHari, tanggal, untungRugi } from '../format.js';
import { kolam } from '../gambar.js';
import { rencanaBasi } from '../hitung.js';
import { useAksi, useMuat } from '../kait.js';
import { Baris, Ikon, IsianTeks, Kepala, Memuat, Pengatur } from '../komponen.jsx';
import { Menu } from './Petani.jsx';

// Layar 20
export function Tahan() {
  const { id } = useParams();
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id);
  if (!p) return <Memuat galat={galat} muat={muat} judul="Ikan belum laku" />;
  if (p.status === 'terjual' || p.sisa_kg <= 0) return <Navigate to="/petani/penjualan" replace />;
  return <FormTahan p={p} />;
}

function FormTahan({ p }) {
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  const t = p.tertahan;
  const ingat = p.preferensi;
  const teks = (n) => (n == null ? '' : angka(n));
  const [d, ubahD] = useState({
    cara: t?.cara_tahan ?? ingat.cara_tahan ?? '',
    biaya: teks(t?.biaya_per_hari ?? ingat.biaya_per_hari),
    susut: teks(t?.susut_persen_per_hari ?? ingat.susut_persen_per_hari ?? 1),
    harga: teks(t?.harga_perkiraan),
    terendah: teks(ingat.harga_terendah),
  });
  const [salah, ubahSalah] = useState({});
  const ubah = (kolom) => (nilai) => { ubahD((l) => ({ ...l, [kolom]: nilai })); ubahSalah((l) => ({ ...l, [kolom]: null })); };

  const simpan = () => {
    const biaya = bacaAngka(d.biaya), susut = bacaAngka(d.susut), harga = bacaAngka(d.harga), terendah = bacaAngka(d.terendah);
    const temuan = {
      cara: !d.cara.trim() && 'Isi tempat menahan ikan',
      biaya: biaya === null && 'Isi biaya, boleh 0',
      susut: (susut === null || susut > 100) && 'Isi 0 sampai 100',
      harga: !harga ? 'Isi perkiraan harga' : harga > 10_000_000 && 'Harga terlalu besar',
      terendah: !terendah ? 'Isi harga terendah' : terendah > 10_000_000 && 'Harga terlalu besar',
    };
    ubahSalah(temuan);
    if (Object.values(temuan).some(Boolean)) return;
    jalankan(async () => {
      await tandaiTertahan(p.id, {
        tanggal_mulai: t?.tanggal_mulai ?? p.tanggal_kirim, // hari siap panen, atau hari ini jika sudah lewat
        cara_tahan: d.cara.trim(), biaya_per_hari: biaya, susut_persen_per_hari: susut, harga_perkiraan: harga, harga_terendah: terendah,
        ...(t && { batas_hari: t.batas_hari }),
      });
      pindah(`/petani/panen/${p.id}/pantau`, { replace: true });
    });
  };

  return (
    <main className="layar">
      <Kepala judul="Ikan belum laku" />
      <div className="pembuka">
        <div><h1>Ikan ditahan di mana?</h1>{ingat.cara_tahan && <p className="redup">Diisi dari catatan terakhir</p>}</div>
        <img src={kolam} alt="" />
      </div>
      <IsianTeks nama="Tempat menahan" nilai={d.cara} ubah={ubah('cara')} salah={salah.cara} maxLength="200" />
      <div className="berdua">
        <IsianTeks nama="Biaya per hari" awal="Rp" uang nilai={d.biaya} ubah={ubah('biaya')} salah={salah.biaya} />
        <IsianTeks nama="Susut per hari" akhir="%" inputMode="decimal" nilai={d.susut} ubah={ubah('susut')} salah={salah.susut} />
      </div>
      <div className="berdua">
        <IsianTeks nama="Kira-kira laku" akhir="/kg" uang nilai={d.harga} ubah={ubah('harga')} salah={salah.harga} />
        <IsianTeks nama="Paling rendah" akhir="/kg" uang nilai={d.terendah} ubah={ubah('terendah')} salah={salah.terendah} />
      </div>
      <p className="catatan">Kami tidak akan menawarkan ikan di bawah harga paling rendah.</p>
      <div className="kaki"><button className="tombol" disabled={sibuk} onClick={simpan}>{sibuk ? 'Menyimpan' : t ? 'Simpan' : 'Mulai pantau'}</button></div>
    </main>
  );
}

// Layar 21
export function Pantau() {
  const { id } = useParams();
  const pindah = useNavigate();
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id, (d) => (d?.agen_berjalan ? 3000 : 15_000));
  if (!p) return <Memuat galat={galat} muat={muat} judul="Ikan belum laku" />;
  const t = p.tertahan;
  if (!t) return <Navigate to={`/petani/panen/${id}/tahan`} replace />;
  if (p.status === 'terjual') return <Navigate to={`/petani/panen/${id}/terjual`} replace />;

  const adaUsulan = p.agen_berjalan || (p.rencana?.status === 'menunggu' && !rencanaBasi(p));
  const habis = p.stok_bisa_dijual_kg <= 0;
  const tombol = habis ? 'Lihat penjualan' : adaUsulan ? 'Lihat usulan jual' : 'Cari pembeli';
  const lanjut = () => {
    if (habis) return pindah('/petani/penjualan');
    if (!adaUsulan) cariPembeli(p.id);
    return pindah(`/petani/panen/${id}/rencana`);
  };
  return (
    <main className="layar">
      <Kepala judul="Ikan belum laku" ke="/petani" />
      <div className="pembuka">
        <div>
          <p className="redup">{t.sisa_hari > 0 ? 'Jual dalam' : 'Jual sekarang'}</p>
          <p className="angka-besar" style={{ fontSize: 42, whiteSpace: 'nowrap' }}>{t.sisa_hari > 0 ? `${t.sisa_hari} hari` : 'Hari ini'}</p>
          <p className="redup">Sisa {kg(p.stok_bisa_dijual_kg)}</p>
        </div>
        <img src={kolam} alt="" style={{ width: 176, minWidth: 0, flexShrink: 1 }} />
      </div>
      <div className="kartu dipilih" style={{ padding: '16px 20px' }}>
        <span className="lencana">Saran kami</span>
        <dl><div className="baris utama" style={{ paddingBottom: 0 }}><dt style={{ color: 'inherit', fontWeight: 700, fontSize: 17 }}>Jual hari ini</dt><dd>{untungRugi(t.nilai_hari_ini)}</dd></div></dl>
      </div>
      {t.sisa_hari > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Kalau ditahan {t.sisa_hari} hari lagi</h2>
          <dl className="kartu daftar">
            <Baris nama="Laku" rugi={t.hasil_laku < 0}>{untungRugi(t.hasil_laku)}</Baris>
            <Baris nama="Tidak laku" rugi={t.hasil_tidak_laku < 0}>{untungRugi(t.hasil_tidak_laku)}</Baris>
          </dl>
        </section>
      )}
      <div className="kartu daftar">
        <Menu ke={`/petani/panen/${id}/mati`}>Catat ikan mati hari ini</Menu>
        <Menu ke={`/petani/panen/${id}/tahan`}>Ubah biaya atau harga</Menu>
      </div>
      <div className="kaki"><button className="tombol" onClick={lanjut}>{tombol}</button></div>
    </main>
  );
}

// Layar 22
export function CatatMati() {
  const { id } = useParams();
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id);
  if (!p) return <Memuat galat={galat} muat={muat} judul="Catat ikan mati" />;
  if (p.status !== 'tertahan') return <Navigate to="/petani" replace />;
  return <FormMati p={p} />;
}

function FormMati({ p }) {
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  const t = p.tertahan;
  const batas = [hariIni(), tambahHari(t.tanggal_mulai, t.batas_hari)].sort().at(-1);
  const isiLama = (h) => t.catatan.find((c) => c.tanggal === h);
  // Jika hari berjalan sudah dicatat, tawarkan hari berikutnya supaya waktu demo bisa dipercepat.
  const [hari, ubahHari] = useState(() => (isiLama(t.tanggal) && t.tanggal < batas ? tambahHari(t.tanggal, 1) : t.tanggal));
  const [mati, ubahMati] = useState(() => String(isiLama(hari)?.mati_kg ?? 0).replace('.', ','));
  const jumlah = bacaAngka(mati);
  const geser = (n) => { const h = tambahHari(hari, n); ubahHari(h); ubahMati(String(isiLama(h)?.mati_kg ?? 0).replace('.', ',')); };
  const sebelumnya = t.catatan.filter((c) => c.tanggal < hari).slice(-3).reverse();
  const salah = jumlah === null ? 'Isi dengan angka' : jumlah > t.berat_awal_kg ? `Paling banyak ${kg(t.berat_awal_kg)}` : null;

  const simpan = (mati_kg) => jalankan(async () => {
    const { tahap_berubah } = await catatMati(p.id, { tanggal: hari, mati_kg });
    pindah(`/petani/panen/${p.id}/${tahap_berubah ? 'rencana' : 'pantau'}`, { replace: true });
  });

  return (
    <main className="layar">
      <Kepala judul="Catat ikan mati" ke={`/petani/panen/${p.id}/pantau`} />
      <div>
        <h1>Berapa ikan yang<br />mati hari ini?</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: -12 }}>
          <button className="tautan" style={{ padding: 10 }} aria-label="Hari sebelumnya" disabled={hari <= t.tanggal_mulai} onClick={() => geser(-1)}><Ikon nama="kembali" ukuran={20} /></button>
          <p className="redup" aria-live="polite">{tanggal(hari)}, kira-kira saja</p>
          <button className="tautan" style={{ padding: 10 }} aria-label="Hari berikutnya" disabled={hari >= batas} onClick={() => geser(1)}><Ikon nama="lanjut" ukuran={20} /></button>
        </div>
      </div>
      <div>
        <Pengatur nama="Berat ikan mati" nilai={mati} angka={jumlah} ubah={ubahMati} langkah={1} maks={t.berat_awal_kg} />
        {salah && <p className="pesan-salah" role="alert">{salah}</p>}
        {!salah && isiLama(hari) && <p className="catatan" style={{ marginTop: 8 }}>Hari ini sudah dicatat {kg(isiLama(hari).mati_kg)}. Menyimpan akan menggantinya.</p>}
      </div>
      {sebelumnya.length > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Catatan sebelumnya</h2>
          <dl className="kartu daftar">{sebelumnya.map((c) => <Baris key={c.tanggal} nama={tanggal(c.tanggal)}>{kg(c.mati_kg)}</Baris>)}</dl>
        </section>
      )}
      {hari > hariIni() && <p className="catatan">Data contoh. Waktu dipercepat untuk demo.</p>}
      <div className="kaki">
        <button className="tombol" disabled={sibuk || !!salah} onClick={() => simpan(jumlah)}>Simpan</button>
        <button className="tombol lembut" disabled={sibuk} onClick={() => simpan(0)}>Tidak ada yang mati</button>
      </div>
    </main>
  );
}
