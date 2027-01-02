import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { cariPembeli, catatPanen } from '../api.js';
import { angka, bacaAngka, hariIni, rupiah, rupiahKg } from '../format.js';
import { bibit, listrik, nilaBiru, pakan, vitamin } from '../gambar.js';
import { ONGKOS_KIRIM, TARGET_UNTUNG } from '../hitung.js';
import { useAksi } from '../kait.js';
import { adaSebelumnya, Ikon, IsianPilih, IsianTanggal, IsianTeks, Kepala, titikRibuan } from '../komponen.jsx';
import { KOTA, titik } from '../kota.js';
import { simpanPilihan } from './Petani.jsx';

const KUNCI = 'kawanpanen_catat';
const KOSONG = { berat: '', siap: '', isi: '', kota: '', biaya_bibit: '', biaya_pakan: '', biaya_listrik: '', biaya_vitamin: '', biaya_lain: '', tujuan: '' };
const BIAYA = [
  ['biaya_bibit', 'Bibit', bibit], ['biaya_pakan', 'Pakan', pakan], ['biaya_listrik', 'Listrik', listrik],
  ['biaya_vitamin', 'Vitamin', vitamin], ['biaya_lain', 'Lainnya', null],
];

function periksaIkan(d) {
  const berat = bacaAngka(d.berat);
  const salah = {};
  if (!berat) salah.berat = 'Isi berat lebih dari 0 kg';
  else if (berat > 1_000_000) salah.berat = 'Berat terlalu besar, periksa lagi';
  if (!d.siap) salah.siap = 'Pilih tanggal siap panen';
  else if (d.siap < hariIni()) salah.siap = 'Tanggal ini sudah lewat';
  if (!/^[1-9]\d{0,2}(-[1-9]\d{0,2})?$/.test(d.isi.replace(/\s/g, ''))) salah.isi = 'Contoh: 4';
  if (!d.kota) salah.kota = 'Pilih kota';
  return salah;
}

// Layar 3, 4, 5, dan 18
export default function Catat() {
  const pindah = useNavigate();
  const [cari, ubahCari] = useSearchParams();
  const [d, ubahD] = useState(() => ({ ...KOSONG, ...JSON.parse(sessionStorage.getItem(KUNCI)) }));
  const [salah, ubahSalah] = useState({});
  const { sibuk, jalankan } = useAksi();
  useEffect(() => { sessionStorage.setItem(KUNCI, JSON.stringify(d)); }, [d]);

  const ubah = (kolom) => (nilai) => { ubahD((l) => ({ ...l, [kolom]: nilai })); ubahSalah((l) => ({ ...l, [kolom]: null })); };
  const biaya = Object.fromEntries(BIAYA.map(([k]) => [k, bacaAngka(d[k]) ?? 0]));
  const total = Object.values(biaya).reduce((a, b) => a + b, 0);
  const berat = bacaAngka(d.berat);

  // Langkah ada di alamat supaya tombol kembali di HP mundur satu langkah. Langkah tidak bisa dilompati.
  const diminta = Number(cari.get('langkah')) || 1;
  const bolehSampai = Object.keys(periksaIkan(d)).length ? 1 : total ? 3 : 2;
  const langkah = Math.min(diminta, bolehSampai);
  const lanjut = () => {
    const temuan = langkah === 1 ? periksaIkan(d)
      : !total ? { biaya: 'Isi paling sedikit satu biaya' }
        : Object.values(biaya).some((b) => b > 400_000_000) ? { biaya: 'Ada biaya yang terlalu besar, periksa lagi' } : {};
    ubahSalah(temuan);
    if (!Object.values(temuan).some(Boolean)) ubahCari({ langkah: langkah + 1 });
  };
  const mundur = () => (langkah > 1 && diminta > 1 && adaSebelumnya() ? pindah(-1) : pindah('/petani'));

  const kirim = () => jalankan(async () => {
    const panen = await catatPanen({
      berat_kg: berat, ukuran: `${d.isi.replace(/\s/g, '')} ekor per kg`, ...titik(d.kota), tanggal_siap: d.siap, ...biaya,
      ...(d.tujuan.trim() && { tujuan: d.tujuan.trim() }),
    });
    sessionStorage.removeItem(KUNCI);
    simpanPilihan(panen.id);
    cariPembeli(panen.id);
    pindah(`/petani/panen/${panen.id}/rencana`, { replace: true });
  });

  const impas = berat ? Math.round(total / berat) : 0;
  return (
    <main className="layar">
      <Kepala judul="Catat panen" kembali={mundur} />
      <div>
        <p className="redup">Langkah {langkah} dari 3</p>
        <div className="langkah" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className={n <= langkah ? 'sudah' : ''} />)}</div>
      </div>

      {langkah === 1 && (
        <>
          <div className="pembuka"><h1>Berapa ikan yang mau dijual?</h1><img src={nilaBiru} alt="" /></div>
          <IsianTeks nama="Berat semua ikan" nilai={d.berat} ubah={ubah('berat')} salah={salah.berat} akhir="kg" inputMode="decimal" />
          <IsianTanggal nama="Siap panen" nilai={d.siap} ubah={ubah('siap')} salah={salah.siap} />
          <div className="berdua">
            <IsianTeks nama="Isi per kg" nilai={d.isi} ubah={ubah('isi')} salah={salah.isi} akhir="ekor" inputMode="numeric" maxLength="7" />
            <IsianPilih nama="Kota" nilai={d.kota} ubah={ubah('kota')} salah={salah.kota} pilihan={Object.keys(KOTA)} />
          </div>
        </>
      )}

      {langkah === 2 && (
        <>
          <h1>Biaya yang sudah keluar</h1>
          <div className="kartu daftar biaya">
            {BIAYA.map(([kolom, nama, gambar]) => (
              <label key={kolom} className="butir">
                {gambar ? <img className="gambar" src={gambar} alt="" /> : <b className="gambar" style={{ display: 'grid', placeItems: 'center' }}><Ikon nama="tambah" ukuran={20} /></b>}
                <span>{nama}</span><i>Rp</i>
                <input inputMode="numeric" placeholder="0" value={d[kolom]}
                  onChange={(e) => { ubah(kolom)(titikRibuan(e.target.value)); ubahSalah({}); }} />
              </label>
            ))}
          </div>
          {salah.biaya && <p className="pesan-salah" role="alert">{salah.biaya}</p>}
          <dl style={{ padding: '0 20px' }}><Jumlah total={total} /></dl>
        </>
      )}

      {langkah === 3 && (
        <>
          <div className="kartu tengah">
            <p className="redup">Harga aman untuk dijual</p>
            <p className="angka-besar">{rupiahKg(impas + ONGKOS_KIRIM + TARGET_UNTUNG)}</p>
            <p className="redup">Modal {rupiah(impas)} + kirim {rupiah(ONGKOS_KIRIM)}<br />+ untung {rupiah(TARGET_UNTUNG)}</p>
          </div>
          <label>
            <h2>Ada pesan untuk kami?</h2>
            <p className="redup" style={{ marginBottom: 10 }}>Batas harga atau waktu. Boleh kosong.</p>
            <textarea className="area" maxLength="500" value={d.tujuan} onChange={(e) => ubah('tujuan')(e.target.value)}
              placeholder="Contoh: Jangan di bawah Rp15.000/kg, utamakan pembeli yang ambil banyak." />
          </label>
        </>
      )}

      <div className="kaki">
        {langkah < 3
          ? <button className="tombol" onClick={lanjut}>Lanjut</button>
          : <button className="tombol" onClick={kirim} disabled={sibuk}>{sibuk ? 'Menyimpan' : 'Cari pembeli'}</button>}
      </div>
    </main>
  );
}

const Jumlah = ({ total }) => <div className="baris utama"><dt>Jumlah</dt><dd>Rp{angka(total)}</dd></div>;
