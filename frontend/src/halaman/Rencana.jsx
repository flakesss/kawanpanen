import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ambilPanen, cariPembeli, putuskan, riwayatAgen, sedangMencari } from '../api.js';
import { angka, bacaAngka, kg, rupiah, rupiahKg, selisihHari, tanggal, untungRugi } from '../format.js';
import { gambarPembeli, kolam, toko, truk } from '../gambar.js';
import { hargaTerendah, jumlahKg, nilaiRencana, rencanaBasi } from '../hitung.js';
import { useAksi, useMuat } from '../kait.js';
import { Baris, Ikon, IsianTeks, Kepala, Lembar, Memuat, Peringatan, Yakin } from '../komponen.jsx';
import { Menu, namaPembeli } from './Petani.jsx';

const BILANGAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima'];
const bilangan = (n) => BILANGAN[n] ?? n;

// Semua keadaan rencana ada di satu alamat: menunggu agen, siap diputuskan, tidak ada pembeli, atau gagal.
export function Rencana() {
  const { id } = useParams();
  const [kerja, ubahKerja] = useState(() => sedangMencari(id));
  const [gagal, ubahGagal] = useState(null);
  const { data: p, galat, muat, setData } = useMuat((diam) => ambilPanen(id, diam), id, (d) => (d?.agen_berjalan ? 3000 : 0));

  useEffect(() => {
    if (!kerja) return undefined;
    let terpasang = true;
    kerja.janji.then(
      (hasil) => { if (terpasang) { setData(hasil); ubahKerja(null); } },
      async (err) => { await muat(); if (terpasang) { ubahGagal(err.message); ubahKerja(null); } },
    );
    return () => { terpasang = false; };
  }, [kerja, muat, setData]);

  const cari = (isi) => { ubahGagal(null); ubahKerja(cariPembeli(id, isi)); };

  if (kerja || p?.agen_berjalan) return <Menunggu id={id} kerja={kerja} />;
  if (!p) return <Memuat galat={galat} muat={muat} judul="Rencana jual" />;
  const r = p.rencana;
  const basi = rencanaBasi(p);
  if (gagal || basi || r?.status !== 'menunggu') {
    if (!gagal && p.stok_bisa_dijual_kg <= 0) return <Navigate to="/petani/penjualan" replace />;
    return <Gagal p={p} pesan={gagal} basi={basi} cari={cari} />;
  }
  if (!r.penawaran.length) return <TanpaPembeli p={p} cari={cari} />;
  return <Siap p={p} muat={muat} />;
}

const LANGKAH = [
  ['ambil_preferensi', 'Membaca pesan Anda'],
  ['cari_pembeli', 'Mencari pembeli yang cocok'],
  ['hitung_opsi_tahan', 'Membandingkan pilihan'],
  ['simpan_rencana', 'Menyusun rencana'],
];

// Layar 6. Tanda selesai diambil dari riwayat agen yang sebenarnya, bukan animasi.
function Menunggu({ id, kerja }) {
  const { data: riwayat } = useMuat(() => riwayatAgen(id, true), id, 1500);
  const sesi = riwayat?.at(-1)?.sesi;
  // Selama sesi lama belum diketahui (null), langkah yang terbaca bisa jadi milik pencarian sebelumnya.
  const baru = sesi && (!kerja || (kerja.sesiLama !== null && kerja.sesiLama !== sesi));
  const sudah = baru ? riwayat.filter((l) => l.sesi === sesi).map((l) => l.fungsi) : [];
  // Agen boleh melewati satu langkah, jadi yang dihitung adalah langkah terjauh.
  const sampai = Math.max(0, ...sudah.map((f) => LANGKAH.findIndex(([n]) => n === f) + 1));
  const jalan = Math.min(sampai, LANGKAH.length - 1);
  return (
    <main className="layar">
      <div className="tengah" style={{ paddingTop: 20 }}>
        <img src={kolam} alt="" width="242" />
        <h1 style={{ marginTop: 14 }}>Sedang mencari pembeli</h1>
        <p className="redup">Paling lama 30 detik</p>
      </div>
      <ol className="kartu proses" aria-live="polite">
        {LANGKAH.map(([fungsi, teks], i) => (
          <li key={fungsi} className={i < jalan ? 'selesai' : i === jalan ? 'jalan' : ''}>
            <span className="tanda">{i < jalan && <Ikon nama="cek" ukuran={18} />}</span>{teks}
          </li>
        ))}
      </ol>
      <div className="kaki">
        <p className="catatan tengah">Tawaran baru dikirim setelah Anda setuju.</p>
        <Link className="tombol lembut" to="/petani">Tunggu di beranda</Link>
      </div>
    </main>
  );
}

const PRIORITAS = {
  jumlah_besar: 'Utamakan yang ambil banyak', harga_tertinggi: 'Utamakan harga tertinggi',
  cepat_laku: 'Utamakan yang cepat laku', jarak_dekat: 'Utamakan yang dekat',
};
function pahami({ harga_terendah, batas_tanggal, prioritas }) {
  const teks = prioritas && (PRIORITAS[prioritas] ?? prioritas.replaceAll('_', ' '));
  return [
    harga_terendah && `Paling rendah ${rupiahKg(harga_terendah)}`,
    batas_tanggal && `Laku paling lambat ${tanggal(batas_tanggal)}`,
    teks && teks[0].toUpperCase() + teks.slice(1),
  ].filter(Boolean);
}

const DaftarPembeli = ({ penawaran }) => penawaran.map((w) => (
  <div key={w.id} className="butir">
    <dt>
      <img className="gambar" src={gambarPembeli[w.jenis_pembeli]} alt="" />
      <div><strong>{w.nama}</strong><small>{rupiahKg(w.harga_per_kg)}</small></div>
    </dt>
    <dd className="kanan">{kg(w.jumlah_kg)}</dd>
  </div>
));

// Layar 7, 12, 13, dan 23
function Siap({ p, muat }) {
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  const [tanya, ubahTanya] = useState(false);
  const r = p.rencana;
  const pengganti = ['pesanan_batal', 'penawaran_ditolak'].includes(r.pemicu);
  const { nama, nilai } = nilaiRencana(p, r.penawaran);
  const putus = (keputusan, ke) => jalankan(async () => {
    await putuskan(p, keputusan);
    pindah(`/petani/panen/${p.id}/${ke}`, { replace: true });
  }, () => { ubahTanya(false); muat(); });

  const Isi = pengganti ? IsiPengganti : p.tertahan ? IsiTertahan : IsiRencana;
  return (
    <main className="layar">
      <Kepala judul={pengganti ? 'Rencana pengganti' : p.tertahan ? 'Usulan baru' : 'Rencana jual'} ke="/petani" />
      <Isi p={p} r={r} nama={nama} nilai={nilai} />
      {!(p.tertahan && !pengganti) && r.peringatan.map((t) => <Peringatan key={t}>{t}</Peringatan>)}
      <div>
        {r.skenario.length > 0 && <Link className="tautan" to={`/petani/panen/${p.id}/bandingkan`}>Bandingkan pilihan <Ikon nama="lanjut" ukuran={18} /></Link>}
        {r.skenario.length > 0 && <br />}
        <Link className="tautan" to={`/petani/panen/${p.id}/cara`}>Lihat cara kami memilih <Ikon nama="lanjut" ukuran={18} /></Link>
      </div>
      <div className="kaki">
        <button className="tombol" disabled={sibuk} onClick={() => putus('setujui', 'terkirim')}>{sibuk && !tanya ? 'Mengirim' : 'Setuju, kirim tawaran'}</button>
        <div className="berdua">
          <Link className="tombol lembut" to={`/petani/panen/${p.id}/ubah`}>Ubah</Link>
          <button className="tombol bahaya" disabled={sibuk} onClick={() => ubahTanya(true)}>Tolak</button>
        </div>
      </div>
      {tanya && (
        <Yakin judul="Tolak rencana ini?" ya="Ya, tolak rencana" sibuk={sibuk} tutup={() => ubahTanya(false)} lakukan={() => putus('tolak', 'pilih')}>
          <p className="redup">Tawaran tidak akan dikirim. Setelah ini Anda bisa memilih pembeli sendiri.</p>
          <dl className="kotak"><Baris nama={nilai < 0 || p.tertahan ? nama : 'Untung yang dilepas'}>{untungRugi(nilai)}</Baris></dl>
        </Yakin>
      )}
    </main>
  );
}

function Pahami({ r }) {
  const butir = pahami(r.tafsir_tujuan);
  if (!butir.length) return null;
  return (
    <div className="pahami">
      <h2 style={{ fontSize: 16 }}>Pesan Anda yang kami pahami</h2>
      <ul>{butir.map((t) => <li key={t}><Ikon nama="cek" ukuran={20} />{t}</li>)}</ul>
    </div>
  );
}

function IsiRencana({ p, r, nama, nilai }) {
  const satu = r.penawaran.length === 1 && r.penawaran[0];
  const jarak = satu && p.calon_pembeli.find((c) => c.kebutuhan_id === satu.kebutuhan_id)?.jarak_km;
  const dijual = jumlahKg(r.penawaran);
  const sisa = p.stok_bisa_dijual_kg - dijual;
  return (
    <>
      <div className="tengah">
        <img src={truk} alt="" width="156" />
        <h1>Jual ke {namaPembeli(r.penawaran)}</h1>
        <p className="redup">{jarak ? `${String(jarak).replace('.', ',')} km dari kolam, dikirim` : 'Dikirim'} {tanggal(r.penawaran[0].jadwal_kirim)}</p>
      </div>
      <dl className="kartu daftar">
        {!satu && <DaftarPembeli penawaran={r.penawaran} />}
        <Baris nama="Jumlah">{kg(dijual)}{sisa > 0 && `, sisa ${kg(sisa)}`}</Baris>
        {satu && <Baris nama="Harga">{rupiahKg(satu.harga_per_kg)}</Baris>}
        <Baris nama={nama} utama rugi={nilai < 0}>{untungRugi(nilai)}</Baris>
      </dl>
      <Pahami r={r} />
    </>
  );
}

function IsiPengganti({ p, r, nama, nilai }) {
  const batal = r.pemicu === 'pesanan_batal';
  // API tidak menyebut penawaran mana yang memicu rencana ini. Nama hanya ditulis jika kemungkinannya tinggal satu.
  const kemungkinan = p.penawaran.filter((w) => (batal ? w.status === 'dibatalkan' : w.status === 'ditolak' && w.rencana_id >= r.rencana_awal_id));
  const lama = kemungkinan.length === 1 && kemungkinan[0];
  const n = r.penawaran.length;
  return (
    <>
      <Peringatan>
        <strong>{lama ? lama.nama : 'Ada pembeli yang'} {batal ? 'membatalkan pesanan' : 'menolak tawaran'}.</strong>{' '}
        {lama ? `${kg(lama.jumlah_kg)} ikan` : 'Ikannya'} bisa dijual lagi.
      </Peringatan>
      <h1>Kami sudah menemukan {n === 1 ? 'pembeli lain' : `${bilangan(n)} pembeli lain`}</h1>
      <dl className="kartu daftar">
        <DaftarPembeli penawaran={r.penawaran} />
        <Baris nama={nama} utama rugi={nilai < 0}>{untungRugi(nilai)}</Baris>
      </dl>
      <p className="catatan ringkas">{r.alasan}</p>
    </>
  );
}

function IsiTertahan({ p, r, nama, nilai }) {
  const t = p.tertahan;
  const awal = p.hitungan.penawaran_awal;
  const baru = Math.min(...r.penawaran.map((w) => w.harga_per_kg));
  const satu = r.penawaran.length === 1 && r.penawaran[0];
  return (
    <>
      <div>
        <h1>{baru < awal ? 'Waktunya turunkan harga' : 'Jual dengan harga ini'}</h1>
        <p className="redup">{t.sisa_hari > 0 ? `Ikan harus laku dalam ${t.sisa_hari} hari` : 'Ikan harus laku hari ini'}</p>
      </div>
      <div className="kartu" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div><p className="redup">Harga awal</p><strong className="redup" style={{ fontSize: 19, fontWeight: 700 }}>{rupiah(awal)}</strong></div>
        <span style={{ color: 'var(--biru)' }}><Ikon nama="panah" /></span>
        <div style={{ textAlign: 'right' }}>
          <p className="redup">{satu ? 'Harga baru' : 'Harga baru mulai'}</p>
          <strong style={{ fontSize: 25, fontWeight: 700, color: 'var(--biru)' }}>{rupiah(baru)}</strong>
        </div>
      </div>
      <dl className="kartu daftar">
        {satu ? <Baris nama="Dijual ke">{satu.nama}</Baris> : <DaftarPembeli penawaran={r.penawaran} />}
        <Baris nama="Jumlah">{kg(jumlahKg(r.penawaran))}</Baris>
        <Baris nama={nama} utama rugi={nilai < 0}>{untungRugi(nilai)}</Baris>
      </dl>
      {baru < p.hitungan.impas
        ? <Peringatan>Di bawah modal {rupiah(p.hitungan.impas)}{nilai > t.hasil_laku ? ', tapi hasilnya lebih besar daripada menunggu.' : '.'}</Peringatan>
        : r.peringatan.map((s) => <Peringatan key={s}>{s}</Peringatan>)}
      <p className="catatan ringkas">{r.alasan}</p>
      <Pahami r={r} />
    </>
  );
}

// Layar 16
function TanpaPembeli({ p, cari }) {
  const [ubah, setUbah] = useState(false);
  const [pesan, ubahPesan] = useState(p.tujuan ?? '');
  const terendah = hargaTerendah(p);
  const [harga, ubahHarga] = useState(terendah ? angka(terendah) : '');
  const [salah, ubahSalah] = useState(null);
  const simpan = () => {
    const baru = bacaAngka(harga);
    if (!baru) return ubahSalah('Isi harga paling rendah');
    if (terendah && baru >= terendah) return ubahSalah(`Harus di bawah ${rupiah(terendah)}`);
    return cari({ harga_terendah: baru, ...(p.tujuan && { tujuan: pesan.trim() }) });
  };
  return (
    <main className="layar">
      <Kepala judul="Rencana jual" ke="/petani" />
      <div className="tengah">
        <img src={toko} alt="" width="172" />
        <h1>Belum ada pembeli<br />yang cocok</h1>
        <p className="redup">{p.rencana.alasan}</p>
      </div>
      <div className="kartu daftar">
        <Menu onClick={() => setUbah(true)}>Turunkan harga</Menu>
        {p.calon_pembeli.length > 0 && <Menu ke={`/petani/panen/${p.id}/pilih`}>Jual sebagian dulu</Menu>}
      </div>
      <div className="kaki">
        <button className="tombol" onClick={() => cari()}>Cari lagi</button>
        {p.sisa_kg > 0 && <Link className="tombol lembut" to={`/petani/panen/${p.id}/${p.tertahan ? 'pantau' : 'tahan'}`}>Ikan sudah siap, belum laku</Link>}
      </div>
      {ubah && (
        <Lembar judul="Turunkan harga" tutup={() => setUbah(false)}>
          <IsianTeks nama="Harga paling rendah" awal="Rp" akhir="per kg" uang nilai={harga} salah={salah}
            ubah={(nilai) => { ubahHarga(nilai); ubahSalah(null); }} />
          {/* Pesan lama bisa menyebut harga yang lebih tinggi, jadi ikut ditampilkan supaya bisa disesuaikan. */}
          {p.tujuan && (
            <label className="isian">
              <span>Pesan Anda, ubah jika menyebut harga</span>
              <textarea className="area" maxLength="500" value={pesan} onChange={(e) => ubahPesan(e.target.value)} />
            </label>
          )}
          <button className="tombol" onClick={simpan}>Simpan dan cari lagi</button>
        </Lembar>
      )}
    </main>
  );
}

// Layar 17
function Gagal({ p, pesan, basi, cari }) {
  return (
    <main className="layar">
      <Kepala judul="Rencana jual" ke="/petani" />
      <div className="tengah isi-tengah">
        <img src={toko} alt="" width="210" />
        <h1>{pesan ? 'Rencana belum bisa dibuat' : basi ? 'Sisa ikan sudah berubah' : 'Belum ada rencana baru'}</h1>
        <p className="redup">{pesan ?? (basi ? `Rencana lama tidak cocok lagi dengan sisa ${kg(p.stok_bisa_dijual_kg)}.` : 'Kami bisa mencarikan pembeli, atau Anda memilih sendiri.')}</p>
      </div>
      <div className="kaki">
        {pesan
          ? (
            <>
              <Link className="tombol" to={`/petani/panen/${p.id}/pilih`}>Pilih pembeli sendiri</Link>
              <button className="tombol lembut" onClick={() => cari()}>Coba lagi</button>
            </>
          )
          : (
            <>
              <button className="tombol" onClick={() => cari()}>Carikan pembeli</button>
              <Link className="tombol lembut" to={`/petani/panen/${p.id}/pilih`}>Pilih pembeli sendiri</Link>
            </>
          )}
      </div>
    </main>
  );
}

// Layar 10
export function Terkirim() {
  const { id } = useParams();
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id);
  if (!p) return <Memuat galat={galat} muat={muat} />;
  const kirim = p.penawaran.filter((w) => w.rencana_id === p.rencana?.id);
  if (!kirim.length) return <Navigate to="/petani/penjualan" replace />;
  return (
    <main className="layar">
      <div className="tengah isi-tengah" style={{ marginBottom: 0 }}>
        <div className="truk-cek"><img src={truk} alt="" width="262" /><span><Ikon nama="cek" ukuran={28} /></span></div>
        <h1 style={{ marginTop: 10 }}>Tawaran terkirim</h1>
        <p className="redup">Jawaban {namaPembeli(kirim)} akan<br />muncul di Beranda.</p>
      </div>
      <dl className="kartu daftar">
        {kirim.length > 1 && <DaftarPembeli penawaran={kirim} />}
        <Baris nama="Jumlah">{kg(jumlahKg(kirim))}</Baris>
        {kirim.length === 1 && <Baris nama="Harga">{rupiahKg(kirim[0].harga_per_kg)}</Baris>}
        <Baris nama="Sisa ikan">{kg(p.stok_bisa_dijual_kg)}</Baris>
      </dl>
      <div className="kaki"><Link className="tombol" to="/petani" replace>Ke beranda</Link></div>
    </main>
  );
}

// Kalimat untuk satu langkah di riwayat agen.
function ceritakan({ fungsi, masukan, hasil }, p) {
  if (hasil.gagal) return `Usulan diperiksa sistem dan perlu diperbaiki: ${hasil.gagal}`;
  if (fungsi === 'ambil_preferensi') {
    return [hasil.tujuan || 'Tidak ada pesan khusus.', hasil.harga_terendah && `Harga paling rendah yang tersimpan ${rupiahKg(hasil.harga_terendah)}.`].filter(Boolean).join(' ');
  }
  if (fungsi === 'cari_pembeli') {
    if (!hasil.pembeli.length) return 'Belum ada pembeli yang cocok dengan tanggal dan harga.';
    return `Ada ${hasil.pembeli.length} pembeli yang cocok dengan tanggal: ${hasil.pembeli.map((c) => `${c.nama} ${rupiah(c.harga_per_kg)}`).join(', ')}.`;
  }
  if (fungsi === 'hitung_opsi_tahan') return `${hasil.skenario.map((s) => `${namaSkenario(s)} ${untungRugi(s.hasil)}`).join(', ')}.`;
  if (fungsi !== 'simpan_rencana') return ''; // langkah baru dari agen yang belum dikenal halaman ini
  const dijual = jumlahKg(masukan.pembagian);
  const stok = p.rencana?.id === hasil.rencana_id && p.rencana.status === 'menunggu' ? p.stok_bisa_dijual_kg - dijual : 0;
  return `${dijual ? `${kg(dijual)} dijual${stok > 0 ? `, sisa ${kg(stok)} masih dicarikan` : ''}. ` : ''}${masukan.alasan}`;
}
const JUDUL = { ...Object.fromEntries(LANGKAH), cari_pembeli: 'Mencari pembeli' };

// Layar 8
export function CaraMemilih() {
  const { id } = useParams();
  const { data, galat, muat } = useMuat(async () => {
    const [panen, riwayat] = await Promise.all([ambilPanen(id), riwayatAgen(id)]);
    return { panen, riwayat };
  }, id);
  if (!data) return <Memuat galat={galat} muat={muat} judul="Cara kami memilih" />;
  const { panen, riwayat } = data;
  const sesi = riwayat.find((l) => l.fungsi === 'simpan_rencana' && l.hasil.rencana_id === panen.rencana?.id)?.sesi ?? riwayat.at(-1)?.sesi;
  const langkah = riwayat.filter((l) => l.sesi === sesi);
  return (
    <main className="layar">
      <Kepala judul="Cara kami memilih" />
      {langkah.length > 0
        ? (
          <ol className="kartu urutan">
            {langkah.map((l, i) => (
              <li key={l.langkah}><span className="nomor">{i + 1}</span><div><strong>{JUDUL[l.fungsi] ?? l.fungsi.replaceAll('_', ' ')}</strong><p>{ceritakan(l, panen)}</p></div></li>
            ))}
          </ol>
        )
        : <p className="kotak">Belum ada langkah yang tercatat.</p>}
      <p className="catatan">Semua angka dihitung sistem, bukan ditebak AI.</p>
      <div className="kaki"><Link className="tombol lembut" to={`/petani/panen/${id}/rencana`} replace>Kembali ke rencana</Link></div>
    </main>
  );
}

const namaSkenario = (s) => (s.lama_hari ? `Tahan ${s.lama_hari} hari` : 'Jual hari ini');

// Layar 24
export function Bandingkan() {
  const { id } = useParams();
  const { data: p, galat, muat } = useMuat((diam) => ambilPanen(id, diam), id);
  if (!p) return <Memuat galat={galat} muat={muat} judul="Bandingkan pilihan" />;
  const skenario = p.rencana?.skenario ?? [];
  if (!skenario.length) return <Navigate to={`/petani/panen/${id}/rencana`} replace />;
  const tertinggi = (daftar) => daftar.reduce((a, b) => (b.hasil > a.hasil ? b : a));
  const sesuai = skenario.filter((s) => !s.melanggar.length);
  const saran = tertinggi(sesuai.length ? sesuai : skenario);
  const terbesar = tertinggi(skenario);
  const batas = p.rencana.tafsir_tujuan.batas_tanggal;
  const sisaBatas = batas && selisihHari(p.tanggal_kirim, batas);
  const sebab = {
    batas_tanggal: sisaBatas > 0 ? `Lewat dari ${sisaBatas} hari` : `Lewat dari ${batas && tanggal(batas)}`,
    harga_terendah: 'Di bawah harga paling rendah',
  };
  const jumlah = new Set(skenario.map((s) => s.jumlah_kg));
  return (
    <main className="layar">
      <Kepala judul="Bandingkan pilihan" />
      {p.tujuan && <div className="kotak"><p className="redup">Pesan Anda</p><strong>{p.tujuan}</strong></div>}
      <div style={{ display: 'grid', gap: 12 }}>
        {skenario.map((s, i) => (
          <div key={i} className={`kartu${s === saran ? ' dipilih' : ''}`} style={{ padding: '16px 20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <strong>{namaSkenario(s)}</strong>
              <strong className={s.hasil < 0 ? 'rugi' : ''} style={s === saran ? { color: 'var(--biru)' } : undefined}>{untungRugi(s.hasil)}</strong>
            </div>
            <p className="catatan">{jumlah.size > 1 && `${kg(s.jumlah_kg)}, `}{rupiahKg(s.harga_per_kg)}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {s.melanggar.length ? s.melanggar.map((m) => <span key={m} className="lencana kuning">{sebab[m]}</span>)
                : <span className="lencana">Sesuai pesan</span>}
            </div>
          </div>
        ))}
      </div>
      <p className="catatan">
        {jumlah.size === 1 && `Untuk sisa ${kg(skenario[0].jumlah_kg)}. `}
        {terbesar !== saran
          ? `${namaSkenario(terbesar)} bisa untung ${rupiah(terbesar.hasil - saran.hasil)} lebih banyak kalau laku.`
          : 'Hasil sudah dikurangi biaya menahan, ongkos kirim, dan ikan yang susut.'}
      </p>
      <div className="kaki">
        <Link className="tombol" to={`/petani/panen/${id}/${saran.lama_hari === 0 ? 'rencana' : p.tertahan ? 'pantau' : 'tahan'}`}>Pakai saran ini</Link>
      </div>
    </main>
  );
}
