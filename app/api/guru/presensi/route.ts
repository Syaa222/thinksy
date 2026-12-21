import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";
import { getTeacherAssignedKelas } from "@/lib/teacher-kelas";
import { getWIBDateString, getWIBDayName } from "@/lib/streak";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";

type UiPresensiStatus = "hadir" | "izin" | "sakit" | "alpha" | "belum_absen";

const STATUS_TO_DB: Record<Exclude<UiPresensiStatus, "belum_absen">, string> = {
  hadir: "Hadir",
  izin: "Izin",
  sakit: "Sakit",
  alpha: "Alpha",
};

function normalizeUiStatus(rawStatus?: string | null): UiPresensiStatus {
  const s = (rawStatus || "").trim().toLowerCase();
  if (!s) return "belum_absen";
  if (s.includes("izin")) return "izin";
  if (s.includes("sakit")) return "sakit";
  if (s.includes("alpa") || s.includes("alpha") || s.includes("tidak hadir")) return "alpha";
  if (s.includes("hadir") || s.includes("terlambat") || s.includes("telat") || s.includes("verifikasi")) {
    return "hadir";
  }
  return "belum_absen";
}

function parseEditableStatus(
  input?: string | null
): Exclude<UiPresensiStatus, "belum_absen"> | null {
  const s = (input || "").trim().toLowerCase();
  if (s === "hadir") return "hadir";
  if (s === "izin") return "izin";
  if (s === "sakit") return "sakit";
  if (s === "alpha" || s === "alpa") return "alpha";
  return null;
}

function formatWibTime(isoOrDate?: string | null): string | null {
  if (!isoOrDate) return null;
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return null;
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${formatted.replace(".", ":")} WIB`;
}

export async function GET(request: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const adminDb = createAdminClient();
    const todayWIB = getWIBDateString();
    const todayDayName = getWIBDayName();
    const { searchParams } = new URL(request.url);
    const requestedKelasId = searchParams.get("kelasId");

    // 1. Ambil daftar kelas yang berhak diatur guru ini hari ini (Wali Kelas / Jadwal Hari Ini)
    const teacherClasses = await getTeacherAssignedKelas(adminDb, auth.user.id, {
      role: auth.profil?.peran,
    });

    if (teacherClasses.length === 0) {
      return NextResponse.json({
        success: true,
        tanggal: todayWIB,
        hari: todayDayName,
        classes: [],
        selectedKelasId: null,
        presensi: [],
      });
    }

    const selectedKelas = requestedKelasId
      ? teacherClasses.find((k) => k.id === requestedKelasId)
      : teacherClasses[0];

    if (requestedKelasId && !selectedKelas) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke kelas ini." },
        { status: 403 }
      );
    }

    const activeKelas = selectedKelas || teacherClasses[0];

    // 2. Ambil anggota siswa dari kelas terpilih
    const { data: anggotaRows, error: anggotaErr } = await adminDb
      .from("anggota_kelas")
      .select(`
        siswa_id,
        profil:siswa_id (
          id,
          nama_lengkap,
          nisn,
          foto_url,
          peran
        )
      `)
      .eq("kelas_id", activeKelas.id);

    if (anggotaErr) {
      return NextResponse.json(
        { error: "Gagal memuat daftar siswa kelas: " + anggotaErr.message },
        { status: 500 }
      );
    }

    const students = (anggotaRows || [])
      .map((row: any) => (Array.isArray(row.profil) ? row.profil[0] : row.profil))
      .filter((p: any) => p && p.peran === "siswa")
      .sort((a: any, b: any) =>
        String(a.nama_lengkap || "").localeCompare(String(b.nama_lengkap || ""), "id")
      );

    const studentIds = students.map((s: any) => s.id);

    // 3. Ambil catatan presensi HARI INI (WIB) untuk siswa di kelas terpilih
    await ensureJadwalAndPresensiSchema();
    const presensiMap = new Map<string, any>();
    if (studentIds.length > 0) {
      const pool = getDbPool();
      const { rows: presensiToday } = await pool.query(
        `SELECT id, siswa_id, tanggal::text AS tanggal, waktu_masuk, status, diperbarui_oleh_nama
         FROM public.presensi
         WHERE tanggal = $1::date AND siswa_id = ANY($2::uuid[])`,
        [todayWIB, studentIds]
      );

      (presensiToday || []).forEach((p: any) => {
        presensiMap.set(String(p.siswa_id), p);
      });
    }

    const presensiList = students.map((s: any) => {
      const pRecord = presensiMap.get(String(s.id));
      const rawStatus = pRecord?.status || null;
      const uiStatus = normalizeUiStatus(rawStatus);
      return {
        id: pRecord?.id ? String(pRecord.id) : null,
        siswa_id: s.id,
        nama_lengkap: s.nama_lengkap || "Siswa",
        nisn: s.nisn || "-",
        foto_url: s.foto_url || null,
        kelas_id: activeKelas.id,
        nama_kelas: activeKelas.nama_kelas,
        tanggal: todayWIB,
        waktu_masuk: pRecord?.waktu_masuk ? formatWibTime(pRecord.waktu_masuk) : null,
        status: uiStatus,
        raw_status: rawStatus || "Belum Absen",
        diperbarui_oleh_nama: pRecord?.diperbarui_oleh_nama
          ? String(pRecord.diperbarui_oleh_nama)
          : null,
        is_terlambat: Boolean(
          rawStatus &&
            (String(rawStatus).toLowerCase().includes("terlambat") ||
              String(rawStatus).toLowerCase().includes("telat"))
        ),
      };
    });

    return NextResponse.json({
      success: true,
      tanggal: todayWIB,
      hari: todayDayName,
      classes: teacherClasses,
      selectedKelasId: activeKelas.id,
      presensi: presensiList,
    });
  } catch (err: any) {
    console.error("[PRESENSI GET ERROR]", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan server: " + err.message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const adminDb = createAdminClient();
    const todayWIB = getWIBDateString();
    const body = await request.json().catch(() => ({}));

    // Guru hanya boleh mengubah presensi pada tanggal HARI INI
    if (body.tanggal && body.tanggal !== todayWIB) {
      return NextResponse.json(
        { error: "Guru hanya diperbolehkan mengubah status presensi untuk hari ini." },
        { status: 400 }
      );
    }

    const kelasId = String(body.kelasId || "").trim();
    if (!kelasId) {
      return NextResponse.json({ error: "kelasId wajib disertakan." }, { status: 400 });
    }

    // Validasi kelas benar-benar berhak diakses guru ini pada hari ini (Wali Kelas / Jadwal Hari Ini)
    const teacherClasses = await getTeacherAssignedKelas(adminDb, auth.user.id, {
      role: auth.profil?.peran,
    });
    const ownedKelas = teacherClasses.find((k) => k.id === kelasId);
    if (!ownedKelas) {
      return NextResponse.json(
        { error: "Anda tidak memiliki jadwal mengajar atau hak perwalian di kelas ini pada hari ini." },
        { status: 403 }
      );
    }

    const rawUpdates: Array<{ siswaId: string; status: string }> = Array.isArray(body.updates)
      ? body.updates
      : body.siswaId && body.status
      ? [{ siswaId: String(body.siswaId), status: String(body.status) }]
      : [];

    if (rawUpdates.length === 0) {
      return NextResponse.json(
        { error: "Minimal satu perubahan status presensi siswa harus dikirim." },
        { status: 400 }
      );
    }

    const parsedUpdates: Array<{
      siswaId: string;
      uiStatus: Exclude<UiPresensiStatus, "belum_absen">;
      dbStatus: string;
    }> = [];

    for (const item of rawUpdates) {
      const validStatus = parseEditableStatus(item.status);
      if (!item.siswaId || !validStatus) {
        return NextResponse.json(
          { error: "Status presensi tidak valid. Gunakan: hadir, izin, sakit, atau alpha." },
          { status: 400 }
        );
      }
      parsedUpdates.push({
        siswaId: String(item.siswaId),
        uiStatus: validStatus,
        dbStatus: STATUS_TO_DB[validStatus],
      });
    }

    const targetIds = Array.from(new Set(parsedUpdates.map((u) => u.siswaId)));

    // Pastikan seluruh siswa memang anggota kelas ini
    const { data: anggotaValid, error: memberErr } = await adminDb
      .from("anggota_kelas")
      .select("siswa_id")
      .eq("kelas_id", ownedKelas.id)
      .in("siswa_id", targetIds);

    if (memberErr) {
      return NextResponse.json(
        { error: "Gagal memverifikasi anggota kelas: " + memberErr.message },
        { status: 500 }
      );
    }

    const validStudentSet = new Set((anggotaValid || []).map((r: any) => String(r.siswa_id)));
    const invalidStudent = targetIds.find((id) => !validStudentSet.has(id));
    if (invalidStudent) {
      return NextResponse.json(
        { error: "Siswa bukan anggota dari kelas yang dipilih." },
        { status: 403 }
      );
    }

    // Simpan perubahan presensi langsung melalui koneksi PostgreSQL server-side (aman dari RLS anon)
    await ensureJadwalAndPresensiSchema();
    const pool = getDbPool();
    const updaterName = auth.profil?.nama_lengkap || "Guru Pengajar";
    const { rows: existingToday } = await pool.query(
      `SELECT siswa_id, waktu_masuk
       FROM public.presensi
       WHERE tanggal = $1::date AND siswa_id = ANY($2::uuid[])`,
      [todayWIB, targetIds]
    );

    const existingWaktuMap = new Map<string, string>();
    (existingToday || []).forEach((row: any) => {
      if (row.waktu_masuk) {
        existingWaktuMap.set(String(row.siswa_id), new Date(row.waktu_masuk).toISOString());
      }
    });

    const nowIso = new Date().toISOString();
    const savedRows: any[] = [];
    for (const u of parsedUpdates) {
      const waktuMasuk = existingWaktuMap.get(u.siswaId) || nowIso;
      const { rows: upserted } = await pool.query(
        `INSERT INTO public.presensi (siswa_id, tanggal, status, waktu_masuk, diperbarui_oleh, diperbarui_oleh_nama)
         VALUES ($1::uuid, $2::date, $3, $4::timestamptz, $5::uuid, $6)
         ON CONFLICT (siswa_id, tanggal) DO UPDATE
         SET status = EXCLUDED.status,
             waktu_masuk = COALESCE(public.presensi.waktu_masuk, EXCLUDED.waktu_masuk),
             diperbarui_oleh = EXCLUDED.diperbarui_oleh,
             diperbarui_oleh_nama = EXCLUDED.diperbarui_oleh_nama
         RETURNING id, siswa_id, tanggal, waktu_masuk, status, diperbarui_oleh_nama`,
        [u.siswaId, todayWIB, u.dbStatus, waktuMasuk, auth.user.id, updaterName]
      );
      if (upserted[0]) savedRows.push(upserted[0]);
    }

    return NextResponse.json({
      success: true,
      tanggal: todayWIB,
      kelasId: ownedKelas.id,
      updatedCount: savedRows.length,
      records: savedRows.map((r: any) => ({
        id: String(r.id),
        siswa_id: String(r.siswa_id),
        status: normalizeUiStatus(r.status),
        raw_status: r.status,
        waktu_masuk: formatWibTime(r.waktu_masuk),
        diperbarui_oleh_nama: r.diperbarui_oleh_nama
          ? String(r.diperbarui_oleh_nama)
          : updaterName,
        is_terlambat: Boolean(
          r.status &&
            (String(r.status).toLowerCase().includes("terlambat") ||
              String(r.status).toLowerCase().includes("telat"))
        ),
      })),
      message:
        parsedUpdates.length === 1
          ? `Status presensi berhasil diperbarui menjadi ${parsedUpdates[0].dbStatus}.`
          : `${savedRows.length} status presensi siswa berhasil disimpan.`,
    });
  } catch (err: any) {
    console.error("[PRESENSI POST ERROR]", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan server: " + err.message },
      { status: 500 }
    );
  }
}
