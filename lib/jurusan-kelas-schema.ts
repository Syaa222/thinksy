import { getDbPool } from "@/lib/db";
import {
  DEFAULT_JURUSAN_SEED,
  formatNamaKelas,
  parseTingkatFromNamaKelas,
} from "@/lib/jurusan-kelas-utils";

let jurusanSchemaPromise: Promise<void> | null = null;

/**
 * Memastikan tabel `public.jurusan` dan kolom `jurusan_id`, `tingkat`, `kode_paralel`
 * pada `public.kelas` tersedia, sekaligus memigrasikan kelas lama (mis. "TKR" -> "X TKR")
 * dan menyiapkan tingkat X, XI, XII default untuk setiap jurusan secara idempotent.
 */
export function ensureJurusanAndKelasSchema(): Promise<void> {
  if (!jurusanSchemaPromise) {
    jurusanSchemaPromise = (async () => {
      try {
        const pool = getDbPool();

        await pool.query(`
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
        `);

        await pool.query(`
          ALTER TABLE public.kelas
            ADD COLUMN IF NOT EXISTS jurusan_id UUID REFERENCES public.jurusan(id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS tingkat INT NOT NULL DEFAULT 10,
            ADD COLUMN IF NOT EXISTS kode_paralel TEXT NOT NULL DEFAULT '';
        `);

        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_jurusan_sekolah_id ON public.jurusan (sekolah_id);
          CREATE INDEX IF NOT EXISTS idx_kelas_jurusan_tingkat ON public.kelas (sekolah_id, jurusan_id, tingkat);
        `);

        const { rows: sekolahRows } = await pool.query<{ id: string }>(
          `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC`
        );

        for (const sek of sekolahRows) {
          const sekolahId = String(sek.id);

          // 1. Seed 6 jurusan default jika sekolah belum memiliki jurusan sama sekali
          const { rows: existingJurusanCount } = await pool.query<{ total: number }>(
            `SELECT COUNT(*)::int AS total FROM public.jurusan WHERE sekolah_id = $1::uuid`,
            [sekolahId]
          );

          if (Number(existingJurusanCount[0]?.total || 0) === 0) {
            for (const item of DEFAULT_JURUSAN_SEED) {
              await pool.query(
                `INSERT INTO public.jurusan (sekolah_id, kode, nama_lengkap, urutan, aktif)
                 VALUES ($1::uuid, $2, $3, $4, true)
                 ON CONFLICT (sekolah_id, kode) DO NOTHING`,
                [sekolahId, item.kode, item.nama_lengkap, item.urutan]
              );
            }
          }

          const { rows: jurusanList } = await pool.query<{
            id: string;
            kode: string;
          }>(
            `SELECT id, kode FROM public.jurusan WHERE sekolah_id = $1::uuid`,
            [sekolahId]
          );

          const jurusanByKode = new Map<string, string>();
          for (const j of jurusanList) {
            jurusanByKode.set(String(j.kode).trim().toUpperCase(), String(j.id));
          }

          // 2. Backfill / migrasikan baris `kelas` lama yang belum memiliki `jurusan_id`
          const { rows: unlinkedKelas } = await pool.query<{
            id: string;
            nama_kelas: string;
          }>(
            `SELECT id, nama_kelas
             FROM public.kelas
             WHERE sekolah_id = $1::uuid AND jurusan_id IS NULL`,
            [sekolahId]
          );

          for (const k of unlinkedKelas) {
            const rawName = String(k.nama_kelas || "").trim();
            const upper = rawName.toUpperCase();

            // Kasus A: legacy bare jurusan (mis. "TKR", "RPL", "ANIMASI")
            const exactJurusanId = jurusanByKode.get(upper);
            if (exactJurusanId) {
              const targetName = formatNamaKelas(10, upper, "");
              // Cek apakah "X TKR" sudah ada agar tidak duplikat
              const { rows: dup } = await pool.query(
                `SELECT id FROM public.kelas
                 WHERE sekolah_id = $1::uuid AND upper(trim(nama_kelas)) = upper($2) AND id <> $3::uuid
                 LIMIT 1`,
                [sekolahId, targetName, k.id]
              );
              if (dup.length === 0) {
                await pool.query(
                  `UPDATE public.kelas
                   SET nama_kelas = $1, jurusan_id = $2::uuid, tingkat = 10, kode_paralel = ''
                   WHERE id = $3::uuid`,
                  [targetName, exactJurusanId, k.id]
                );
              } else {
                await pool.query(
                  `UPDATE public.kelas
                   SET jurusan_id = $1::uuid, tingkat = 10
                   WHERE id = $2::uuid`,
                  [exactJurusanId, k.id]
                );
              }
              continue;
            }

            // Kasus B: format sudah "X TKR", "XI TKR A", "10 RPL 1", dll.
            const match = upper.match(
              /^(XII|XI|X|12|11|10)\s+([A-Z0-9_-]+)(?:\s+([A-Z0-9]+))?$/
            );
            if (match) {
              const tingkat = parseTingkatFromNamaKelas(match[1]);
              const kode = match[2];
              const paralel = match[3] || "";
              let jId = jurusanByKode.get(kode);
              if (!jId) {
                const { rows: insertedJ } = await pool.query<{ id: string }>(
                  `INSERT INTO public.jurusan (sekolah_id, kode, nama_lengkap, urutan, aktif)
                   VALUES ($1::uuid, $2, $2, 100, true)
                   ON CONFLICT (sekolah_id, kode) DO UPDATE SET kode = EXCLUDED.kode
                   RETURNING id`,
                  [sekolahId, kode]
                );
                jId = insertedJ[0]?.id;
                if (jId) jurusanByKode.set(kode, jId);
              }
              if (jId) {
                await pool.query(
                  `UPDATE public.kelas
                   SET jurusan_id = $1::uuid, tingkat = $2, kode_paralel = $3
                   WHERE id = $4::uuid`,
                  [jId, tingkat, paralel, k.id]
                );
              }
            }
          }

          // 3. One-time seed tingkat X, XI, XII untuk sekolah yang belum memiliki kelas tingkat 11 & 12
          const { rows: upperGradesCount } = await pool.query<{ total: number }>(
            `SELECT COUNT(*)::int AS total
             FROM public.kelas
             WHERE sekolah_id = $1::uuid AND tingkat IN (11, 12)`,
            [sekolahId]
          );

          if (Number(upperGradesCount[0]?.total || 0) === 0 && jurusanList.length > 0) {
            for (const j of jurusanList) {
              for (const tingkat of [10, 11, 12] as const) {
                const { rows: exists } = await pool.query(
                  `SELECT 1 FROM public.kelas
                   WHERE sekolah_id = $1::uuid AND jurusan_id = $2::uuid AND tingkat = $3
                   LIMIT 1`,
                  [sekolahId, j.id, tingkat]
                );
                if (exists.length === 0) {
                  const namaKelas = formatNamaKelas(tingkat, j.kode, "");
                  await pool.query(
                    `INSERT INTO public.kelas (sekolah_id, nama_kelas, jurusan_id, tingkat, kode_paralel)
                     VALUES ($1::uuid, $2, $3::uuid, $4, '')`,
                    [sekolahId, namaKelas, j.id, tingkat]
                  );
                }
              }
            }
          }
        }
      } catch (err) {
        console.warn("[JURUSAN & KELAS SCHEMA ENSURE WARNING]", err);
        jurusanSchemaPromise = null;
      }
    })();
  }
  return jurusanSchemaPromise;
}
