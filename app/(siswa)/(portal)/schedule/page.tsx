import { createClient } from "@/lib/supabase/server";
import { getDbPool } from "@/lib/db";
import { getWIBDateString } from "@/lib/streak";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { normalizeKbmDay } from "@/lib/jadwal-projection";
import ScheduleClient from "@/app/(siswa)/schedule/ScheduleClient";

export default async function SchedulePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let userProfile = {
    nama_lengkap: "Siswa Thinksy",
    email: "",
  };

  let schedules: Array<{
    id: string;
    subject: string;
    teacher: string;
    day: string;
    startTime: string;
    endTime: string;
    time: string;
    room: string;
  }> = [];

  if (user) {
    const { data: profil } = await supabase
      .from("profil")
      .select("nama_lengkap")
      .eq("id", user.id)
      .maybeSingle();

    userProfile = {
      nama_lengkap:
        profil?.nama_lengkap || user.email?.split("@")[0] || "Siswa Thinksy",
      email: user.email || "",
    };

    try {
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

      if (userKelasId) {
        const { rows: dbSchedules } = await pool.query(
          `SELECT
             jk.id,
             jk.mata_pelajaran,
             COALESCE(NULLIF(TRIM(p.nama_lengkap), ''), jk.nama_guru) AS nama_guru,
             jk.hari,
             to_char(jk.jam_mulai, 'HH24:MI') AS jam_mulai,
             to_char(jk.jam_selesai, 'HH24:MI') AS jam_selesai,
             jk.ruangan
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

        schedules = dbSchedules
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
          }));
      }
    } catch (err) {
      console.warn("[STUDENT SCHEDULE PAGE QUERY WARNING]", err);
    }
  }

  return (
    <ScheduleClient
      userProfile={userProfile}
      initialSchedules={schedules}
    />
  );
}
