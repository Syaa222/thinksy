-- ============================================================================
-- MIGRATION: Jurusan Dinamis & Tingkat Kelas (X, XI, XII) + Paralel (A/B/C)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.jurusan (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sekolah_id   UUID NOT NULL REFERENCES public.sekolah(id) ON DELETE CASCADE,
  kode         TEXT NOT NULL,
  nama_lengkap TEXT NOT NULL DEFAULT '',
  urutan       INT NOT NULL DEFAULT 100,
  aktif        BOOLEAN NOT NULL DEFAULT true,
  dibuat_pada  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(sekolah_id, kode)
);

ALTER TABLE public.kelas
  ADD COLUMN IF NOT EXISTS jurusan_id UUID REFERENCES public.jurusan(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tingkat INT NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS kode_paralel TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_jurusan_sekolah_id ON public.jurusan (sekolah_id);
CREATE INDEX IF NOT EXISTS idx_kelas_jurusan_tingkat ON public.kelas (sekolah_id, jurusan_id, tingkat);
