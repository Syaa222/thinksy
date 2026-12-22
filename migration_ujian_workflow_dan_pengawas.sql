-- ============================================================================
-- MIGRATION: Alur Ujian Terpusat (Admin), Kiriman Soal Guru & Pengawas Ujian
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.guru_penugasan_ajar (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sekolah_id   UUID REFERENCES public.sekolah(id) ON DELETE CASCADE,
  guru_id      UUID NOT NULL REFERENCES public.profil(id) ON DELETE CASCADE,
  mapel        TEXT NOT NULL,
  tingkat      INT NOT NULL DEFAULT 10,
  jurusan_id   UUID REFERENCES public.jurusan(id) ON DELETE SET NULL,
  jurusan_kode TEXT NOT NULL DEFAULT '',
  dibuat_pada  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kiriman_soal_ujian (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sekolah_id      UUID REFERENCES public.sekolah(id) ON DELETE CASCADE,
  guru_id         UUID NOT NULL REFERENCES public.profil(id) ON DELETE CASCADE,
  guru_nama       TEXT NOT NULL DEFAULT '',
  judul           TEXT NOT NULL,
  deskripsi       TEXT NOT NULL DEFAULT '',
  mapel           TEXT NOT NULL,
  kategori        TEXT NOT NULL DEFAULT 'PTS',
  tingkat         INT NOT NULL DEFAULT 10,
  jurusan_ids     JSONB NOT NULL DEFAULT '[]'::jsonb,
  jurusan_labels  JSONB NOT NULL DEFAULT '[]'::jsonb,
  sumber_materi   TEXT NOT NULL DEFAULT '',
  soal_json       JSONB NOT NULL DEFAULT '[]'::jsonb,
  jumlah_soal     INT NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'menunggu_admin',
  catatan_admin   TEXT NOT NULL DEFAULT '',
  ujian_id        UUID REFERENCES public.ujian(id) ON DELETE SET NULL,
  dibuat_pada     TIMESTAMPTZ NOT NULL DEFAULT now(),
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pengawas_ujian (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sekolah_id   UUID REFERENCES public.sekolah(id) ON DELETE CASCADE,
  ujian_id     UUID NOT NULL REFERENCES public.ujian(id) ON DELETE CASCADE,
  ruangan_id   UUID REFERENCES public.ruangan(id) ON DELETE SET NULL,
  ruangan_nama TEXT NOT NULL DEFAULT '',
  guru_id      UUID NOT NULL REFERENCES public.profil(id) ON DELETE CASCADE,
  guru_nama    TEXT NOT NULL DEFAULT '',
  tanggal      DATE,
  jam_mulai    TEXT NOT NULL DEFAULT '07:30',
  jam_selesai  TEXT NOT NULL DEFAULT '09:00',
  catatan      TEXT NOT NULL DEFAULT '',
  dibuat_pada  TIMESTAMPTZ NOT NULL DEFAULT now()
);
