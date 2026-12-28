import { getDbPool } from "@/lib/db";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";

let ujianWorkflowPromise: Promise<void> | null = null;

/**
 * Memastikan tabel pendukung alur Ujian Terpusat & Pengawas tersedia:
 * 1. `public.guru_penugasan_ajar`: setting Admin mengenai mapel, tingkat (X/XI/XII), & jurusan yg diampu guru
 * 2. `public.kiriman_soal_ujian`: paket soal ujian yg disubmit guru ke Admin Sekolah
 * 3. `public.pengawas_ujian`: penugasan guru pengawas ke ruangan ujian tertentu oleh Admin
 */
export function ensureUjianWorkflowSchema(): Promise<void> {
  if (!ujianWorkflowPromise) {
    ujianWorkflowPromise = (async () => {
      try {
        await Promise.all([
          ensureJadwalAndPresensiSchema(),
          ensureJurusanAndKelasSchema(),
        ]);

        const pool = getDbPool();

        await pool.query(`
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
        `);

        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_guru_penugasan_guru
          ON public.guru_penugasan_ajar (guru_id);
        `);

        await pool.query(`
          CREATE TABLE IF NOT EXISTS public.kiriman_soal_ujian (
            id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            sekolah_id     UUID REFERENCES public.sekolah(id) ON DELETE CASCADE,
            guru_id        UUID NOT NULL REFERENCES public.profil(id) ON DELETE CASCADE,
            guru_nama      TEXT NOT NULL DEFAULT '',
            judul          TEXT NOT NULL,
            deskripsi      TEXT NOT NULL DEFAULT '',
            mapel          TEXT NOT NULL,
            kategori       TEXT NOT NULL DEFAULT 'PTS',
            tingkat        INT NOT NULL DEFAULT 10,
            jurusan_ids    JSONB NOT NULL DEFAULT '[]'::jsonb,
            jurusan_labels JSONB NOT NULL DEFAULT '[]'::jsonb,
            sumber_materi  TEXT NOT NULL DEFAULT '',
            soal_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
            jumlah_soal    INT NOT NULL DEFAULT 0,
            status         TEXT NOT NULL DEFAULT 'menunggu_admin',
            catatan_admin  TEXT NOT NULL DEFAULT '',
            ujian_id       UUID REFERENCES public.ujian(id) ON DELETE SET NULL,
            dibuat_pada    TIMESTAMPTZ NOT NULL DEFAULT now(),
            diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT now()
          );
        `);

        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_kiriman_soal_status
          ON public.kiriman_soal_ujian (status, dibuat_pada DESC);
          CREATE INDEX IF NOT EXISTS idx_kiriman_soal_guru
          ON public.kiriman_soal_ujian (guru_id, dibuat_pada DESC);
        `);

        await pool.query(`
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
            tingkat      INT NOT NULL DEFAULT 10,
            jurusan_kode TEXT NOT NULL DEFAULT 'SEMUA',
            siswa_ids    JSONB NOT NULL DEFAULT '[]'::jsonb,
            dibuat_pada  TIMESTAMPTZ NOT NULL DEFAULT now()
          );
        `);

        await pool.query(`
          ALTER TABLE public.pengawas_ujian
            ADD COLUMN IF NOT EXISTS tingkat INT NOT NULL DEFAULT 10,
            ADD COLUMN IF NOT EXISTS jurusan_kode TEXT NOT NULL DEFAULT 'SEMUA',
            ADD COLUMN IF NOT EXISTS siswa_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
        `);

        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_pengawas_ujian_guru
          ON public.pengawas_ujian (guru_id);
          CREATE INDEX IF NOT EXISTS idx_pengawas_ujian_ujian
          ON public.pengawas_ujian (ujian_id);
        `);
      } catch (err) {
        console.warn("[UJIAN WORKFLOW SCHEMA ENSURE WARNING]", err);
        ujianWorkflowPromise = null;
      }
    })();
  }
  return ujianWorkflowPromise;
}
