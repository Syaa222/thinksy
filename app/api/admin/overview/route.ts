import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import { getWIBDateString, getWIBDayName } from "@/lib/streak";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import {
  filterAgendasExcludingInactiveClasses,
  mergeDbAndStoredAgendas,
} from "@/lib/academic-agendas";
import { isClassIdentifierHidden } from "@/lib/mapel-lifecycle";

export const dynamic = "force-dynamic";

function classifyAttendance(rawStatus?: string | null): {
  category: "hadir" | "izin" | "sakit" | "alpha";
  isTerlambat: boolean;
} {
  const s = (rawStatus || "").trim().toLowerCase();
  if (s.includes("izin")) return { category: "izin", isTerlambat: false };
  if (s.includes("sakit")) return { category: "sakit", isTerlambat: false };
  if (s.includes("alpa") || s.includes("alpha") || s.includes("tidak hadir")) {
    return { category: "alpha", isTerlambat: false };
  }
  const isTerlambat = s.includes("terlambat") || s.includes("telat");
  return { category: "hadir", isTerlambat };
}

function formatShortTime(val?: string | null, fallback = "07:00"): string {
  if (!val) return fallback;
  return String(val).slice(0, 5);
}

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await Promise.all([
      ensureJadwalAndPresensiSchema(),
      ensureJurusanAndKelasSchema(),
    ]);

    const pool = getDbPool();
    const todayWIB = getWIBDateString();
    const todayDayName = getWIBDayName();

    const [
      sekolahRes,
      guruRes,
      siswaRes,
      kelasRes,
      anggotaRes,
      presensiRes,
      mapelRes,
      ujianRes,
      jadwalTodayRes,
      agendaRes,
    ] = await Promise.all([
      pool.query(
        `SELECT id, nama,
                to_char(jam_masuk, 'HH24:MI') AS jam_masuk,
                to_char(jam_terlambat, 'HH24:MI') AS jam_terlambat,
                to_char(jam_tutup, 'HH24:MI') AS jam_tutup
         FROM public.sekolah
         ORDER BY dibuat_pada ASC
         LIMIT 1`
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total FROM public.profil WHERE peran = 'guru'`
      ),
      pool.query(
        `SELECT id FROM public.profil WHERE peran = 'siswa'`
      ),
      pool.query(
        `SELECT k.id, k.nama_kelas, k.wali_kelas_id, k.tingkat, k.kode_paralel,
                j.kode AS jurusan_kode, j.urutan AS jurusan_urutan,
                p.nama_lengkap AS wali_kelas_nama
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         LEFT JOIN public.profil p ON p.id = k.wali_kelas_id
         ORDER BY k.tingkat ASC, COALESCE(j.urutan, 999) ASC, k.kode_paralel ASC, k.nama_kelas ASC`
      ),
      pool.query(`SELECT kelas_id, siswa_id FROM public.anggota_kelas`),
      pool.query(
        `SELECT siswa_id, status FROM public.presensi WHERE tanggal = $1::date`,
        [todayWIB]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM public.kelas_aktif_mapel
         WHERE COALESCE(is_active, true) = true AND COALESCE(is_archived, false) = false`
      ),
      pool.query(`SELECT id, status FROM public.ujian`),
      pool.query(
        `SELECT kelas_id, COUNT(*)::int AS total
         FROM public.jadwal_kelas
         WHERE COALESCE(is_active, true) = true
           AND LOWER(TRIM(hari)) = LOWER(TRIM($1))
           AND $2::date BETWEEN COALESCE(periode_mulai, '2000-01-01'::date) AND COALESCE(periode_selesai, '2099-12-31'::date)
         GROUP BY kelas_id`,
        [todayDayName, todayWIB]
      ),
      pool
        .query(
          `SELECT id, judul, deskripsi, kategori, tanggal::text AS tanggal, jam_mulai::text AS jam_mulai, jam_selesai::text AS jam_selesai, lokasi
           FROM public.agenda_akademik
           ORDER BY tanggal ASC`
        )
        .catch(() => ({ rows: [] as any[] })),
    ]);

    const sekolahRow = sekolahRes.rows[0];
    const sekolah = {
      id: sekolahRow?.id ? String(sekolahRow.id) : "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      nama: sekolahRow?.nama ? String(sekolahRow.nama) : "SMK Muhammadiyah 1",
      jam_masuk: formatShortTime(sekolahRow?.jam_masuk, "07:00"),
      jam_terlambat: formatShortTime(sekolahRow?.jam_terlambat, "07:15"),
      jam_tutup: formatShortTime(sekolahRow?.jam_tutup, "08:00"),
    };

    const studentIds = new Set(siswaRes.rows.map((s: any) => String(s.id)));
    const presensiByStudent = new Map<
      string,
      { category: "hadir" | "izin" | "sakit" | "alpha"; isTerlambat: boolean }
    >();

    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpha = 0;

    presensiRes.rows.forEach((p: any) => {
      const sId = String(p.siswa_id);
      if (!studentIds.has(sId)) return;
      const parsed = classifyAttendance(p.status);
      presensiByStudent.set(sId, parsed);
      if (parsed.category === "hadir") {
        hadir++;
        if (parsed.isTerlambat) terlambat++;
      } else if (parsed.category === "izin") {
        izin++;
      } else if (parsed.category === "sakit") {
        sakit++;
      } else {
        alpha++;
      }
    });

    const totalSiswa = studentIds.size;
    const belumAbsen = Math.max(0, totalSiswa - presensiByStudent.size);

    const studentsInKelas = new Map<string, Set<string>>();
    const assignedStudentIds = new Set<string>();
    anggotaRes.rows.forEach((row: any) => {
      const sId = String(row.siswa_id);
      const kId = String(row.kelas_id);
      if (!studentIds.has(sId)) return;
      assignedStudentIds.add(sId);
      const set = studentsInKelas.get(kId) || new Set<string>();
      set.add(sId);
      studentsInKelas.set(kId, set);
    });

    const studentsWithoutKelasCount = Array.from(studentIds).filter(
      (id) => !assignedStudentIds.has(id)
    ).length;

    const jadwalCountByKelas = new Map<string, number>();
    jadwalTodayRes.rows.forEach((r: any) => {
      if (r.kelas_id) jadwalCountByKelas.set(String(r.kelas_id), Number(r.total || 0));
    });

    const kelasSummary = kelasRes.rows.map((k: any) => {
      const kId = String(k.id);
      const members = Array.from(studentsInKelas.get(kId) || []);
      const hadirCount = members.filter(
        (id) => presensiByStudent.get(id)?.category === "hadir"
      ).length;
      const terlambatCount = members.filter(
        (id) => presensiByStudent.get(id)?.isTerlambat
      ).length;
      return {
        id: kId,
        nama_kelas: String(k.nama_kelas),
        waliKelasNama: k.wali_kelas_nama ? String(k.wali_kelas_nama) : null,
        totalSiswa: members.length,
        hadirHariIni: hadirCount,
        terlambatHariIni: terlambatCount,
        jadwalHariIniCount: jadwalCountByKelas.get(kId) || 0,
      };
    });

    const ujianRows = ujianRes.rows || [];
    const activeUjianCount = ujianRows.filter(
      (u: any) => u.status === "dipublikasi" || u.status === "aktif"
    ).length;
    const isWeekend = todayDayName === "Sabtu" || todayDayName === "Minggu";

    // Agenda terdekat (>= hari ini WIB)
    const mergedAgendas = filterAgendasExcludingInactiveClasses(
      mergeDbAndStoredAgendas(agendaRes.rows || []),
      isClassIdentifierHidden
    );
    const upcomingAgendas = mergedAgendas
      .filter((a) => String(a.tanggal || "") >= todayWIB)
      .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)))
      .slice(0, 5)
      .map((a) => ({
        id: String(a.id),
        judul: String(a.judul),
        kategori: String(a.kategori || "agenda"),
        tanggal: String(a.tanggal),
        jam: String(a.jam || a.jam_mulai || "Waktu KBM"),
        lokasi: String(a.lokasi || "Sekolah"),
      }));

    return NextResponse.json({
      success: true,
      tanggal: todayWIB,
      hari: todayDayName,
      sekolah,
      stats: {
        totalGuru: Number(guruRes.rows[0]?.total || 0),
        totalKelas: kelasRes.rows.length,
        totalSiswa,
        totalMapelAktif: Number(mapelRes.rows[0]?.total || 0),
        totalUjian: ujianRows.length,
        activeUjianCount,
        presensiHariIni: {
          hadir,
          terlambat,
          izin,
          sakit,
          alpha,
          belumAbsen,
        },
      },
      kelasSummary,
      upcomingAgendas,
      alerts: {
        studentsWithoutKelasCount,
        kelasWithoutWaliNames: kelasSummary
          .filter((k) => !k.waliKelasNama)
          .map((k) => k.nama_kelas),
        kelasWithoutJadwalTodayNames: isWeekend
          ? []
          : kelasSummary
              .filter((k) => k.jadwalHariIniCount === 0)
              .map((k) => k.nama_kelas),
      },
    });
  } catch (err: any) {
    console.error("[ADMIN OVERVIEW ERROR]", err);
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}
