export const KBM_DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"] as const;
export type KbmDayName = (typeof KBM_DAYS)[number];

export const ALL_CALENDAR_DAYS = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
] as const;

export interface KbmScheduleRecord {
  id: string;
  kelas_id: string;
  nama_kelas?: string;
  guru_id?: string | null;
  mapel_id?: string | null;
  mata_pelajaran: string;
  nama_guru: string;
  hari: string;
  jam_mulai: string; // HH:MM
  jam_selesai: string; // HH:MM
  ruangan: string;
  tahun_ajaran?: string;
  periode_mulai?: string; // YYYY-MM-DD
  periode_selesai?: string; // YYYY-MM-DD
  is_active?: boolean;
}

export interface ProjectedKbmCalendarEvent {
  id: string;
  scheduleId: string;
  isReadOnlyKbm: true;
  judul: string;
  deskripsi: string;
  kategori: "kbm";
  tanggal: string; // YYYY-MM-DD
  jam: string;
  jam_mulai: string;
  jam_selesai: string;
  lokasi: string;
  kelas_id: string;
  nama_kelas: string;
  guru_id: string | null;
  nama_guru: string;
  mata_pelajaran: string;
  tahun_ajaran: string;
  periode_mulai: string;
  periode_selesai: string;
}

const JS_DAY_TO_INDO: Record<number, string> = {
  0: "Minggu",
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
};

export function normalizeKbmDay(raw?: string | null): KbmDayName | null {
  const clean = String(raw || "").trim().toLowerCase();
  const found = KBM_DAYS.find((d) => d.toLowerCase() === clean);
  return found || null;
}

export function getIndoDayFromIsoDate(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return "";
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return JS_DAY_TO_INDO[dt.getDay()] || "";
}

export function isIsoDateMondayToFriday(isoDate: string): boolean {
  const day = getIndoDayFromIsoDate(isoDate);
  return (KBM_DAYS as readonly string[]).includes(day);
}

export function getDefaultAcademicPeriod(referenceDate = new Date()): {
  tahunAjaran: string;
  periodeMulai: string;
  periodeSelesai: string;
} {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1; // 1..12
  const startYear = month >= 7 ? year : year - 1;
  const endYear = startYear + 1;
  return {
    tahunAjaran: `${startYear}/${endYear}`,
    periodeMulai: `${startYear}-07-01`,
    periodeSelesai: `${endYear}-06-30`,
  };
}

export function isScheduleActiveOnIsoDate(
  schedule: KbmScheduleRecord,
  isoDate: string
): boolean {
  if (!isoDate || schedule.is_active === false) return false;
  const kbmDay = normalizeKbmDay(schedule.hari);
  if (!kbmDay) return false; // Jadwal KBM hanya Senin - Jumat

  const dateDay = getIndoDayFromIsoDate(isoDate);
  if (dateDay !== kbmDay) return false;

  const start = (schedule.periode_mulai || "2000-01-01").slice(0, 10);
  const end = (schedule.periode_selesai || "2099-12-31").slice(0, 10);
  return isoDate >= start && isoDate <= end;
}

/**
 * Memproyeksikan jadwal KBM mingguan (Senin-Jumat) ke daftar tanggal ISO tertentu
 * (misalnya seluruh sel tanggal pada bulan kalender yang sedang dibuka).
 */
export function projectKbmSchedulesToDates(
  schedules: KbmScheduleRecord[],
  isoDates: string[]
): Map<string, ProjectedKbmCalendarEvent[]> {
  const result = new Map<string, ProjectedKbmCalendarEvent[]>();
  if (!Array.isArray(schedules) || schedules.length === 0 || isoDates.length === 0) {
    return result;
  }

  const activeSchedules = schedules
    .filter((s) => s && s.is_active !== false && Boolean(normalizeKbmDay(s.hari)))
    .sort((a, b) => String(a.jam_mulai || "").localeCompare(String(b.jam_mulai || "")));

  for (const iso of isoDates) {
    if (!iso || !isIsoDateMondayToFriday(iso)) continue;
    const dayMatches: ProjectedKbmCalendarEvent[] = [];

    for (const sch of activeSchedules) {
      if (!isScheduleActiveOnIsoDate(sch, iso)) continue;
      const startHm = String(sch.jam_mulai || "07:30").slice(0, 5);
      const endHm = String(sch.jam_selesai || "09:00").slice(0, 5);
      const jamLabel = `${startHm} - ${endHm} WIB`;
      const namaKelas = sch.nama_kelas || "Kelas";
      const tahunAjaran = sch.tahun_ajaran || "2026/2027";
      const periodeMulai = (sch.periode_mulai || "2026-07-01").slice(0, 10);
      const periodeSelesai = (sch.periode_selesai || "2027-06-30").slice(0, 10);

      dayMatches.push({
        id: `kbm-jadwal-${sch.id}-${iso}`,
        scheduleId: String(sch.id),
        isReadOnlyKbm: true,
        judul: `${sch.mata_pelajaran}`,
        deskripsi: `Tatap Muka / KBM • Pengajar: ${sch.nama_guru} • Kelas ${namaKelas} (T.A. ${tahunAjaran})`,
        kategori: "kbm",
        tanggal: iso,
        jam: jamLabel,
        jam_mulai: startHm,
        jam_selesai: endHm,
        lokasi: sch.ruangan || `Ruang ${namaKelas}`,
        kelas_id: String(sch.kelas_id),
        nama_kelas: namaKelas,
        guru_id: sch.guru_id ? String(sch.guru_id) : null,
        nama_guru: sch.nama_guru || "Guru Pengajar",
        mata_pelajaran: sch.mata_pelajaran,
        tahun_ajaran: tahunAjaran,
        periode_mulai: periodeMulai,
        periode_selesai: periodeSelesai,
      });
    }

    if (dayMatches.length > 0) {
      result.set(iso, dayMatches);
    }
  }

  return result;
}
