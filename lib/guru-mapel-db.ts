import { getDbPool } from "@/lib/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDeletedClassIds, type SharedClassRecord } from "@/lib/shared-classes";
import type { StudentClassSnapshot } from "@/lib/student-enrollments";

const LEGACY_SEED_CODES = new Set(["mtk-8", "eng-8", "ind-8", "ipa-8", "mat-8"]);

function isLegacySeedClass(row: any): boolean {
  const code = String(row.kode_mapel || row.subjectCode || "").trim().toLowerCase();
  const name = String(row.nama_tampilan || row.nama_mapel || row.name || "").trim().toLowerCase();
  if (LEGACY_SEED_CODES.has(code)) return true;
  if (name.includes("(kelas 8)") || name.includes("kelas 8")) return true;
  if (!row.guru_id && !row.guruId) return true;
  return false;
}

export interface GuruMapelRecord extends SharedClassRecord {
  dbId: string;
  guruId?: string | null;
  foto_guru?: string;
  clientKey?: string | null;
  isArchived?: boolean;
  dueSoonDate?: string | null;
  isScheduled?: boolean;
  tingkat?: 10 | 11 | 12;
  jurusanKode?: string;
}

let guruMapelSchemaEnsured = false;

export async function ensureGuruMapelTingkatColumns(): Promise<void> {
  if (guruMapelSchemaEnsured) return;
  try {
    const pool = getDbPool();
    await pool.query(`
      ALTER TABLE public.kelas_aktif_mapel
        ADD COLUMN IF NOT EXISTS tingkat INT DEFAULT 10,
        ADD COLUMN IF NOT EXISTS jurusan_kode TEXT DEFAULT 'SEMUA';
    `);
    try {
      await pool.query(`
        ALTER TABLE public.kelas_aktif_mapel
          DROP CONSTRAINT IF EXISTS kelas_aktif_mapel_nama_mapel_key;
        DROP INDEX IF EXISTS public.kelas_aktif_mapel_nama_mapel_key;
      `);
    } catch {}
    // Bersihkan seed legacy Kelas 8 (MTK-8, ENG-8, IND-8, IPA-8) yang tidak punya guru_id
    try {
      await pool.query(`
        DELETE FROM public.kelas_aktif_mapel
        WHERE guru_id IS NULL
           OR LOWER(COALESCE(kode_mapel, '')) IN ('mtk-8', 'eng-8', 'ind-8', 'ipa-8', 'mat-8')
           OR LOWER(COALESCE(nama_tampilan, nama_mapel, '')) LIKE '%kelas 8%'
      `);
    } catch {}
    guruMapelSchemaEnsured = true;
  } catch (err) {
    console.warn("[GURU MAPEL DB] Gagal memastikan kolom tingkat/jurusan_kode:", err);
  }
}

const DEFAULT_SEKOLAH_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeBannerPattern(
  raw?: string | null
): "matematika" | "science" | "tech" | "book" | "globe" | "social" | "civics" | "art" {
  const val = (raw || "").toLowerCase();
  if (val === "science" || val === "ipa") return "science";
  if (val === "tech" || val === "coding" || val === "informatika") return "tech";
  if (val === "book" || val === "literature") return "book";
  if (val === "globe" || val === "english") return "globe";
  if (val === "social") return "social";
  if (val === "civics") return "civics";
  if (val === "art") return "art";
  return "matematika";
}

export function mapDbRowToGuruMapel(row: any): GuruMapelRecord {
  const canonicalId = (row.client_key && String(row.client_key).trim()) || String(row.id);
  const displayName =
    (row.nama_tampilan && String(row.nama_tampilan).trim()) ||
    String(row.nama_mapel || "Mata Pelajaran");
  const mapelName = String(row.nama_mapel || displayName);
  const code = String(row.kode_mapel || "").trim();
  const themeColor = String(row.theme_color || "#1967D2");
  const bgGradient = String(row.bg_gradient || "from-blue-700 via-indigo-700 to-slate-900");
  const bannerPhotoUrl = String(row.banner_photo_url || "");
  const bannerType: "illustration" | "photo" =
    row.banner_type === "photo" && bannerPhotoUrl ? "photo" : "illustration";
  const bannerIllustration = String(row.banner_illustration || "math");
  const room = String(row.room || "Ruang Kelas");
  const section = String(row.section || "Kurikulum Merdeka");
  const teacherName = String(
    row.resolved_guru_nama || row.guru_pengampu || "Guru Pengampu"
  ).trim();
  const teacherPhoto = row.resolved_guru_foto
    ? String(row.resolved_guru_foto).trim()
    : "/images/foto-guru.jpg";

  const rawTingkat = Number(row.tingkat);
  const tingkat: 10 | 11 | 12 =
    rawTingkat === 11 ? 11 : rawTingkat === 12 ? 12 : 10;
  const jurusanKode = String(row.jurusan_kode || "SEMUA").trim().toUpperCase() || "SEMUA";

  return {
    id: canonicalId,
    dbId: String(row.id),
    guruId: row.guru_id ? String(row.guru_id) : null,
    clientKey: row.client_key ? String(row.client_key) : null,
    name: displayName,
    nama_kelas: displayName,
    mapel: mapelName,
    mata_pelajaran: mapelName,
    section,
    room,
    ruang: room,
    subjectCode: code,
    kode_kelas: code,
    themeColor,
    banner_color: themeColor,
    bgGradient,
    bannerType,
    bannerIllustration,
    banner_pattern: normalizeBannerPattern(bannerIllustration),
    bannerPhotoUrl,
    teacherName,
    nama_guru: teacherName,
    foto_guru: teacherPhoto,
    studentCount: Number(row.student_count ?? 0),
    description:
      row.deskripsi ||
      `Mata pelajaran aktif berbasis AI Sokratik untuk materi ${mapelName}.`,
    isArchived: Boolean(row.is_archived),
    dueSoonDate: row.due_soon_date ? String(row.due_soon_date) : null,
    isScheduled: Boolean(row.due_soon_date),
    tingkat,
    jurusanKode,
  };
}

export function mapelRecordToStudentSnapshot(cls: GuruMapelRecord): StudentClassSnapshot {
  return {
    id: cls.id,
    nama_kelas: cls.nama_kelas || cls.name,
    nama_guru: cls.nama_guru || cls.teacherName || "Guru Pengampu",
    foto_guru: cls.foto_guru || "/images/foto-guru.jpg",
    mata_pelajaran: cls.mata_pelajaran || cls.mapel,
    ruang: cls.ruang || cls.room || "Ruang Kelas",
    kode_kelas: cls.kode_kelas || cls.subjectCode,
    banner_color: cls.banner_color || cls.themeColor || "#1967D2",
    banner_pattern: normalizeBannerPattern(cls.banner_pattern || cls.bannerIllustration),
    bgGradient: cls.bgGradient || "from-blue-700 via-indigo-700 to-slate-900",
    bannerType: cls.bannerPhotoUrl ? "photo" : cls.bannerType || "illustration",
    bannerPhotoUrl: cls.bannerPhotoUrl || "",
    description: cls.description || `Mata pelajaran ${cls.nama_kelas || cls.name}`,
  };
}

export async function getDefaultSekolahId(): Promise<string> {
  try {
    const pool = getDbPool();
    const { rows } = await pool.query("SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1");
    if (rows[0]?.id) return String(rows[0].id);
  } catch (err) {
    console.warn("[GURU MAPEL DB] Gagal membaca sekolah default:", err);
  }
  return DEFAULT_SEKOLAH_ID;
}

export async function getMapelsByTeacherFromDb(guruId: string): Promise<{
  activeClasses: GuruMapelRecord[];
  archivedClasses: GuruMapelRecord[];
  archivedClassIds: string[];
  allClasses: GuruMapelRecord[];
}> {
  if (!guruId) {
    return { activeClasses: [], archivedClasses: [], archivedClassIds: [], allClasses: [] };
  }

  await ensureGuruMapelTingkatColumns();
  const pool = getDbPool();
  const { rows } = await pool.query(
    `SELECT
       km.*,
       COALESCE(NULLIF(TRIM(gp.nama_lengkap), ''), NULLIF(TRIM(km.guru_pengampu), ''), 'Guru Pengampu') AS resolved_guru_nama,
       gp.foto_url AS resolved_guru_foto,
       COALESCE(COUNT(am.id), 0)::int AS student_count
     FROM public.kelas_aktif_mapel km
     LEFT JOIN public.profil gp ON gp.id = km.guru_id
     LEFT JOIN public.anggota_mapel am ON am.mapel_id = km.id
     WHERE km.guru_id = $1::uuid
       AND COALESCE(km.is_active, true) = true
     GROUP BY km.id, gp.nama_lengkap, gp.foto_url
     ORDER BY km.urutan ASC NULLS LAST, km.dibuat_pada DESC`,
    [guruId]
  );

  const allClasses = rows.map(mapDbRowToGuruMapel);
  const activeClasses = allClasses.filter((c) => !c.isArchived);
  const archivedClasses = allClasses.filter((c) => c.isArchived);
  const archivedClassIds = archivedClasses.map((c) => c.id);

  return { activeClasses, archivedClasses, archivedClassIds, allClasses };
}

export async function getAllActiveMapelsFromDb(): Promise<GuruMapelRecord[]> {
  const deletedSet = new Set(getDeletedClassIds().map((s) => s.toLowerCase().trim()));
  const filterValid = (items: GuruMapelRecord[]) =>
    items.filter((c) => {
      if (isLegacySeedClass(c)) return false;
      const keys = [c.id, c.dbId, c.subjectCode, c.kode_kelas]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase().trim());
      if (keys.some((k) => deletedSet.has(k))) return false;
      return true;
    });

  try {
    await ensureGuruMapelTingkatColumns();
    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT
         km.*,
         COALESCE(NULLIF(TRIM(gp.nama_lengkap), ''), NULLIF(TRIM(km.guru_pengampu), ''), 'Guru Pengampu') AS resolved_guru_nama,
         gp.foto_url AS resolved_guru_foto,
         COALESCE(COUNT(am.id), 0)::int AS student_count
       FROM public.kelas_aktif_mapel km
       LEFT JOIN public.profil gp ON gp.id = km.guru_id
       LEFT JOIN public.anggota_mapel am ON am.mapel_id = km.id
       WHERE COALESCE(km.is_active, true) = true
         AND COALESCE(km.is_archived, false) = false
         AND km.guru_id IS NOT NULL
       GROUP BY km.id, gp.nama_lengkap, gp.foto_url
       ORDER BY km.urutan ASC NULLS LAST, km.dibuat_pada DESC`
    );
    return filterValid(rows.map(mapDbRowToGuruMapel));
  } catch (pgErr) {
    console.warn("[GURU MAPEL DB] PG fallback to Supabase REST for getAllActiveMapelsFromDb:", pgErr);
    try {
      const adminDb = createAdminClient();
      const { data: rows } = await adminDb
        .from("kelas_aktif_mapel")
        .select("*")
        .order("dibuat_pada", { ascending: false });

      const activeRows = (rows || []).filter(
        (r: any) =>
          r.is_active !== false &&
          r.is_archived !== true &&
          !isLegacySeedClass(r)
      );

      const guruIds = Array.from(
        new Set(activeRows.map((r: any) => r.guru_id).filter(Boolean))
      );
      const mapelIds = activeRows.map((r: any) => r.id).filter(Boolean);

      const guruMap = new Map<string, { nama: string; foto: string | null }>();
      if (guruIds.length > 0) {
        const { data: gRows } = await adminDb
          .from("profil")
          .select("id, nama_lengkap, foto_url")
          .in("id", guruIds);
        (gRows || []).forEach((g: any) => {
          guruMap.set(String(g.id), {
            nama: String(g.nama_lengkap || "").trim(),
            foto: g.foto_url || null,
          });
        });
      }

      const countMap = new Map<string, number>();
      if (mapelIds.length > 0) {
        const { data: amRows } = await adminDb
          .from("anggota_mapel")
          .select("mapel_id")
          .in("mapel_id", mapelIds);
        (amRows || []).forEach((a: any) => {
          const mid = String(a.mapel_id);
          countMap.set(mid, (countMap.get(mid) || 0) + 1);
        });
      }

      return filterValid(
        activeRows.map((r: any) => {
          const g = r.guru_id ? guruMap.get(String(r.guru_id)) : null;
          return mapDbRowToGuruMapel({
            ...r,
            resolved_guru_nama: g?.nama || r.guru_pengampu || "Guru Pengampu",
            resolved_guru_foto: g?.foto || null,
            student_count: countMap.get(String(r.id)) || 0,
          });
        })
      );
    } catch (restErr) {
      console.error("[GURU MAPEL DB] REST fallback gagal:", restErr);
      return [];
    }
  }
}

export async function getAllArchivedMapelsFromDb(): Promise<GuruMapelRecord[]> {
  try {
    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT
         km.*,
         COALESCE(NULLIF(TRIM(gp.nama_lengkap), ''), NULLIF(TRIM(km.guru_pengampu), ''), 'Guru Pengampu') AS resolved_guru_nama,
         gp.foto_url AS resolved_guru_foto,
         0::int AS student_count
       FROM public.kelas_aktif_mapel km
       LEFT JOIN public.profil gp ON gp.id = km.guru_id
       WHERE COALESCE(km.is_archived, false) = true
       ORDER BY km.diperbarui_pada DESC NULLS LAST`
    );
    return rows.map(mapDbRowToGuruMapel);
  } catch {
    try {
      const adminDb = createAdminClient();
      const { data: rows } = await adminDb
        .from("kelas_aktif_mapel")
        .select("*")
        .eq("is_archived", true);
      return (rows || []).map((r: any) =>
        mapDbRowToGuruMapel({
          ...r,
          resolved_guru_nama: r.guru_pengampu || "Guru Pengampu",
          student_count: 0,
        })
      );
    } catch {
      return [];
    }
  }
}

export async function findMapelByCodeExactFromDb(code: string): Promise<GuruMapelRecord | null> {
  if (!code || !code.trim()) return null;
  const pool = getDbPool();
  const { rows } = await pool.query(
    `SELECT
       km.*,
       COALESCE(NULLIF(TRIM(gp.nama_lengkap), ''), NULLIF(TRIM(km.guru_pengampu), ''), 'Guru Pengampu') AS resolved_guru_nama,
       gp.foto_url AS resolved_guru_foto,
       COALESCE(COUNT(am.id), 0)::int AS student_count
     FROM public.kelas_aktif_mapel km
     LEFT JOIN public.profil gp ON gp.id = km.guru_id
     LEFT JOIN public.anggota_mapel am ON am.mapel_id = km.id
     WHERE LOWER(TRIM(COALESCE(km.kode_mapel, ''))) = LOWER(TRIM($1))
       AND COALESCE(km.is_active, true) = true
     GROUP BY km.id, gp.nama_lengkap, gp.foto_url
     LIMIT 1`,
    [code.trim()]
  );
  if (!rows[0]) return null;
  return mapDbRowToGuruMapel(rows[0]);
}

export async function listAllActiveGuruMapelsFromDb(options?: {
  sekolahId?: string | null;
  includeArchived?: boolean;
}): Promise<GuruMapelRecord[]> {
  await ensureGuruMapelTingkatColumns();
  const pool = getDbPool();
  const includeArchived = Boolean(options?.includeArchived);
  const { rows } = await pool.query(
    `SELECT
       km.*,
       COALESCE(NULLIF(TRIM(gp.nama_lengkap), ''), NULLIF(TRIM(km.guru_pengampu), ''), 'Guru Pengampu') AS resolved_guru_nama,
       gp.foto_url AS resolved_guru_foto,
       COALESCE(COUNT(am.id), 0)::int AS student_count
     FROM public.kelas_aktif_mapel km
     LEFT JOIN public.profil gp ON gp.id = km.guru_id
     LEFT JOIN public.anggota_mapel am ON am.mapel_id = km.id
     WHERE COALESCE(km.is_active, true) = true
       ${includeArchived ? "" : "AND COALESCE(km.is_archived, false) = false"}
       AND ($1::uuid IS NULL OR km.sekolah_id IS NULL OR km.sekolah_id = $1::uuid)
     GROUP BY km.id, gp.nama_lengkap, gp.foto_url
     ORDER BY km.tingkat ASC NULLS LAST, km.dibuat_pada DESC`,
    [options?.sekolahId || null]
  );
  return rows.map(mapDbRowToGuruMapel);
}

export async function createOrUpdateGuruMapelInDb(params: {
  guruId: string;
  guruName: string;
  sekolahId?: string | null;
  payload: Partial<SharedClassRecord> & {
    dueSoonDate?: string | null;
    clientKey?: string | null;
    tingkat?: number | null;
    jurusanKode?: string | null;
  };
}): Promise<GuruMapelRecord> {
  await ensureGuruMapelTingkatColumns();
  const { guruId, guruName, payload } = params;
  const pool = getDbPool();
  const sekolahId = params.sekolahId || (await getDefaultSekolahId());

  const code = String(payload.subjectCode || payload.kode_kelas || "").trim().toLowerCase();
  if (!code) {
    throw new Error("Kode/token mapel wajib diisi.");
  }

  const mapelName = String(
    payload.mapel || payload.mata_pelajaran || payload.name || payload.nama_kelas || "Mata Pelajaran"
  ).trim();
  const displayName = String(payload.name || payload.nama_kelas || mapelName).trim();
  const clientKey = payload.clientKey || payload.id || null;

  // Cek apakah guru ini mengedit mapel yang sudah ada
  let existingRow: any = null;
  if (clientKey) {
    const cond = UUID_RE.test(clientKey)
      ? "guru_id = $1::uuid AND (id = $2::uuid OR LOWER(client_key) = LOWER($2))"
      : "guru_id = $1::uuid AND LOWER(client_key) = LOWER($2)";
    const { rows } = await pool.query(
      `SELECT * FROM public.kelas_aktif_mapel WHERE ${cond} LIMIT 1`,
      [guruId, clientKey]
    );
    existingRow = rows[0] || null;
  }

  // Pastikan kode_mapel belum dipakai oleh mapel lain yang berbeda
  const { rows: duplicateCodeRows } = await pool.query(
    `SELECT id FROM public.kelas_aktif_mapel
     WHERE LOWER(TRIM(COALESCE(kode_mapel, ''))) = LOWER(TRIM($1))
       AND ($2::uuid IS NULL OR id <> $2::uuid)
     LIMIT 1`,
    [code, existingRow?.id || null]
  );
  if (duplicateCodeRows.length > 0) {
    const err: any = new Error(
      `Token mapel "${code}" sudah digunakan. Silakan acak ulang atau gunakan kode lain.`
    );
    err.status = 409;
    throw err;
  }

  const section = String(payload.section || "Kurikulum Merdeka").trim();
  const room = String(payload.room || payload.ruang || "Ruang Kelas").trim();
  const themeColor = String(payload.themeColor || payload.banner_color || "#1967D2").trim();
  const bgGradient = String(
    payload.bgGradient || "from-blue-700 via-indigo-700 to-slate-900"
  ).trim();
  const bannerPhotoUrl = String(payload.bannerPhotoUrl || "").trim();
  const bannerType = bannerPhotoUrl || payload.bannerType === "photo" ? "photo" : "illustration";
  const bannerIllustration = String(payload.bannerIllustration || "math").trim();
  const description = String(
    payload.description || `Mata pelajaran aktif berbasis AI Sokratik untuk materi ${mapelName}.`
  ).trim();
  const dueSoonDate = payload.dueSoonDate ? String(payload.dueSoonDate) : null;
  const rawTingkat = Number(payload.tingkat);
  const tingkat: 10 | 11 | 12 =
    rawTingkat === 11 ? 11 : rawTingkat === 12 ? 12 : 10;
  const jurusanKode =
    String(payload.jurusanKode || "SEMUA").trim().toUpperCase() || "SEMUA";

  if (existingRow) {
    const { rows } = await pool.query(
      `UPDATE public.kelas_aktif_mapel
       SET
         nama_mapel = $2,
         nama_tampilan = $3,
         kode_mapel = $4,
         guru_pengampu = $5,
         deskripsi = $6,
         section = $7,
         room = $8,
         theme_color = $9,
         bg_gradient = $10,
         banner_type = $11,
         banner_illustration = $12,
         banner_photo_url = $13,
         due_soon_date = $14,
         tingkat = $15,
         jurusan_kode = $16,
         is_active = true,
         is_archived = false,
         diperbarui_pada = now()
       WHERE id = $1::uuid
       RETURNING *, 0::int AS student_count`,
      [
        existingRow.id,
        mapelName,
        displayName,
        code,
        guruName,
        description,
        section,
        room,
        themeColor,
        bgGradient,
        bannerType,
        bannerIllustration,
        bannerPhotoUrl,
        dueSoonDate,
        tingkat,
        jurusanKode,
      ]
    );
    return mapDbRowToGuruMapel(rows[0]);
  }

  const { rows: maxOrderRows } = await pool.query(
    `SELECT COALESCE(MAX(urutan), 0)::int AS max_urutan FROM public.kelas_aktif_mapel`
  );
  const nextUrutan = Number(maxOrderRows[0]?.max_urutan || 0) + 1;

  const insertSql = `INSERT INTO public.kelas_aktif_mapel (
       sekolah_id,
       guru_id,
       nama_mapel,
       nama_tampilan,
       kode_mapel,
       guru_pengampu,
       is_active,
       deskripsi,
       urutan,
       section,
       room,
       theme_color,
       bg_gradient,
       banner_type,
       banner_illustration,
       banner_photo_url,
       due_soon_date,
       is_archived,
       client_key,
       tingkat,
       jurusan_kode
     ) VALUES (
       $1::uuid, $2::uuid, $3, $4, $5, $6, true, $7, $8,
       $9, $10, $11, $12, $13, $14, $15, $16, false, $17, $18, $19
     )
     RETURNING *, 0::int AS student_count`;
  const insertValues = [
    sekolahId,
    guruId,
    mapelName,
    displayName,
    code,
    guruName,
    description,
    nextUrutan,
    section,
    room,
    themeColor,
    bgGradient,
    bannerType,
    bannerIllustration,
    bannerPhotoUrl,
    dueSoonDate,
    clientKey,
    tingkat,
    jurusanKode,
  ];

  let insertedRows: any[];
  try {
    const res = await pool.query(insertSql, insertValues);
    insertedRows = res.rows;
  } catch (err: any) {
    if (
      err?.code === "23505" &&
      String(err?.constraint || err?.message || "").includes("nama_mapel")
    ) {
      await pool.query(`
        ALTER TABLE public.kelas_aktif_mapel
          DROP CONSTRAINT IF EXISTS kelas_aktif_mapel_nama_mapel_key;
        DROP INDEX IF EXISTS public.kelas_aktif_mapel_nama_mapel_key;
      `);
      const retryRes = await pool.query(insertSql, insertValues);
      insertedRows = retryRes.rows;
    } else {
      throw err;
    }
  }

  return mapDbRowToGuruMapel(insertedRows[0]);
}

function buildIdentifierClause(identifier: string, paramIndex = 2): { clause: string; params: any[] } {
  const clean = identifier.trim();
  if (UUID_RE.test(clean)) {
    return {
      clause: `(id = $${paramIndex}::uuid OR LOWER(COALESCE(client_key, '')) = LOWER($${paramIndex}) OR LOWER(COALESCE(kode_mapel, '')) = LOWER($${paramIndex}))`,
      params: [clean],
    };
  }
  return {
    clause: `(LOWER(COALESCE(client_key, '')) = LOWER($${paramIndex}) OR LOWER(COALESCE(kode_mapel, '')) = LOWER($${paramIndex}))`,
    params: [clean],
  };
}

export async function updateGuruMapelInDb(params: {
  guruId: string;
  allowAdmin?: boolean;
  classId: string;
  patch: Partial<SharedClassRecord> & { dueSoonDate?: string | null };
}): Promise<GuruMapelRecord | null> {
  const { guruId, allowAdmin = false, classId, patch } = params;
  if (!classId) return null;
  const pool = getDbPool();
  const idMatch = buildIdentifierClause(classId, 2);

  const { rows: foundRows } = await pool.query(
    `SELECT * FROM public.kelas_aktif_mapel
     WHERE (guru_id = $1::uuid OR $3::boolean = true) AND ${idMatch.clause}
     LIMIT 1`,
    [guruId, ...idMatch.params, allowAdmin]
  );
  const existing = foundRows[0];
  if (!existing) return null;

  const bannerPhotoUrl =
    patch.bannerPhotoUrl !== undefined
      ? String(patch.bannerPhotoUrl || "")
      : String(existing.banner_photo_url || "");
  const bannerType =
    patch.bannerType ||
    (bannerPhotoUrl ? "photo" : existing.banner_type || "illustration");

  const { rows: updatedRows } = await pool.query(
    `UPDATE public.kelas_aktif_mapel
     SET
       nama_mapel = COALESCE($2, nama_mapel),
       nama_tampilan = COALESCE($3, nama_tampilan),
       section = COALESCE($4, section),
       room = COALESCE($5, room),
       theme_color = COALESCE($6, theme_color),
       bg_gradient = COALESCE($7, bg_gradient),
       banner_type = $8,
       banner_illustration = COALESCE($9, banner_illustration),
       banner_photo_url = $10,
       deskripsi = COALESCE($11, deskripsi),
       diperbarui_pada = now()
     WHERE id = $1::uuid
     RETURNING *, (SELECT COUNT(*)::int FROM public.anggota_mapel WHERE mapel_id = $1::uuid) AS student_count`,
    [
      existing.id,
      patch.mapel || patch.mata_pelajaran || null,
      patch.name || patch.nama_kelas || null,
      patch.section || null,
      patch.room || patch.ruang || null,
      patch.themeColor || patch.banner_color || null,
      patch.bgGradient || null,
      bannerType,
      patch.bannerIllustration || null,
      bannerPhotoUrl,
      patch.description || null,
    ]
  );
  return updatedRows[0] ? mapDbRowToGuruMapel(updatedRows[0]) : null;
}

export async function setGuruMapelArchivedInDb(params: {
  guruId: string;
  allowAdmin?: boolean;
  classIdOrCode: string;
  isArchived: boolean;
}): Promise<GuruMapelRecord | null> {
  const { guruId, allowAdmin = false, classIdOrCode, isArchived } = params;
  if (!classIdOrCode) return null;
  const pool = getDbPool();
  const idMatch = buildIdentifierClause(classIdOrCode, 2);

  const { rows } = await pool.query(
    `UPDATE public.kelas_aktif_mapel
     SET is_archived = $4, diperbarui_pada = now()
     WHERE (guru_id = $1::uuid OR $3::boolean = true) AND ${idMatch.clause}
     RETURNING *, 0::int AS student_count`,
    [guruId, ...idMatch.params, allowAdmin, isArchived]
  );

  return rows[0] ? mapDbRowToGuruMapel(rows[0]) : null;
}

export async function deleteGuruMapelInDb(params: {
  guruId: string;
  allowAdmin?: boolean;
  classIdOrCode: string;
}): Promise<GuruMapelRecord | null> {
  const { guruId, allowAdmin = false, classIdOrCode } = params;
  if (!classIdOrCode) return null;
  const clean = classIdOrCode.trim();

  try {
    const pool = getDbPool();
    const idMatch = buildIdentifierClause(clean, 2);

    const { rows } = await pool.query(
      `DELETE FROM public.kelas_aktif_mapel
       WHERE (guru_id = $1::uuid OR $3::boolean = true) AND ${idMatch.clause}
       RETURNING *, 0::int AS student_count`,
      [guruId, ...idMatch.params, allowAdmin]
    );

    return rows[0] ? mapDbRowToGuruMapel(rows[0]) : null;
  } catch (pgErr) {
    console.warn("[GURU MAPEL DB] PG fallback to REST for deleteGuruMapelInDb:", pgErr);
    try {
      const adminDb = createAdminClient();
      const { data: allRows } = await adminDb
        .from("kelas_aktif_mapel")
        .select("*");
      const target = (allRows || []).find((r: any) => {
        const ownerOk = allowAdmin || String(r.guru_id || "") === guruId;
        if (!ownerOk) return false;
        return (
          String(r.id) === clean ||
          String(r.client_key || "").toLowerCase() === clean.toLowerCase() ||
          String(r.kode_mapel || "").toLowerCase() === clean.toLowerCase()
        );
      });
      if (!target) return null;
      await adminDb.from("kelas_aktif_mapel").delete().eq("id", target.id);
      return mapDbRowToGuruMapel({ ...target, student_count: 0 });
    } catch {
      return null;
    }
  }
}

export async function enrollStudentInMapelDb(siswaId: string, mapelDbId: string): Promise<void> {
  if (!siswaId || !mapelDbId || !UUID_RE.test(mapelDbId)) return;
  try {
    const pool = getDbPool();
    await pool.query(
      `INSERT INTO public.anggota_mapel (mapel_id, siswa_id)
       VALUES ($1::uuid, $2::uuid)
       ON CONFLICT (mapel_id, siswa_id) DO NOTHING`,
      [mapelDbId, siswaId]
    );
  } catch (err) {
    console.warn("[GURU MAPEL DB] Gagal insert anggota_mapel:", err);
  }
}

export async function removeStudentEnrollmentByClassDb(
  siswaId: string,
  classIdOrCode: string
): Promise<void> {
  if (!siswaId || !classIdOrCode) return;
  try {
    const pool = getDbPool();
    const clean = classIdOrCode.trim();
    if (UUID_RE.test(clean)) {
      await pool.query(
        `DELETE FROM public.anggota_mapel am
         USING public.kelas_aktif_mapel km
         WHERE am.mapel_id = km.id
           AND am.siswa_id = $1::uuid
           AND (km.id = $2::uuid OR LOWER(COALESCE(km.client_key, '')) = LOWER($2) OR LOWER(COALESCE(km.kode_mapel, '')) = LOWER($2))`,
        [siswaId, clean]
      );
    } else {
      await pool.query(
        `DELETE FROM public.anggota_mapel am
         USING public.kelas_aktif_mapel km
         WHERE am.mapel_id = km.id
           AND am.siswa_id = $1::uuid
           AND (LOWER(COALESCE(km.client_key, '')) = LOWER($2) OR LOWER(COALESCE(km.kode_mapel, '')) = LOWER($2))`,
        [siswaId, clean]
      );
    }
  } catch (err) {
    console.warn("[GURU MAPEL DB] Gagal hapus anggota_mapel:", err);
  }
}

export async function getStudentJoinedClassesFromDb(
  siswaId: string
): Promise<StudentClassSnapshot[]> {
  if (!siswaId) return [];
  try {
    await ensureGuruMapelTingkatColumns();
    const pool = getDbPool();

    // 1. Baca tingkat & jurusan siswa dari anggota_kelas -> kelas -> jurusan
    let studentTingkat: number | null = null;
    let studentJurusanKode = "";
    try {
      const { rows: rombelRows } = await pool.query(
        `SELECT k.nama_kelas, k.tingkat, COALESCE(j.kode, '') AS jurusan_kode
         FROM public.anggota_kelas ak
         JOIN public.kelas k ON k.id = ak.kelas_id
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         WHERE ak.siswa_id = $1::uuid
         ORDER BY ak.dibuat_pada DESC
         LIMIT 1`,
        [siswaId]
      );
      if (rombelRows[0]) {
        const namaKls = String(rombelRows[0].nama_kelas || "");
        const tRaw = Number(rombelRows[0].tingkat);
        if (tRaw === 10 || tRaw === 11 || tRaw === 12) {
          studentTingkat = tRaw;
        } else if (/^XII\b|^12\b/i.test(namaKls)) {
          studentTingkat = 12;
        } else if (/^XI\b|^11\b/i.test(namaKls)) {
          studentTingkat = 11;
        } else if (/^X\b|^10\b/i.test(namaKls)) {
          studentTingkat = 10;
        }
        studentJurusanKode = String(rombelRows[0].jurusan_kode || "").trim().toUpperCase();
        if (!studentJurusanKode && namaKls) {
          const stripped = namaKls.replace(/^(X|XI|XII|10|11|12)\s+/i, "").trim();
          studentJurusanKode = (stripped.split(/\s+/)[0] || "").toUpperCase();
        }
      }
    } catch {}

    // 2. Ambil gabungan mapel yang sudah di-join manual + mapel otomatis sesuai Tingkat & Jurusan siswa
    const { rows } = await pool.query(
      `SELECT DISTINCT ON (km.id)
         km.*,
         COALESCE(NULLIF(TRIM(gp.nama_lengkap), ''), NULLIF(TRIM(km.guru_pengampu), ''), 'Guru Pengampu') AS resolved_guru_nama,
         gp.foto_url AS resolved_guru_foto,
         0::int AS student_count
       FROM public.kelas_aktif_mapel km
       LEFT JOIN public.profil gp ON gp.id = km.guru_id
       LEFT JOIN public.anggota_mapel am
         ON am.mapel_id = km.id AND am.siswa_id = $1::uuid
       WHERE COALESCE(km.is_active, true) = true
         AND COALESCE(km.is_archived, false) = false
         AND (
           am.id IS NOT NULL
           OR (
             $2::int IS NOT NULL
             AND COALESCE(km.tingkat, 10) = $2::int
             AND (
               UPPER(COALESCE(NULLIF(TRIM(km.jurusan_kode), ''), 'SEMUA')) = 'SEMUA'
               OR ($3::text <> '' AND UPPER(TRIM(COALESCE(km.jurusan_kode, ''))) = $3::text)
             )
           )
         )
       ORDER BY km.id, km.dibuat_pada DESC`,
      [siswaId, studentTingkat, studentJurusanKode]
    );
    return rows.map((row) => mapelRecordToStudentSnapshot(mapDbRowToGuruMapel(row)));
  } catch (err) {
    console.warn("[GURU MAPEL DB] Gagal membaca anggota_mapel siswa:", err);
    return [];
  }
}
