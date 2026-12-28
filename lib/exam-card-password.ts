import type { Pool } from "pg";
import crypto from "crypto";

const PASS_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface StudentExamCard {
  id: string;
  nama_lengkap: string;
  nisn: string;
  nama_kelas: string;
  tingkat: 10 | 11 | 12;
  jurusan_kode: string;
  password_ujian: string;
}

export function generateExamCardPassword(): string {
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += PASS_CHARS[bytes[i] % PASS_CHARS.length];
  }
  return `THK-${code.slice(0, 4)}`;
}

export function normalizeExamPassword(input: string): string {
  return String(input || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

let columnEnsured = false;

export async function ensurePasswordUjianColumn(pool: Pool): Promise<void> {
  if (columnEnsured) return;
  await pool.query(
    `ALTER TABLE public.profil ADD COLUMN IF NOT EXISTS password_ujian TEXT`
  );
  columnEnsured = true;
}

export async function ensureStudentExamPasswords(
  pool: Pool
): Promise<StudentExamCard[]> {
  await ensurePasswordUjianColumn(pool);

  // Isi otomatis password kartu ujian untuk semua siswa yang belum punya
  const { rows: missingRows } = await pool.query(
    `SELECT id FROM public.profil
     WHERE peran::text = 'siswa'
       AND (password_ujian IS NULL OR TRIM(password_ujian) = '')`
  );

  for (const row of missingRows) {
    const newPass = generateExamCardPassword();
    await pool.query(
      `UPDATE public.profil SET password_ujian = $1 WHERE id = $2::uuid`,
      [newPass, row.id]
    );
  }

  const { rows } = await pool.query(
    `SELECT DISTINCT ON (p.id)
        p.id,
        p.nama_lengkap,
        COALESCE(p.nisn, '-') AS nisn,
        COALESCE(p.password_ujian, '') AS password_ujian,
        COALESCE(k.nama_kelas, 'X UMUM') AS nama_kelas,
        COALESCE(k.tingkat, 10) AS tingkat,
        COALESCE(j.kode, '') AS jurusan_kode
     FROM public.profil p
     LEFT JOIN public.anggota_kelas ak ON ak.siswa_id = p.id
     LEFT JOIN public.kelas k ON k.id = ak.kelas_id
     LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
     WHERE p.peran::text = 'siswa'
     ORDER BY p.id, k.tingkat ASC NULLS LAST, k.nama_kelas ASC NULLS LAST`
  );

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
      return {
        id: String(st.id),
        nama_lengkap: String(st.nama_lengkap || "Siswa"),
        nisn: String(st.nisn || "-"),
        nama_kelas: namaKelas,
        tingkat: derivedTingkat as 10 | 11 | 12,
        jurusan_kode: derivedJur,
        password_ujian: String(st.password_ujian || ""),
      };
    })
    .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, "id"));
}

export async function resetStudentExamPassword(
  pool: Pool,
  studentId: string
): Promise<string> {
  await ensurePasswordUjianColumn(pool);
  const newPass = generateExamCardPassword();
  await pool.query(
    `UPDATE public.profil SET password_ujian = $1 WHERE id = $2::uuid`,
    [newPass, studentId]
  );
  return newPass;
}

export async function verifyStudentExamPassword(
  pool: Pool,
  studentId: string,
  inputPassword: string
): Promise<{ valid: boolean; expected: string }> {
  await ensurePasswordUjianColumn(pool);
  const { rows } = await pool.query(
    `SELECT password_ujian FROM public.profil WHERE id = $1::uuid LIMIT 1`,
    [studentId]
  );
  let expected = String(rows[0]?.password_ujian || "").trim();
  if (!expected) {
    expected = generateExamCardPassword();
    await pool.query(
      `UPDATE public.profil SET password_ujian = $1 WHERE id = $2::uuid`,
      [expected, studentId]
    );
  }
  const valid =
    normalizeExamPassword(inputPassword).length >= 4 &&
    normalizeExamPassword(inputPassword) === normalizeExamPassword(expected);
  return { valid, expected };
}
