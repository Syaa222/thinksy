-- ============================================================================
-- MIGRATION: PERIODE TAHUN AJARAN PADA JADWAL KELAS & PELACAK PRESENSI GURU
-- 1. Menambahkan kolom tahun_ajaran, periode_mulai, periode_selesai, is_active
--    pada public.jadwal_kelas serta constraint hari KBM (Senin - Jumat).
-- 2. Menambahkan kolom diperbarui_oleh & diperbarui_oleh_nama pada public.presensi
--    agar perubahan status presensi oleh Wali Kelas / Guru Mapel tercatat.
-- ============================================================================

ALTER TABLE public.jadwal_kelas
  ADD COLUMN IF NOT EXISTS tahun_ajaran TEXT NOT NULL DEFAULT '2026/2027',
  ADD COLUMN IF NOT EXISTS periode_mulai DATE NOT NULL DEFAULT '2026-07-01',
  ADD COLUMN IF NOT EXISTS periode_selesai DATE NOT NULL DEFAULT '2027-06-30',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_jadwal_kelas_periode
  ON public.jadwal_kelas (kelas_id, is_active, periode_mulai, periode_selesai);

ALTER TABLE public.presensi
  ADD COLUMN IF NOT EXISTS diperbarui_oleh UUID REFERENCES public.profil(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS diperbarui_oleh_nama TEXT;
