import { getDbPool } from "@/lib/db";

let schemaEnsuredPromise: Promise<void> | null = null;

/**
 * Memastikan kolom periode tahun ajaran pada `public.jadwal_kelas`,
 * kolom audit pembaru pada `public.presensi`, serta tabel `public.ruangan`
 * dan `public.kategori_agenda` sudah tersedia di database.
 */
export function ensureJadwalAndPresensiSchema(): Promise<void> {
  if (!schemaEnsuredPromise) {
    schemaEnsuredPromise = (async () => {
      try {
        const pool = getDbPool();
        await pool.query(`
          ALTER TABLE public.jadwal_kelas
            ADD COLUMN IF NOT EXISTS tahun_ajaran TEXT NOT NULL DEFAULT '2026/2027',
            ADD COLUMN IF NOT EXISTS periode_mulai DATE NOT NULL DEFAULT '2026-07-01',
            ADD COLUMN IF NOT EXISTS periode_selesai DATE NOT NULL DEFAULT '2027-06-30',
            ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
        `);
        await pool.query(`
          ALTER TABLE public.presensi
            ADD COLUMN IF NOT EXISTS diperbarui_oleh UUID REFERENCES public.profil(id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS diperbarui_oleh_nama TEXT;
        `);
        await pool.query(`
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
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS public.kategori_agenda (
            id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            slug        TEXT NOT NULL UNIQUE,
            nama        TEXT NOT NULL,
            dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
          );
        `);
        await pool.query(`
          INSERT INTO public.kategori_agenda (slug, nama)
          VALUES
            ('agenda', 'Agenda Umum / Event Sekolah'),
            ('tugas', 'Tugas / Pembinaan'),
            ('ujian', 'Ujian / Ulangan'),
            ('rapat', 'Rapat & Koordinasi'),
            ('ekstrakurikuler', 'Ekstrakurikuler')
          ON CONFLICT (slug) DO NOTHING;
        `);

        // Seed ruangan awal jika tabel ruangan masih benar-benar kosong
        const { rows: roomCountRows } = await pool.query(
          `SELECT COUNT(*)::int AS total FROM public.ruangan`
        );
        if (Number(roomCountRows[0]?.total || 0) === 0) {
          const { rows: sekRows } = await pool.query(
            `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1`
          );
          const sekId = sekRows[0]?.id || null;
          await pool.query(
            `INSERT INTO public.ruangan (sekolah_id, nama_ruangan, kode_ruangan, gedung, kapasitas, fasilitas, status)
             VALUES
               ($1::uuid, 'Ruang RPL', 'R-RPL', 'Gedung A', 36, 'Proyektor, AC, 36 Kursi', 'aktif'),
               ($1::uuid, 'Ruang TKR', 'R-TKR', 'Gedung B', 36, 'Papan Tulis, Kipas', 'aktif'),
               ($1::uuid, 'Ruang TSM', 'R-TSM', 'Gedung B', 36, 'Papan Tulis, Kipas', 'aktif'),
               ($1::uuid, 'Ruang DPIB', 'R-DPIB', 'Gedung A', 36, 'Meja Gambar, Proyektor', 'aktif'),
               ($1::uuid, 'Lab Animasi', 'LAB-ANM', 'Gedung C', 32, '32 PC Grafis, AC, Proyektor', 'aktif'),
               ($1::uuid, 'Ruang PBS', 'R-PBS', 'Gedung A', 36, 'Proyektor, AC', 'aktif'),
               ($1::uuid, 'Lab Komputer', 'LAB-KOM', 'Gedung C', 40, '40 PC, AC, Smart TV', 'aktif'),
               ($1::uuid, 'Aula Sekolah', 'AULA-01', 'Gedung Utama', 200, 'Sound System, Proyektor Besar', 'aktif')`,
            [sekId]
          );
        }
      } catch (err) {
        console.warn("[JADWAL SCHEMA ENSURE WARNING]", err);
        schemaEnsuredPromise = null;
      }
    })();
  }
  return schemaEnsuredPromise;
}
