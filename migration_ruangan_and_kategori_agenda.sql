-- ============================================================================
-- MIGRATION: TABEL RUANGAN (CRUD + OKUPANSI) & KATEGORI AGENDA DINAMIS
-- 1. Membuat tabel public.ruangan untuk pengelolaan ruangan sekolah.
-- 2. Membuat tabel public.kategori_agenda untuk penyimpanan kategori event dinamis.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ruangan (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sekolah_id   UUID REFERENCES public.sekolah(id) ON DELETE CASCADE,
  nama_ruangan TEXT NOT NULL,
  kode_ruangan TEXT,
  gedung       TEXT DEFAULT 'Gedung Utama',
  kapasitas    INT NOT NULL DEFAULT 36,
  fasilitas    TEXT DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'aktif',
  dibuat_pada  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ruangan_nama ON public.ruangan (LOWER(nama_ruangan));

ALTER TABLE public.ruangan ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ruangan: public read" ON public.ruangan;
DROP POLICY IF EXISTS "ruangan: admin kelola" ON public.ruangan;

CREATE POLICY "ruangan: public read"
  ON public.ruangan FOR SELECT
  USING (true);

CREATE POLICY "ruangan: admin kelola"
  ON public.ruangan FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profil
      WHERE id = auth.uid() AND peran = 'admin_sekolah'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profil
      WHERE id = auth.uid() AND peran = 'admin_sekolah'
    )
  );

CREATE TABLE IF NOT EXISTS public.kategori_agenda (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        TEXT NOT NULL UNIQUE,
  nama        TEXT NOT NULL,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.kategori_agenda ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kategori_agenda: public read" ON public.kategori_agenda;
DROP POLICY IF EXISTS "kategori_agenda: staff manage" ON public.kategori_agenda;

CREATE POLICY "kategori_agenda: public read"
  ON public.kategori_agenda FOR SELECT
  USING (true);

CREATE POLICY "kategori_agenda: staff manage"
  ON public.kategori_agenda FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profil
      WHERE id = auth.uid() AND peran IN ('guru', 'admin_sekolah')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profil
      WHERE id = auth.uid() AND peran IN ('guru', 'admin_sekolah')
    )
  );

INSERT INTO public.kategori_agenda (slug, nama)
VALUES
  ('agenda', 'Agenda Umum / Event Sekolah'),
  ('tugas', 'Tugas / Pembinaan'),
  ('ujian', 'Ujian / Ulangan'),
  ('rapat', 'Rapat & Koordinasi'),
  ('ekstrakurikuler', 'Ekstrakurikuler')
ON CONFLICT (slug) DO NOTHING;
