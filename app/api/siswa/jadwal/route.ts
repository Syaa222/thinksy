import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDbPool } from "@/lib/db";
import { getWIBDateString } from "@/lib/streak";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { normalizeKbmDay } from "@/lib/jadwal-projection";

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ schedules: [] });
    }

    await ensureJadwalAndPresensiSchema();
    const pool = getDbPool();
    const todayWIB = getWIBDateString();

    const { rows: memberRows } = await pool.query(
      `SELECT kelas_id FROM public.anggota_kelas WHERE siswa_id = $1::uuid LIMIT 1`,
      [user.id]
    );
    const userKelasId = memberRows[0]?.kelas_id
      ? String(memberRows[0].kelas_id)
      : null;

    if (!userKelasId) {
      return NextResponse.json({ schedules: [] });
    }

    const { rows: dbSchedules } = await pool.query(
      `SELECT
         jk.id,
         jk.mata_pelajaran,
         COALESCE(NULLIF(TRIM(p.nama_lengkap), ''), jk.nama_guru) AS nama_guru,
         jk.hari,
         to_char(jk.jam_mulai, 'HH24:MI') AS jam_mulai,
         to_char(jk.jam_selesai, 'HH24:MI') AS jam_selesai,
         jk.ruangan,
         COALESCE(jk.tahun_ajaran, '2026/2027') AS tahun_ajaran,
         COALESCE(jk.periode_mulai::text, '2026-07-01') AS periode_mulai,
         COALESCE(jk.periode_selesai::text, '2027-06-30') AS periode_selesai
       FROM public.jadwal_kelas jk
       LEFT JOIN public.profil p ON p.id = jk.guru_id
       WHERE jk.kelas_id = $1::uuid
         AND COALESCE(jk.is_active, true) = true
         AND $2::date BETWEEN COALESCE(jk.periode_mulai, '2000-01-01'::date)
                          AND COALESCE(jk.periode_selesai, '2099-12-31'::date)
       ORDER BY
         array_position(ARRAY['senin','selasa','rabu','kamis','jumat'], LOWER(TRIM(jk.hari))),
         jk.jam_mulai ASC`,
      [userKelasId, todayWIB]
    );

    const formattedSchedules = dbSchedules
      .filter((s: any) => Boolean(normalizeKbmDay(s.hari)))
      .map((s: any) => ({
        id: String(s.id),
        subject: String(s.mata_pelajaran),
        teacher: String(s.nama_guru || "Guru Pengajar"),
        day: normalizeKbmDay(s.hari) || "Senin",
        startTime: String(s.jam_mulai || "07:30"),
        endTime: String(s.jam_selesai || "09:00"),
        time: `${String(s.jam_mulai || "07:30")} - ${String(
          s.jam_selesai || "09:00"
        )} WIB`,
        room: String(s.ruangan || "Ruang Kelas"),
        tahunAjaran: String(s.tahun_ajaran || "2026/2027"),
        periodeMulai: String(s.periode_mulai || "2026-07-01").slice(0, 10),
        periodeSelesai: String(s.periode_selesai || "2027-06-30").slice(0, 10),
      }));

    return NextResponse.json({ schedules: formattedSchedules });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
