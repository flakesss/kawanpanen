import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaAngka, kg, rentang, rupiah, tambahHari, tanggalTahun, untungRugi } from './src/format.js';
import { bagiStok, nilaiRencana, rencanaBasi } from './src/hitung.js';

const panen = {
  berat_kg: 400, total_biaya: 7_000_000, ongkos_kirim_per_kg: 1000, tanggal_kirim: '2027-01-15', tertahan: null,
};

test('angka ditulis dan dibaca dengan cara Indonesia', () => {
  assert.equal(rupiah(1_050_000), 'Rp1.050.000');
  assert.equal(untungRugi(-440_000), 'Rugi Rp440.000');
  assert.equal(kg(200.5), '200,5 kg');
  assert.equal(bacaAngka('1.000'), 1000);
  assert.equal(bacaAngka('1.000.000'), 1_000_000);
  assert.equal(bacaAngka('200,5'), 200.5);
  assert.equal(bacaAngka('200.5'), 200.5);
  assert.equal(bacaAngka(''), null);
  assert.equal(bacaAngka('abc'), null);
});

test('tanggal tidak bergeser', () => {
  assert.equal(tanggalTahun('2027-01-15'), '15 Januari 2027');
  assert.equal(tambahHari('2027-01-31', 1), '2027-02-01');
  assert.equal(rentang('2027-01-10', '2027-01-20'), '10–20 Jan');
  assert.equal(rentang('2027-01-28', '2027-02-03'), '28 Jan–3 Feb');
});

test('untung dan hasil bersih sama dengan contoh di desain', () => {
  const katering = [{ jumlah_kg: 300, harga_per_kg: 22_000 }];
  assert.deepEqual(nilaiRencana(panen, katering), { nama: 'Perkiraan untung', nilai: 1_050_000 });
  const tertahan = { ...panen, tanggal_kirim: '2027-01-20', tertahan: { tanggal_mulai: '2027-01-15', biaya_per_hari: 40_000 } };
  assert.deepEqual(nilaiRencana(tertahan, [{ jumlah_kg: 332, harga_per_kg: 16_000 }]), { nama: 'Hasil bersih', nilai: 4_780_000 });
});

test('stok dibagi tanpa melebihi sisa', () => {
  const calon = [300, 200, 100].map((butuh_kg, i) => ({ kebutuhan_id: i + 1, butuh_kg, harga_per_kg: 20_000 }));
  assert.deepEqual(bagiStok(400, calon).map((b) => b.jumlah_kg), [300, 100, 0]);
});

test('rencana yang melebihi sisa ikan dianggap basi', () => {
  const rencana = { status: 'menunggu', penawaran: [{ jumlah_kg: 170 }] };
  assert.equal(rencanaBasi({ stok_bisa_dijual_kg: 25, rencana }), true);
  assert.equal(rencanaBasi({ stok_bisa_dijual_kg: 170, rencana }), false);
  assert.equal(rencanaBasi({ stok_bisa_dijual_kg: 25, rencana: null }), false);
});
