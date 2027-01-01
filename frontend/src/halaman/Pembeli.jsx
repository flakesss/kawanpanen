import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { bacaSesi, batalkanPesanan, daftarKebutuhan, jawabTawaran, keluar, pasangKebutuhan } from '../api.js';
import { bacaAngka, hariIni, kg, rentang, rupiah, rupiahKg, salam, tambahHari, tanggal, ukuran } from '../format.js';
import { keranjang, nilaMerah, truk } from '../gambar.js';
import { useAksi, useMuat } from '../kait.js';
import { Baris, IsianPilih, IsianTanggal, IsianTeks, Kepala, Memuat, Nav, Yakin } from '../komponen.jsx';
import { KOTA, titik } from '../kota.js';

const useKebutuhan = () => useMuat((diam) => daftarKebutuhan(diam), 'kebutuhan', 10_000);
const semuaTawaran = (kebutuhan) => kebutuhan.flatMap((k) => k.penawaran).sort((a, b) => b.id - a.id);

// Layar 27 dan 29
export function BerandaPembeli() {
  const { data, galat, muat } = useKebutuhan();
  if (!data) return <Memuat galat={galat} muat={muat} />;
  const tawaran = semuaTawaran(data).filter((w) => w.status === 'terkirim');
  return (
    <main className="layar">
      <header className="sapaan">
        <div><p className="redup">{tawaran.length ? salam() : 'Selamat datang'}</p><h1>{bacaSesi()?.pengguna.nama}</h1></div>
        <button onClick={keluar}>Keluar</button>
      </header>

      {tawaran.map((w, i) => (
        <section key={w.id} className="kartu tengah">
          {i === 0 && <img src={keranjang} alt="" width="160" />}
          <span className="lencana kuning">Tawaran baru</span>
          <h1>Nila {kg(w.jumlah_kg)}</h1>
          <p className="redup">{w.petani}, {rupiahKg(w.harga_per_kg)}</p>
          <Link className="tombol" to={`/pembeli/tawaran/${w.id}`} style={{ marginTop: 10 }}>Lihat tawaran</Link>
        </section>
      ))}

      {!tawaran.length && (
        <div className={`tengah${data.length ? '' : ' isi-tengah'}`}>
          <img src={keranjang} alt="" width={data.length ? 160 : 206} />
          <h1>Belum ada tawaran</h1>
          {data.length
            ? <p className="redup">Petani akan mengirim tawaran<br />untuk ikan yang Anda cari.</p>
            : <p className="redup">Pasang ikan yang Anda cari.<br />Petani akan mengirim tawaran.</p>}
          {!data.length && <Link className="tombol" to="/pembeli/cari" style={{ marginTop: 14 }}>Cari ikan</Link>}
        </div>
      )}

      {data.length > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Ikan yang saya cari</h2>
          <div className="kartu daftar">
            {data.map((k) => (
              <div key={k.id} className="butir">
                <img className="gambar" src={nilaMerah} alt="" />
                <div><strong>Nila {kg(k.jumlah_kg)}</strong><small>{rentang(k.tanggal_mulai, k.tanggal_selesai)}</small></div>
                <b className="kanan" style={{ color: 'var(--biru)', fontSize: 16 }}>{rupiahKg(k.harga_maks_per_kg)}</b>
              </div>
            ))}
          </div>
        </section>
      )}
      <Nav peran="pembeli" />
    </main>
  );
}

// Layar 28
export function CariIkan() {
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  const kotaAkun = bacaSesi()?.pengguna.lokasi;
  const [d, ubahD] = useState({ jumlah: '', harga: '', kota: KOTA[kotaAkun] ? kotaAkun : '', dari: hariIni(), sampai: tambahHari(hariIni(), 14) });
  const [salah, ubahSalah] = useState({});
  const ubah = (kolom) => (nilai) => { ubahD((l) => ({ ...l, [kolom]: nilai })); ubahSalah((l) => ({ ...l, [kolom]: null })); };
  const pasang = () => {
    const jumlah = bacaAngka(d.jumlah), harga = bacaAngka(d.harga);
    const temuan = {
      jumlah: !jumlah ? 'Isi jumlah lebih dari 0 kg' : jumlah > 1_000_000 && 'Jumlah terlalu besar, periksa lagi',
      harga: !harga ? 'Isi harga paling tinggi' : harga > 10_000_000 && 'Harga terlalu besar, periksa lagi',
      kota: !d.kota && 'Pilih kota',
      dari: !d.dari && 'Pilih tanggal',
      sampai: !d.sampai ? 'Pilih tanggal' : d.sampai < hariIni() ? 'Sudah lewat' : d.dari && d.sampai < d.dari && 'Sebelum tanggal mulai',
    };
    ubahSalah(temuan);
    if (Object.values(temuan).some(Boolean)) return;
    jalankan(async () => {
      await pasangKebutuhan({ jumlah_kg: jumlah, harga_maks_per_kg: harga, ...titik(d.kota), tanggal_mulai: d.dari, tanggal_selesai: d.sampai });
      pindah('/pembeli', { replace: true });
    });
  };
  return (
    <main className="layar">
      <Kepala judul="Cari ikan" ke="/pembeli" />
      <div className="pembuka"><h1>Butuh ikan<br />berapa banyak?</h1><img src={nilaMerah} alt="" /></div>
      <IsianTeks nama="Jumlah" akhir="kg" inputMode="decimal" nilai={d.jumlah} ubah={ubah('jumlah')} salah={salah.jumlah} />
      <IsianTeks nama="Harga paling tinggi" awal="Rp" akhir="per kg" uang nilai={d.harga} ubah={ubah('harga')} salah={salah.harga} />
      <IsianPilih nama="Kirim ke" nilai={d.kota} ubah={ubah('kota')} salah={salah.kota} pilihan={Object.keys(KOTA)} />
      <div className="berdua">
        <IsianTanggal nama="Dari tanggal" pendek nilai={d.dari} ubah={ubah('dari')} salah={salah.dari} />
        <IsianTanggal nama="Sampai" pendek nilai={d.sampai} ubah={ubah('sampai')} salah={salah.sampai} />
      </div>
      <div className="kaki"><button className="tombol" disabled={sibuk} onClick={pasang}>{sibuk ? 'Memasang' : 'Pasang'}</button></div>
    </main>
  );
}

const Rincian = ({ w, lengkap }) => (
  <>
    {lengkap ? <Baris nama="Ukuran">{ukuran(w.ukuran)}</Baris> : <Baris nama="Jumlah">{kg(w.jumlah_kg)}</Baris>}
    <Baris nama="Harga">{rupiahKg(w.harga_per_kg)}</Baris>
    {lengkap && <Baris nama="Dikirim">{tanggal(w.jadwal_kirim)}</Baris>}
    <Baris nama="Total" utama>{rupiah(w.jumlah_kg * w.harga_per_kg)}</Baris>
  </>
);

// Layar 30 dan 31
export function Tawaran() {
  const { id } = useParams();
  const pindah = useNavigate();
  const { sibuk, jalankan } = useAksi();
  const [tanya, ubahTanya] = useState(false);
  const { data, galat, muat } = useKebutuhan();
  if (!data) return <Memuat galat={galat} muat={muat} judul="Tawaran" />;
  const w = semuaTawaran(data).find((t) => t.id === Number(id));
  if (!w) return <Memuat galat={new Error('Tawaran tidak ditemukan')} muat={muat} judul="Tawaran" />;
  const jawab = (jawaban, ke) => jalankan(async () => {
    await jawabTawaran(w.id, jawaban);
    pindah(ke, { replace: true });
  }, () => { ubahTanya(false); muat(); });
  return (
    <main className="layar">
      <Kepala judul="Tawaran" ke="/pembeli" />
      <div className="tengah">
        <img src={keranjang} alt="" width="166" />
        <h1>Nila {kg(w.jumlah_kg)}</h1>
        <p className="redup">Dari {w.petani}, {w.lokasi}</p>
      </div>
      <dl className="kartu daftar"><Rincian w={w} lengkap /></dl>
      <div className="kaki">
        {w.status === 'terkirim' ? (
          <>
            <button className="tombol" disabled={sibuk} onClick={() => jawab('terima', '/pembeli/pesanan')}>{sibuk && !tanya ? 'Mengirim jawaban' : 'Terima tawaran'}</button>
            <button className="tombol bahaya" disabled={sibuk} onClick={() => ubahTanya(true)}>Tolak</button>
          </>
        ) : <Link className="tombol lembut" to="/pembeli/pesanan">Sudah dijawab, lihat pesanan</Link>}
      </div>
      {tanya && (
        <Yakin judul="Tolak tawaran ini?" ya="Ya, tolak" sibuk={sibuk} tutup={() => ubahTanya(false)} lakukan={() => jawab('tolak', '/pembeli')}>
          <p className="redup">Ikan ini akan ditawarkan ke pembeli lain dan tidak ditawarkan lagi ke Anda.</p>
        </Yakin>
      )}
    </main>
  );
}

// Layar 32 dan 33
export function Pesanan() {
  const { sibuk, jalankan } = useAksi();
  const [batal, ubahBatal] = useState(null);
  const { data, galat, muat } = useKebutuhan();
  if (!data) return <Memuat galat={galat} muat={muat} />;
  const tawaran = semuaTawaran(data);
  const pesanan = tawaran.filter((w) => w.status === 'diterima');
  const selesai = tawaran.filter((w) => ['ditolak', 'dibatalkan'].includes(w.status));
  return (
    <main className="layar">
      <h1 style={{ paddingTop: 8 }}>Pesanan saya</h1>
      {pesanan.map((w, i) => (
        <section key={w.id} className="kartu">
          <div className="tengah" style={{ marginBottom: 10 }}>
            {i === 0 && <img src={truk} alt="" width="198" />}
            <span className="lencana">Terjadwal</span>
            <h1>Dikirim {tanggal(w.jadwal_kirim)}</h1>
            <p className="redup">Dari {w.petani}, {w.lokasi}</p>
          </div>
          <dl className="daftar"><Rincian w={w} /></dl>
          <button className="tombol bahaya" style={{ marginTop: 10 }} onClick={() => ubahBatal(w)}>Batalkan pesanan</button>
        </section>
      ))}
      {!pesanan.length && (
        <div className="tengah isi-tengah">
          <img src={truk} alt="" width="220" />
          <h1>Belum ada pesanan</h1>
          <p className="redup">Pesanan muncul di sini setelah Anda menerima tawaran.</p>
        </div>
      )}
      {selesai.length > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Tidak jadi</h2>
          <div className="kartu daftar">
            {selesai.map((w) => (
              <div key={w.id} className="butir">
                <div><strong>Nila {kg(w.jumlah_kg)}</strong><small>{w.petani}, {rupiahKg(w.harga_per_kg)}</small></div>
                <span className="lencana abu">{w.status === 'ditolak' ? 'Ditolak' : 'Dibatalkan'}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      <Nav peran="pembeli" />
      {batal && (
        <Yakin judul="Batalkan pesanan ini?" ya="Ya, batalkan" sibuk={sibuk} tutup={() => ubahBatal(null)}
          lakukan={() => jalankan(async () => { await batalkanPesanan(batal.id); ubahBatal(null); await muat(); }, () => { ubahBatal(null); muat(); })}>
          <p className="redup">{batal.petani} sudah menyiapkan {kg(batal.jumlah_kg)} untuk Anda. Setelah dibatalkan, ikannya ditawarkan ke pembeli lain.</p>
        </Yakin>
      )}
    </main>
  );
}
