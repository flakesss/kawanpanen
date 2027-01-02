require('dotenv').config({ path: `${__dirname}/../.env` });
const { skema } = require('./fungsi');
const { jalankanAgen } = require('./index');

// 1. Data palsu
const panen = {
  stok_bisa_dijual_kg: 400,
  tanggal_kirim: '2027-01-15',
  hitungan: { impas: 17500, minimum: 19500, penawaran_awal: 20500 },
  tertahan: null,
};

// 2. Fungsi palsu
const fungsi = {
  async ambil_preferensi() {
    return { hari_ini: '2027-01-02', tujuan: null, harga_terendah: 15000 };
  },

  async cari_pembeli() {
    return {
      stok_bisa_dijual_kg: panen.stok_bisa_dijual_kg,
      tanggal_kirim: panen.tanggal_kirim,
      pembeli: [
        {
          kebutuhan_id: 1,
          nama: 'Katering Bu Sari',
          jenis_pembeli: 'katering',
          butuh_kg: 300,
          jumlah_kg: 300,
          harga_per_kg: 22000,
          untung: 1050000,
          jarak_km: 8.4,
        },
      ],
    };
  },

  async hitung_opsi_tahan({ skenario }) {
    console.log('hitung_opsi_tahan:', skenario);
    return { tertahan: null, skenario };
  },

  async simpan_rencana(masukan) {
    const data = skema.simpan_rencana.parse(masukan);
    console.dir(data, { depth: null });
    return { rencana_id: 1, status: 'menunggu' };
  },
};

// 3 + 4. Jalankan
async function main() {
  const sinyal = new AbortController().signal;
  await jalankanAgen({ pemicu: 'permintaan_petani', panen, fungsi, sinyal });
}
main().catch(console.error);