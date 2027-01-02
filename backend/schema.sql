-- Skema basis data KawanPanen (PostgreSQL 17)
-- Harga dan biaya dalam rupiah bulat, berat dalam kg.
-- Harga impas, bobot hari ini, dan sisa hari tidak disimpan; backend menghitungnya dari data di sini.

BEGIN;

CREATE TABLE pengguna (
  id                    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama                  TEXT NOT NULL,
  peran                 TEXT NOT NULL CHECK (peran IN ('petani', 'pembeli')),
  lokasi                TEXT NOT NULL,
  -- Strategi tiap tahap menyasar jenis pembeli yang berbeda.
  jenis_pembeli         TEXT CHECK (jenis_pembeli IN ('katering', 'rumah_makan', 'pedagang', 'pengolah', 'warga')),
  -- Memori agen, hanya untuk petani.
  harga_terendah        INTEGER CHECK (harga_terendah > 0),
  cara_tahan            TEXT,
  biaya_tahan_per_hari  INTEGER CHECK (biaya_tahan_per_hari >= 0),
  susut_persen_per_hari NUMERIC(5,2) CHECK (susut_persen_per_hari BETWEEN 0 AND 100),
  CONSTRAINT jenis_hanya_pembeli CHECK ((peran = 'pembeli') = (jenis_pembeli IS NOT NULL))
);

CREATE TABLE panen (
  id                   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  petani_id            INTEGER NOT NULL REFERENCES pengguna (id),
  berat_kg             NUMERIC(10,2) NOT NULL CHECK (berat_kg > 0),
  -- Stok yang belum dijanjikan. Berkurang saat penawaran terkirim, kembali saat ditolak atau dibatalkan.
  sisa_kg              NUMERIC(10,2) NOT NULL,
  ukuran               TEXT NOT NULL,
  lokasi               TEXT NOT NULL,
  lat                  DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng                  DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  tanggal_siap         DATE NOT NULL,
  biaya_bibit          INTEGER NOT NULL DEFAULT 0 CHECK (biaya_bibit >= 0),
  biaya_pakan          INTEGER NOT NULL DEFAULT 0 CHECK (biaya_pakan >= 0),
  biaya_listrik        INTEGER NOT NULL DEFAULT 0 CHECK (biaya_listrik >= 0),
  biaya_vitamin        INTEGER NOT NULL DEFAULT 0 CHECK (biaya_vitamin >= 0),
  biaya_lain           INTEGER NOT NULL DEFAULT 0 CHECK (biaya_lain >= 0),
  total_biaya          INTEGER GENERATED ALWAYS AS
                         (biaya_bibit + biaya_pakan + biaya_listrik + biaya_vitamin + biaya_lain) STORED,
  target_untung_per_kg INTEGER NOT NULL DEFAULT 1000 CHECK (target_untung_per_kg >= 0),
  ongkos_kirim_per_kg  INTEGER NOT NULL DEFAULT 1000 CHECK (ongkos_kirim_per_kg >= 0),
  tujuan               TEXT,
  status               TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'tertahan', 'terjual')),
  CONSTRAINT stok_valid CHECK (sisa_kg BETWEEN 0 AND berat_kg)
);

CREATE TABLE kebutuhan (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pembeli_id        INTEGER NOT NULL REFERENCES pengguna (id),
  jumlah_kg         NUMERIC(10,2) NOT NULL CHECK (jumlah_kg > 0),
  harga_maks_per_kg INTEGER NOT NULL CHECK (harga_maks_per_kg > 0),
  lokasi            TEXT NOT NULL,
  lat               DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng               DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  tanggal_mulai     DATE NOT NULL,
  tanggal_selesai   DATE NOT NULL,
  CONSTRAINT rentang_tanggal_valid CHECK (tanggal_selesai >= tanggal_mulai)
);

CREATE TABLE rencana (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  panen_id        INTEGER NOT NULL REFERENCES panen (id),
  pemicu          TEXT NOT NULL CHECK (pemicu IN (
                    'permintaan_petani', 'pesanan_batal', 'penawaran_ditolak',
                    'panen_tertahan', 'tahap_berubah', 'pilihan_petani')),
  rencana_awal_id INTEGER REFERENCES rencana (id),
  penyusunan_ke   SMALLINT NOT NULL DEFAULT 0 CHECK (penyusunan_ke BETWEEN 0 AND 2),
  tafsir_tujuan   JSONB NOT NULL DEFAULT '{}',
  skenario        JSONB NOT NULL DEFAULT '[]',
  alasan          TEXT NOT NULL,
  peringatan      TEXT[] NOT NULL DEFAULT '{}',
  status          TEXT NOT NULL DEFAULT 'menunggu'
                    CHECK (status IN ('menunggu', 'disetujui', 'ditolak', 'diganti')),
  CONSTRAINT penyusunan_punya_rencana_awal CHECK ((penyusunan_ke = 0) = (rencana_awal_id IS NULL)),
  CONSTRAINT penyusunan_tidak_ganda UNIQUE (rencana_awal_id, penyusunan_ke)
);

CREATE UNIQUE INDEX satu_rencana_menunggu ON rencana (panen_id) WHERE status = 'menunggu';

CREATE TABLE penawaran (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rencana_id   INTEGER NOT NULL REFERENCES rencana (id),
  kebutuhan_id INTEGER NOT NULL REFERENCES kebutuhan (id),
  jumlah_kg    NUMERIC(10,2) NOT NULL CHECK (jumlah_kg > 0),
  harga_per_kg INTEGER NOT NULL CHECK (harga_per_kg > 0),
  jadwal_kirim DATE NOT NULL,
  -- 'draf' belum terlihat oleh pembeli. Stok hanya terpakai pada 'terkirim' dan 'diterima'.
  status       TEXT NOT NULL DEFAULT 'draf'
                 CHECK (status IN ('draf', 'terkirim', 'diterima', 'ditolak', 'dibatalkan')),
  CONSTRAINT satu_penawaran_per_kebutuhan UNIQUE (rencana_id, kebutuhan_id)
);

-- Penawaran yang batal atau ditolak sehingga rencana ini dibuat. Ditambahkan di sini karena kedua tabel saling merujuk.
ALTER TABLE rencana ADD COLUMN penawaran_pemicu_id INTEGER REFERENCES penawaran (id) ON DELETE SET NULL;

CREATE TABLE panen_tertahan (
  panen_id              INTEGER PRIMARY KEY REFERENCES panen (id),
  tanggal_mulai         DATE NOT NULL,
  -- Sisa stok saat mulai ditahan, karena sebagian panen bisa sudah terjual. Naik jika pesanan lama batal.
  berat_awal_kg         NUMERIC(10,2) NOT NULL CHECK (berat_awal_kg > 0),
  cara_tahan            TEXT NOT NULL,
  biaya_per_hari        INTEGER NOT NULL CHECK (biaya_per_hari >= 0),
  susut_persen_per_hari NUMERIC(5,2) NOT NULL DEFAULT 1 CHECK (susut_persen_per_hari BETWEEN 0 AND 100),
  harga_perkiraan       INTEGER NOT NULL CHECK (harga_perkiraan > 0),
  batas_hari            SMALLINT NOT NULL DEFAULT 14 CHECK (batas_hari > 0),
  -- Disimpan agar backend tahu kapan tahap berubah dan agen perlu dipicu.
  tahap                 SMALLINT NOT NULL CHECK (tahap BETWEEN 1 AND 3)
);

CREATE TABLE catatan_harian (
  panen_id INTEGER NOT NULL REFERENCES panen_tertahan (panen_id),
  tanggal  DATE NOT NULL,
  mati_kg  NUMERIC(10,2) NOT NULL CHECK (mati_kg >= 0),
  PRIMARY KEY (panen_id, tanggal)
);

CREATE TABLE riwayat_agen (
  id       INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  panen_id INTEGER NOT NULL REFERENCES panen (id),
  -- Satu sesi = satu kali agen dipicu.
  sesi     UUID NOT NULL,
  pemicu   TEXT NOT NULL,
  langkah  SMALLINT NOT NULL CHECK (langkah BETWEEN 1 AND 8),
  fungsi   TEXT NOT NULL,
  masukan  JSONB NOT NULL,
  hasil    JSONB NOT NULL,
  waktu    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT langkah_berurutan UNIQUE (sesi, langkah)
);

-- shortcut: kolom relasi belum diberi indeks, tambahkan jika data sudah ribuan baris.

-- RLS tanpa policy menutup akses lewat API publik Supabase; backend memakai pemilik tabel sehingga tidak terpengaruh.
ALTER TABLE pengguna       ENABLE ROW LEVEL SECURITY;
ALTER TABLE panen          ENABLE ROW LEVEL SECURITY;
ALTER TABLE kebutuhan      ENABLE ROW LEVEL SECURITY;
ALTER TABLE rencana        ENABLE ROW LEVEL SECURITY;
ALTER TABLE penawaran      ENABLE ROW LEVEL SECURITY;
ALTER TABLE panen_tertahan ENABLE ROW LEVEL SECURITY;
ALTER TABLE catatan_harian ENABLE ROW LEVEL SECURITY;
ALTER TABLE riwayat_agen   ENABLE ROW LEVEL SECURITY;

COMMIT;
