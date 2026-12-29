import type { Pool } from "pg";
import crypto from "crypto";

const PASS_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type PaymentExamStatus = "belum_lunas" | "lunas" | "dispensasi";

export interface StudentExamCard {
  id: string;
  nama_lengkap: string;
  nisn: string;
  email: string;
  foto_url: string | null;
  nama_kelas: string;
  tingkat: 10 | 11 | 12;
  jurusan_kode: string;
  nomor_peserta_ujian: string;
  password_ujian: string;
  status_pembayaran_ujian: PaymentExamStatus;
  periode_kartu_ujian: string;
  pembayaran_diperbarui_pada: string | null;
  ruangan_nama: string;
  eligible: boolean;
}

export interface ExamCardTemplateConfig {
  yayasan: string;
  sekolah_nama: string;
  judul_ujian: string;
  tahun_ajaran: string;
  kota_tanggal: string;
  kepala_sekolah_nama: string;
  kepala_sekolah_nbm: string;
  ttd_kepala_sekolah_url?: string | null;
}

export const DEFAULT_EXAM_CARD_TEMPLATE: ExamCardTemplateConfig = {
  yayasan: "MAJELIS PENDIDIKAN DASAR DAN MENENGAH",
  sekolah_nama: "SMK MUHAMMADIYAH PAKEM",
  judul_ujian: "ASESMEN TENGAH SEMESTER (ATS)",
  tahun_ajaran: "TAHUN AJARAN 2026/2027",
  kota_tanggal: "Pakem, 7 September 2026",
  kepala_sekolah_nama: "Kepala Sekolah",
  kepala_sekolah_nbm: "NBM -",
  ttd_kepala_sekolah_url: null,
};

export function normalizePaymentStatus(raw: unknown): PaymentExamStatus {
  const v = String(raw || "").trim().toLowerCase();
  if (v === "lunas" || v === "paid" || v === "settled" || v === "aktif") {
    return "lunas";
  }
  if (v === "dispensasi" || v === "beasiswa" || v === "keringanan") {
    return "dispensasi";
  }
  return "belum_lunas";
}

export function isExamCardEligible(status: PaymentExamStatus): boolean {
  return status === "lunas" || status === "dispensasi";
}

export function generateExamCardPassword(): string {
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += PASS_CHARS[bytes[i] % PASS_CHARS.length];
  }
  return `THK-${code.slice(0, 4)}`;
}

export function generateParticipantNumber(seqIndex: number): string {
  const year = new Date().getFullYear();
  return `CBT-${year}-${String(seqIndex).padStart(4, "0")}`;
}

export function normalizeExamPassword(input: string): string {
  return String(input || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

let schemaEnsured = false;

export async function ensureExamCardSchema(pool: Pool): Promise<void> {
  if (schemaEnsured) return;
  await pool.query(`
    ALTER TABLE public.profil
      ADD COLUMN IF NOT EXISTS password_ujian TEXT,
      ADD COLUMN IF NOT EXISTS nomor_peserta_ujian TEXT,
      ADD COLUMN IF NOT EXISTS status_pembayaran_ujian TEXT DEFAULT 'belum_lunas',
      ADD COLUMN IF NOT EXISTS periode_kartu_ujian TEXT DEFAULT 'ASESMEN TENGAH SEMESTER (ATS)',
      ADD COLUMN IF NOT EXISTS pembayaran_diperbarui_pada TIMESTAMPTZ;

    CREATE TABLE IF NOT EXISTS public.kartu_ujian_config (
      id TEXT PRIMARY KEY DEFAULT 'default',
      yayasan TEXT NOT NULL DEFAULT 'MAJELIS PENDIDIKAN DASAR DAN MENENGAH',
      sekolah_nama TEXT NOT NULL DEFAULT 'SMK MUHAMMADIYAH PAKEM',
      judul_ujian TEXT NOT NULL DEFAULT 'ASESMEN TENGAH SEMESTER (ATS)',
      tahun_ajaran TEXT NOT NULL DEFAULT 'TAHUN AJARAN 2026/2027',
      kota_tanggal TEXT NOT NULL DEFAULT 'Pakem, 7 September 2026',
      kepala_sekolah_nama TEXT NOT NULL DEFAULT 'Kepala Sekolah',
      kepala_sekolah_nbm TEXT NOT NULL DEFAULT 'NBM -',
      ttd_kepala_sekolah_url TEXT,
      diperbarui_pada TIMESTAMPTZ DEFAULT now()
    );

    ALTER TABLE public.kartu_ujian_config
      ADD COLUMN IF NOT EXISTS ttd_kepala_sekolah_url TEXT;
  `);
  schemaEnsured = true;
}

export async function getExamCardTemplateConfig(
  pool: Pool
): Promise<ExamCardTemplateConfig> {
  await ensureExamCardSchema(pool);
  const { rows } = await pool.query(
    `SELECT yayasan, sekolah_nama, judul_ujian, tahun_ajaran,
            kota_tanggal, kepala_sekolah_nama, kepala_sekolah_nbm,
            ttd_kepala_sekolah_url
     FROM public.kartu_ujian_config
     WHERE id = 'default'
     LIMIT 1`
  );
  if (!rows[0]) return { ...DEFAULT_EXAM_CARD_TEMPLATE };
  return {
    yayasan: String(rows[0].yayasan || DEFAULT_EXAM_CARD_TEMPLATE.yayasan),
    sekolah_nama: String(rows[0].sekolah_nama || DEFAULT_EXAM_CARD_TEMPLATE.sekolah_nama),
    judul_ujian: String(rows[0].judul_ujian || DEFAULT_EXAM_CARD_TEMPLATE.judul_ujian),
    tahun_ajaran: String(rows[0].tahun_ajaran || DEFAULT_EXAM_CARD_TEMPLATE.tahun_ajaran),
    kota_tanggal: String(rows[0].kota_tanggal || DEFAULT_EXAM_CARD_TEMPLATE.kota_tanggal),
    kepala_sekolah_nama: String(
      rows[0].kepala_sekolah_nama || DEFAULT_EXAM_CARD_TEMPLATE.kepala_sekolah_nama
    ),
    kepala_sekolah_nbm: String(
      rows[0].kepala_sekolah_nbm || DEFAULT_EXAM_CARD_TEMPLATE.kepala_sekolah_nbm
    ),
    ttd_kepala_sekolah_url: rows[0].ttd_kepala_sekolah_url
      ? String(rows[0].ttd_kepala_sekolah_url)
      : null,
  };
}

export async function saveExamCardTemplateConfig(
  pool: Pool,
  patch: Partial<ExamCardTemplateConfig>
): Promise<ExamCardTemplateConfig> {
  await ensureExamCardSchema(pool);
  const cur = await getExamCardTemplateConfig(pool);
  const next: ExamCardTemplateConfig = {
    yayasan: patch.yayasan !== undefined ? String(patch.yayasan).trim() : cur.yayasan,
    sekolah_nama:
      patch.sekolah_nama !== undefined ? String(patch.sekolah_nama).trim() : cur.sekolah_nama,
    judul_ujian:
      patch.judul_ujian !== undefined ? String(patch.judul_ujian).trim() : cur.judul_ujian,
    tahun_ajaran:
      patch.tahun_ajaran !== undefined ? String(patch.tahun_ajaran).trim() : cur.tahun_ajaran,
    kota_tanggal:
      patch.kota_tanggal !== undefined ? String(patch.kota_tanggal).trim() : cur.kota_tanggal,
    kepala_sekolah_nama:
      patch.kepala_sekolah_nama !== undefined
        ? String(patch.kepala_sekolah_nama).trim()
        : cur.kepala_sekolah_nama,
    kepala_sekolah_nbm:
      patch.kepala_sekolah_nbm !== undefined
        ? String(patch.kepala_sekolah_nbm).trim()
        : cur.kepala_sekolah_nbm,
    ttd_kepala_sekolah_url:
      patch.ttd_kepala_sekolah_url !== undefined
        ? patch.ttd_kepala_sekolah_url
          ? String(patch.ttd_kepala_sekolah_url)
          : null
        : cur.ttd_kepala_sekolah_url || null,
  };
  await pool.query(
    `INSERT INTO public.kartu_ujian_config
       (id, yayasan, sekolah_nama, judul_ujian, tahun_ajaran, kota_tanggal, kepala_sekolah_nama, kepala_sekolah_nbm, ttd_kepala_sekolah_url, diperbarui_pada)
     VALUES ('default', $1, $2, $3, $4, $5, $6, $7, $8, now())
     ON CONFLICT (id) DO UPDATE SET
       yayasan = EXCLUDED.yayasan,
       sekolah_nama = EXCLUDED.sekolah_nama,
       judul_ujian = EXCLUDED.judul_ujian,
       tahun_ajaran = EXCLUDED.tahun_ajaran,
       kota_tanggal = EXCLUDED.kota_tanggal,
       kepala_sekolah_nama = EXCLUDED.kepala_sekolah_nama,
       kepala_sekolah_nbm = EXCLUDED.kepala_sekolah_nbm,
       ttd_kepala_sekolah_url = EXCLUDED.ttd_kepala_sekolah_url,
       diperbarui_pada = now()`,
    [
      next.yayasan,
      next.sekolah_nama,
      next.judul_ujian,
      next.tahun_ajaran,
      next.kota_tanggal,
      next.kepala_sekolah_nama,
      next.kepala_sekolah_nbm,
      next.ttd_kepala_sekolah_url || null,
    ]
  );
  return next;
}

export async function updateStudentExamCardData(
  pool: Pool,
  studentId: string,
  patch: {
    nama_lengkap?: string;
    nisn?: string;
    nomor_peserta_ujian?: string;
    password_ujian?: string;
    periode_kartu_ujian?: string;
  }
): Promise<void> {
  await ensureExamCardSchema(pool);
  await pool.query(
    `UPDATE public.profil
     SET nama_lengkap = COALESCE($1, nama_lengkap),
         nisn = COALESCE($2, nisn),
         nomor_peserta_ujian = COALESCE($3, nomor_peserta_ujian),
         password_ujian = COALESCE($4, password_ujian),
         periode_kartu_ujian = COALESCE($5, periode_kartu_ujian)
     WHERE id = $6::uuid`,
    [
      patch.nama_lengkap !== undefined ? String(patch.nama_lengkap).trim() : null,
      patch.nisn !== undefined ? String(patch.nisn).trim() : null,
      patch.nomor_peserta_ujian !== undefined
        ? String(patch.nomor_peserta_ujian).trim()
        : null,
      patch.password_ujian !== undefined
        ? String(patch.password_ujian).trim().toUpperCase()
        : null,
      patch.periode_kartu_ujian !== undefined
        ? String(patch.periode_kartu_ujian).trim()
        : null,
      studentId,
    ]
  );
}

// Alias kompatibilitas dengan pemanggil lama
export async function ensurePasswordUjianColumn(pool: Pool): Promise<void> {
  return ensureExamCardSchema(pool);
}

async function fetchProctorRoomMap(pool: Pool): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    // Prioritas 1: Pembagian siswa langsung di tabel ruangan
    const { rows: roomRows } = await pool.query(
      `SELECT nama_ruangan, siswa_ids
       FROM public.ruangan
       WHERE status = 'aktif' AND siswa_ids IS NOT NULL`
    );
    for (const r of roomRows) {
      const rName = String(r.nama_ruangan || "").trim();
      if (!rName) continue;
      const ids = Array.isArray(r.siswa_ids) ? r.siswa_ids : [];
      for (const sid of ids) {
        if (sid && !map.has(String(sid))) {
          map.set(String(sid), rName);
        }
      }
    }
  } catch {}
  try {
    // Prioritas 2 (fallback): Pembagian siswa di jadwal pengawas_ujian
    const { rows } = await pool.query(
      `SELECT ruangan_nama, siswa_ids
       FROM public.pengawas_ujian
       WHERE siswa_ids IS NOT NULL`
    );
    for (const r of rows) {
      const rName = String(r.ruangan_nama || "").trim();
      if (!rName) continue;
      const ids = Array.isArray(r.siswa_ids) ? r.siswa_ids : [];
      for (const sid of ids) {
        if (sid && !map.has(String(sid))) {
          map.set(String(sid), rName);
        }
      }
    }
  } catch {}
  return map;
}

export async function ensureStudentExamPasswords(
  pool: Pool
): Promise<StudentExamCard[]> {
  await ensureExamCardSchema(pool);

  // Isi otomatis password_ujian & nomor_peserta_ujian untuk semua siswa yang belum punya
  const { rows: missingRows } = await pool.query(
    `SELECT id, password_ujian, nomor_peserta_ujian
     FROM public.profil
     WHERE peran::text = 'siswa'
       AND (
         password_ujian IS NULL OR TRIM(password_ujian) = ''
         OR nomor_peserta_ujian IS NULL OR TRIM(nomor_peserta_ujian) = ''
       )
     ORDER BY dibuat_pada ASC NULLS LAST, id ASC`
  );

  if (missingRows.length > 0) {
    const { rows: countRows } = await pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM public.profil
       WHERE peran::text = 'siswa'
         AND nomor_peserta_ujian IS NOT NULL
         AND TRIM(nomor_peserta_ujian) <> ''`
    );
    let nextSeq = Number(countRows[0]?.cnt || 0) + 1;

    for (const row of missingRows) {
      const nextPass =
        String(row.password_ujian || "").trim() || generateExamCardPassword();
      const nextNo =
        String(row.nomor_peserta_ujian || "").trim() ||
        generateParticipantNumber(nextSeq++);
      await pool.query(
        `UPDATE public.profil
         SET password_ujian = $1,
             nomor_peserta_ujian = $2,
             status_pembayaran_ujian = COALESCE(NULLIF(TRIM(status_pembayaran_ujian), ''), 'belum_lunas'),
             periode_kartu_ujian = COALESCE(NULLIF(TRIM(periode_kartu_ujian), ''), 'PTS/PAS 2026/2027')
         WHERE id = $3::uuid`,
        [nextPass, nextNo, row.id]
      );
    }
  }

  const [roomMap, { rows }] = await Promise.all([
    fetchProctorRoomMap(pool),
    pool.query(
      `SELECT DISTINCT ON (p.id)
          p.id,
          p.nama_lengkap,
          COALESCE(p.nisn, '-') AS nisn,
          COALESCE(au.email, '') AS email,
          p.foto_url,
          COALESCE(p.password_ujian, '') AS password_ujian,
          COALESCE(p.nomor_peserta_ujian, '') AS nomor_peserta_ujian,
          COALESCE(p.status_pembayaran_ujian, 'belum_lunas') AS status_pembayaran_ujian,
          COALESCE(p.periode_kartu_ujian, 'PTS/PAS 2026/2027') AS periode_kartu_ujian,
          p.pembayaran_diperbarui_pada,
          COALESCE(k.nama_kelas, 'X UMUM') AS nama_kelas,
          COALESCE(k.tingkat, 10) AS tingkat,
          COALESCE(j.kode, '') AS jurusan_kode
       FROM public.profil p
       LEFT JOIN auth.users au ON au.id = p.id
       LEFT JOIN public.anggota_kelas ak ON ak.siswa_id = p.id
       LEFT JOIN public.kelas k ON k.id = ak.kelas_id
       LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
       WHERE p.peran::text = 'siswa'
       ORDER BY p.id, k.tingkat ASC NULLS LAST, k.nama_kelas ASC NULLS LAST`
    ),
  ]);

  const knownJur = ["TKR", "TSM", "RPL", "DKV", "ANIMASI", "PBS"];

  return rows
    .map((st: any) => {
      const namaKelas = String(st.nama_kelas || "X UMUM");
      const up = namaKelas.toUpperCase();
      const derivedTingkat = [10, 11, 12].includes(Number(st.tingkat))
        ? Number(st.tingkat)
        : /^XII\b|\b12\b/.test(up)
        ? 12
        : /^XI\b|\b11\b/.test(up)
        ? 11
        : 10;
      const derivedJur =
        String(st.jurusan_kode || "").trim().toUpperCase() ||
        knownJur.find((k) => up.includes(k)) ||
        "UMUM";
      const payStatus = normalizePaymentStatus(st.status_pembayaran_ujian);
      return {
        id: String(st.id),
        nama_lengkap: String(st.nama_lengkap || "Siswa"),
        nisn: String(st.nisn || "-"),
        email: String(st.email || ""),
        foto_url: st.foto_url ? String(st.foto_url) : null,
        nama_kelas: namaKelas,
        tingkat: derivedTingkat as 10 | 11 | 12,
        jurusan_kode: derivedJur,
        nomor_peserta_ujian: String(st.nomor_peserta_ujian || "-"),
        password_ujian: String(st.password_ujian || ""),
        status_pembayaran_ujian: payStatus,
        periode_kartu_ujian: String(st.periode_kartu_ujian || "PTS/PAS 2026/2027"),
        pembayaran_diperbarui_pada: st.pembayaran_diperbarui_pada
          ? new Date(st.pembayaran_diperbarui_pada).toISOString()
          : null,
        ruangan_nama: roomMap.get(String(st.id)) || "Sesuai Pembagian Ruangan",
        eligible: isExamCardEligible(payStatus),
      };
    })
    .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, "id"));
}

export async function getStudentExamCardById(
  pool: Pool,
  studentId: string
): Promise<StudentExamCard | null> {
  await ensureExamCardSchema(pool);

  const { rows: checkRows } = await pool.query(
    `SELECT id, password_ujian, nomor_peserta_ujian
     FROM public.profil
     WHERE id = $1::uuid
     LIMIT 1`,
    [studentId]
  );
  if (!checkRows[0]) return null;

  if (
    !String(checkRows[0].password_ujian || "").trim() ||
    !String(checkRows[0].nomor_peserta_ujian || "").trim()
  ) {
    const newPass =
      String(checkRows[0].password_ujian || "").trim() ||
      generateExamCardPassword();
    const newNo =
      String(checkRows[0].nomor_peserta_ujian || "").trim() ||
      generateParticipantNumber(Math.floor(1000 + Math.random() * 8999));
    await pool.query(
      `UPDATE public.profil
       SET password_ujian = $1,
           nomor_peserta_ujian = $2,
           status_pembayaran_ujian = COALESCE(NULLIF(TRIM(status_pembayaran_ujian), ''), 'belum_lunas'),
           periode_kartu_ujian = COALESCE(NULLIF(TRIM(periode_kartu_ujian), ''), 'PTS/PAS 2026/2027')
       WHERE id = $3::uuid`,
      [newPass, newNo, studentId]
    );
  }

  const [roomMap, { rows }] = await Promise.all([
    fetchProctorRoomMap(pool),
    pool.query(
      `SELECT p.id, p.nama_lengkap, COALESCE(p.nisn, '-') AS nisn,
              COALESCE(au.email, '') AS email,
              p.foto_url,
              COALESCE(p.password_ujian, '') AS password_ujian,
              COALESCE(p.nomor_peserta_ujian, '') AS nomor_peserta_ujian,
              COALESCE(p.status_pembayaran_ujian, 'belum_lunas') AS status_pembayaran_ujian,
              COALESCE(p.periode_kartu_ujian, 'PTS/PAS 2026/2027') AS periode_kartu_ujian,
              p.pembayaran_diperbarui_pada,
              COALESCE(k.nama_kelas, 'X UMUM') AS nama_kelas,
              COALESCE(k.tingkat, 10) AS tingkat,
              COALESCE(j.kode, '') AS jurusan_kode
       FROM public.profil p
       LEFT JOIN auth.users au ON au.id = p.id
       LEFT JOIN public.anggota_kelas ak ON ak.siswa_id = p.id
       LEFT JOIN public.kelas k ON k.id = ak.kelas_id
       LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
       WHERE p.id = $1::uuid
       ORDER BY k.tingkat ASC NULLS LAST, k.nama_kelas ASC NULLS LAST
       LIMIT 1`,
      [studentId]
    ),
  ]);

  const st = rows[0];
  if (!st) return null;

  const namaKelas = String(st.nama_kelas || "X UMUM");
  const up = namaKelas.toUpperCase();
  const derivedTingkat = [10, 11, 12].includes(Number(st.tingkat))
    ? Number(st.tingkat)
    : /^XII\b|\b12\b/.test(up)
    ? 12
    : /^XI\b|\b11\b/.test(up)
    ? 11
    : 10;
  const knownJur = ["TKR", "TSM", "RPL", "DKV", "ANIMASI", "PBS"];
  const derivedJur =
    String(st.jurusan_kode || "").trim().toUpperCase() ||
    knownJur.find((k) => up.includes(k)) ||
    "UMUM";
  const payStatus = normalizePaymentStatus(st.status_pembayaran_ujian);

  return {
    id: String(st.id),
    nama_lengkap: String(st.nama_lengkap || "Siswa"),
    nisn: String(st.nisn || "-"),
    email: String(st.email || ""),
    foto_url: st.foto_url ? String(st.foto_url) : null,
    nama_kelas: namaKelas,
    tingkat: derivedTingkat as 10 | 11 | 12,
    jurusan_kode: derivedJur,
    nomor_peserta_ujian: String(st.nomor_peserta_ujian || "-"),
    password_ujian: String(st.password_ujian || ""),
    status_pembayaran_ujian: payStatus,
    periode_kartu_ujian: String(st.periode_kartu_ujian || "PTS/PAS 2026/2027"),
    pembayaran_diperbarui_pada: st.pembayaran_diperbarui_pada
      ? new Date(st.pembayaran_diperbarui_pada).toISOString()
      : null,
    ruangan_nama: roomMap.get(String(st.id)) || "Sesuai Pembagian Ruangan",
    eligible: isExamCardEligible(payStatus),
  };
}

export async function resetStudentExamPassword(
  pool: Pool,
  studentId: string
): Promise<string> {
  await ensureExamCardSchema(pool);
  const newPass = generateExamCardPassword();
  await pool.query(
    `UPDATE public.profil SET password_ujian = $1 WHERE id = $2::uuid`,
    [newPass, studentId]
  );
  return newPass;
}

export async function updateStudentPaymentStatus(
  pool: Pool,
  params: {
    studentId?: string;
    nisn?: string;
    email?: string;
    status: PaymentExamStatus;
    periode?: string;
  }
): Promise<{ updated: boolean; studentId?: string; nama_lengkap?: string; password_ujian?: string; nomor_peserta_ujian?: string; status: PaymentExamStatus }> {
  await ensureExamCardSchema(pool);
  const safeStatus = normalizePaymentStatus(params.status);
  const safePeriode = params.periode ? String(params.periode).trim() : null;

  let targetRow: any = null;
  if (params.studentId) {
    const { rows } = await pool.query(
      `SELECT id, nama_lengkap, password_ujian, nomor_peserta_ujian
       FROM public.profil WHERE id = $1::uuid LIMIT 1`,
      [params.studentId]
    );
    targetRow = rows[0];
  } else if (params.nisn) {
    const { rows } = await pool.query(
      `SELECT id, nama_lengkap, password_ujian, nomor_peserta_ujian
       FROM public.profil
       WHERE peran::text = 'siswa' AND TRIM(COALESCE(nisn, '')) = $1
       LIMIT 1`,
      [String(params.nisn).trim()]
    );
    targetRow = rows[0];
  } else if (params.email) {
    const { rows } = await pool.query(
      `SELECT p.id, p.nama_lengkap, p.password_ujian, p.nomor_peserta_ujian
       FROM public.profil p
       JOIN auth.users au ON au.id = p.id
       WHERE p.peran::text = 'siswa' AND LOWER(TRIM(au.email)) = LOWER($1)
       LIMIT 1`,
      [String(params.email).trim()]
    );
    targetRow = rows[0];
  }

  if (!targetRow) {
    return { updated: false, status: safeStatus };
  }

  const finalPass =
    String(targetRow.password_ujian || "").trim() || generateExamCardPassword();
  const finalNo =
    String(targetRow.nomor_peserta_ujian || "").trim() ||
    generateParticipantNumber(Math.floor(1000 + Math.random() * 8999));

  await pool.query(
    `UPDATE public.profil
     SET status_pembayaran_ujian = $1,
         password_ujian = $2,
         nomor_peserta_ujian = $3,
         periode_kartu_ujian = COALESCE($4, periode_kartu_ujian, 'ASESMEN TENGAH SEMESTER (ATS)'),
         pembayaran_diperbarui_pada = now()
     WHERE id = $5::uuid`,
    [safeStatus, finalPass, finalNo, safePeriode, targetRow.id]
  );

  // Kirim notifikasi lonceng otomatis ke siswa saat status berubah menjadi Lunas / Dispensasi
  if (safeStatus === "lunas" || safeStatus === "dispensasi") {
    try {
      const statusText = safeStatus === "lunas" ? "Lunas" : "Dispensasi";
      await pool.query(
        `INSERT INTO public.notifikasi (user_id, judul, pesan, tipe, dibaca, link_url)
         VALUES ($1::uuid, $2, $3, 'info', false, '/ujian?openCard=1')`,
        [
          targetRow.id,
          "Kartu Peserta Ujian Sudah Aktif",
          `Status administrasi ujian Anda: ${statusText} (No. Peserta: ${finalNo}). Klik untuk melihat Password Kartu Ujian & cetak kartu Anda.`,
        ]
      );
    } catch {}
  }

  return {
    updated: true,
    studentId: String(targetRow.id),
    nama_lengkap: String(targetRow.nama_lengkap || "Siswa"),
    password_ujian: finalPass,
    nomor_peserta_ujian: finalNo,
    status: safeStatus,
  };
}

export async function verifyStudentExamPassword(
  pool: Pool,
  studentId: string,
  inputPassword: string
): Promise<{
  valid: boolean;
  eligible: boolean;
  paymentStatus: PaymentExamStatus;
  expected: string;
}> {
  await ensureExamCardSchema(pool);
  const { rows } = await pool.query(
    `SELECT password_ujian, status_pembayaran_ujian
     FROM public.profil
     WHERE id = $1::uuid
     LIMIT 1`,
    [studentId]
  );
  let expected = String(rows[0]?.password_ujian || "").trim();
  const paymentStatus = normalizePaymentStatus(rows[0]?.status_pembayaran_ujian);
  const eligible = isExamCardEligible(paymentStatus);

  if (!expected) {
    expected = generateExamCardPassword();
    await pool.query(
      `UPDATE public.profil SET password_ujian = $1 WHERE id = $2::uuid`,
      [expected, studentId]
    );
  }
  const valid =
    eligible &&
    normalizeExamPassword(inputPassword).length >= 4 &&
    normalizeExamPassword(inputPassword) === normalizeExamPassword(expected);

  return { valid, eligible, paymentStatus, expected };
}
