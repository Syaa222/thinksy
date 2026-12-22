import fs from "fs";
import path from "path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDbPool } from "@/lib/db";
import { getWIBDateString, getWIBDayName } from "@/lib/streak";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import { KBM_DAYS } from "@/lib/jadwal-projection";

export type TeacherKelasAccessReason =
  | "wali_kelas"
  | "jadwal_hari_ini"
  | "wali_dan_jadwal_hari_ini"
  | "admin_sekolah";

export interface TeacherTodayScheduleSlot {
  mata_pelajaran: string;
  jam_mulai: string;
  jam_selesai: string;
  ruangan: string;
  tahun_ajaran?: string;
}

export interface TeacherKelasItem {
  id: string;
  nama_kelas: string;
  sekolah_id: string | null;
  accessReason?: TeacherKelasAccessReason;
  todayDayName?: string;
  todaySchedules?: TeacherTodayScheduleSlot[];
}

const ASSIGNMENTS_FILE = path.join(
  process.cwd(),
  "data",
  "guru_kelas_assignments.json"
);

export function readTeacherAssignmentsMap(): Record<string, string[]> {
  try {
    if (!fs.existsSync(ASSIGNMENTS_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(ASSIGNMENTS_FILE, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string[]>;
    }
  } catch (err) {
    console.warn("[TEACHER KELAS] Gagal membaca guru_kelas_assignments.json:", err);
  }
  return {};
}

export function writeTeacherAssignmentsMap(map: Record<string, string[]>) {
  const dir = path.dirname(ASSIGNMENTS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(ASSIGNMENTS_FILE, JSON.stringify(map, null, 2), "utf8");
}

/**
 * Mengambil daftar kelas/jurusan (TKR, TSM, DPIB, RPL, ANIMASI, PBS) yang berhak
 * dilihat dan diupdate status presensinya oleh guru pada hari ini (WIB):
 * 1. Admin Sekolah -> semua kelas.
 * 2. Wali Kelas (`kelas.wali_kelas_id === teacherId`) -> selalu berhak mengakses kelas perwaliannya.
 * 3. Guru Mapel yang memiliki jadwal mengajar AKTIF pada hari ini (Senin-Jumat WIB)
 *    di dalam rentang tanggal Periode Tahun Ajaran (`periode_mulai` s/d `periode_selesai`)
 *    pada tabel `public.jadwal_kelas`.
 */
export async function getTeacherAssignedKelas(
  adminDb: SupabaseClient,
  teacherId: string,
  options?: { role?: string | null; date?: Date }
): Promise<TeacherKelasItem[]> {
  if (!teacherId) return [];

  await Promise.all([
    ensureJadwalAndPresensiSchema(),
    ensureJurusanAndKelasSchema(),
  ]);

  const todayWIB = getWIBDateString(options?.date);
  const todayDayName = getWIBDayName(options?.date);
  const todayNorm = todayDayName.toLowerCase().trim();
  const isKbmWeekday = (KBM_DAYS as readonly string[]).some(
    (d) => d.toLowerCase() === todayNorm
  );

  let allKelas: Array<{
    id: string;
    nama_kelas: string;
    sekolah_id: string | null;
    wali_kelas_id: string | null;
  }> = [];

  try {
    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT k.id, k.nama_kelas, k.sekolah_id, k.wali_kelas_id
       FROM public.kelas k
       LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
       ORDER BY k.tingkat ASC, COALESCE(j.urutan, 999) ASC, k.kode_paralel ASC, k.nama_kelas ASC`
    );
    allKelas = rows.map((r: any) => ({
      id: String(r.id),
      nama_kelas: String(r.nama_kelas),
      sekolah_id: r.sekolah_id ? String(r.sekolah_id) : null,
      wali_kelas_id: r.wali_kelas_id ? String(r.wali_kelas_id) : null,
    }));
  } catch {
    const { data, error } = await adminDb
      .from("kelas")
      .select("id, nama_kelas, sekolah_id, wali_kelas_id")
      .order("nama_kelas", { ascending: true });
    if (error || !data) {
      console.error("[TEACHER KELAS] Error fetching kelas:", error);
      return [];
    }
    allKelas = data.map((k: any) => ({
      id: String(k.id),
      nama_kelas: String(k.nama_kelas),
      sekolah_id: k.sekolah_id ? String(k.sekolah_id) : null,
      wali_kelas_id: k.wali_kelas_id ? String(k.wali_kelas_id) : null,
    }));
  }

  if (options?.role === "admin_sekolah") {
    return allKelas.map((k) => ({
      id: k.id,
      nama_kelas: k.nama_kelas,
      sekolah_id: k.sekolah_id,
      accessReason: "admin_sekolah" as const,
      todayDayName,
      todaySchedules: [],
    }));
  }

  const todaySchedulesByKelas = new Map<string, TeacherTodayScheduleSlot[]>();
  if (isKbmWeekday) {
    try {
      const pool = getDbPool();
      const { rows: jadwalRows } = await pool.query(
        `SELECT
           kelas_id,
           mata_pelajaran,
           to_char(jam_mulai, 'HH24:MI') AS jam_mulai,
           to_char(jam_selesai, 'HH24:MI') AS jam_selesai,
           ruangan,
           tahun_ajaran
         FROM public.jadwal_kelas
         WHERE guru_id = $1::uuid
           AND COALESCE(is_active, true) = true
           AND LOWER(TRIM(hari)) = $2
           AND $3::date BETWEEN COALESCE(periode_mulai, '2000-01-01'::date)
                            AND COALESCE(periode_selesai, '2099-12-31'::date)
         ORDER BY jam_mulai ASC`,
        [teacherId, todayNorm, todayWIB]
      );

      for (const row of jadwalRows) {
        if (!row.kelas_id) continue;
        const kId = String(row.kelas_id);
        const list = todaySchedulesByKelas.get(kId) || [];
        list.push({
          mata_pelajaran: String(row.mata_pelajaran || "Mapel"),
          jam_mulai: String(row.jam_mulai || "07:30"),
          jam_selesai: String(row.jam_selesai || "09:00"),
          ruangan: String(row.ruangan || "Ruang Kelas"),
          tahun_ajaran: row.tahun_ajaran ? String(row.tahun_ajaran) : undefined,
        });
        todaySchedulesByKelas.set(kId, list);
      }
    } catch (err) {
      console.warn("[TEACHER KELAS] jadwal_kelas query skipped:", err);
    }
  }

  const allowed: TeacherKelasItem[] = [];
  for (const k of allKelas) {
    const isWali = Boolean(k.wali_kelas_id && k.wali_kelas_id === teacherId);
    const todaySlots = todaySchedulesByKelas.get(k.id) || [];
    const hasTodaySchedule = todaySlots.length > 0;

    if (isWali && hasTodaySchedule) {
      allowed.push({
        id: k.id,
        nama_kelas: k.nama_kelas,
        sekolah_id: k.sekolah_id,
        accessReason: "wali_dan_jadwal_hari_ini",
        todayDayName,
        todaySchedules: todaySlots,
      });
    } else if (isWali) {
      allowed.push({
        id: k.id,
        nama_kelas: k.nama_kelas,
        sekolah_id: k.sekolah_id,
        accessReason: "wali_kelas",
        todayDayName,
        todaySchedules: [],
      });
    } else if (hasTodaySchedule) {
      allowed.push({
        id: k.id,
        nama_kelas: k.nama_kelas,
        sekolah_id: k.sekolah_id,
        accessReason: "jadwal_hari_ini",
        todayDayName,
        todaySchedules: todaySlots,
      });
    }
  }

  return allowed;
}

export function setTeacherAssignedKelasNames(
  teacherId: string,
  kelasNames: string[]
): string[] {
  const map = readTeacherAssignmentsMap();
  const cleaned = Array.from(
    new Set(kelasNames.map((k) => String(k).trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "id"));
  map[teacherId] = cleaned;
  writeTeacherAssignmentsMap(map);
  return cleaned;
}
