import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";

export const dynamic = "force-dynamic";

const ALLOWED_DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function sanitizeDays(input: unknown, fallback = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"]): string[] {
  if (!Array.isArray(input)) return fallback;
  const set = new Set<string>();
  for (const d of input) {
    const clean = String(d || "").trim().toLowerCase();
    const match = ALLOWED_DAYS.find((day) => day.toLowerCase() === clean);
    if (match) set.add(match);
  }
  const result = ALLOWED_DAYS.filter((day) => set.has(day));
  return result.length > 0 ? result : fallback;
}

function normalizeTime(raw?: string | null, fallback = "07:00"): string {
  const s = String(raw || "").trim();
  const m = s.match(/^(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : fallback;
}

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT
         id,
         nama,
         to_char(jam_masuk, 'HH24:MI') AS jam_masuk,
         to_char(jam_terlambat, 'HH24:MI') AS jam_terlambat,
         to_char(jam_tutup, 'HH24:MI') AS jam_tutup,
         hari_aktif_presensi,
         to_char(jam_masuk_guru, 'HH24:MI') AS jam_masuk_guru,
         to_char(jam_terlambat_guru, 'HH24:MI') AS jam_terlambat_guru,
         to_char(jam_pulang_guru, 'HH24:MI') AS jam_pulang_guru,
         hari_aktif_guru
       FROM public.sekolah
       ORDER BY dibuat_pada ASC
       LIMIT 1`
    );

    const row = rows[0];
    return NextResponse.json({
      success: true,
      sekolahId: row?.id ? String(row.id) : null,
      sekolahNama: row?.nama ? String(row.nama) : "SMK Muhammadiyah 1",
      siswa: {
        jam_masuk: normalizeTime(row?.jam_masuk, "07:00"),
        jam_terlambat: normalizeTime(row?.jam_terlambat, "07:15"),
        jam_tutup: normalizeTime(row?.jam_tutup, "08:00"),
        hari_aktif: sanitizeDays(row?.hari_aktif_presensi),
      },
      pegawai: {
        jam_masuk: normalizeTime(row?.jam_masuk_guru, "07:00"),
        jam_terlambat: normalizeTime(row?.jam_terlambat_guru, "07:15"),
        jam_pulang: normalizeTime(row?.jam_pulang_guru, "15:00"),
        hari_aktif: sanitizeDays(row?.hari_aktif_guru),
      },
    });
  } catch (err: any) {
    console.error("[ADMIN PRESENSI CONFIG GET ERROR]", err);
    return NextResponse.json({ error: err.message || "Gagal memuat pengaturan presensi." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const target = body.target === "pegawai" ? "pegawai" : "siswa";
    const pool = getDbPool();

    const { rows: sekRows } = await pool.query(
      `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1`
    );
    const sekolahId = sekRows[0]?.id;
    if (!sekolahId) {
      return NextResponse.json({ error: "Data sekolah belum tersedia." }, { status: 404 });
    }

    if (target === "siswa") {
      const jamMasuk = normalizeTime(body.jam_masuk, "07:00");
      const jamTerlambat = normalizeTime(body.jam_terlambat, "07:15");
      const jamTutup = normalizeTime(body.jam_tutup, "08:00");
      const hariAktif = sanitizeDays(body.hari_aktif);
      const notifyStudents = body.notify_students !== false;

      if (jamMasuk > jamTerlambat || jamTerlambat > jamTutup) {
        return NextResponse.json(
          {
            error:
              "Urutan jam tidak valid: Jam Masuk harus ≤ Batas Tepat Waktu ≤ Jam Tutup Presensi.",
          },
          { status: 400 }
        );
      }

      await pool.query(
        `UPDATE public.sekolah
         SET
           jam_masuk = $2::time,
           jam_terlambat = $3::time,
           jam_tutup = $4::time,
           hari_aktif_presensi = $5::jsonb
         WHERE id = $1::uuid`,
        [sekolahId, `${jamMasuk}:00`, `${jamTerlambat}:00`, `${jamTutup}:00`, JSON.stringify(hariAktif)]
      );

      // Kirim notifikasi langsung ke semua akun siswa agar jadwal terbaru langsung tampil di lonceng siswa
      let notifiedCount = 0;
      if (notifyStudents) {
        try {
          const stuRes = await pool.query(
            `SELECT id FROM public.profil WHERE peran = 'siswa'`
          );
          const notifJudul = "Jadwal Presensi Harian Diperbarui";
          const notifPesan = `Admin Sekolah mengatur presensi harian: Tepat waktu s/d ${jamTerlambat} WIB, batas tutup ${jamTutup} WIB. Hari aktif: ${hariAktif.join(", ")}.`;
          for (const st of stuRes.rows || []) {
            await pool.query(
              `INSERT INTO public.notifikasi (user_id, judul, pesan, tipe, dibaca, link_url)
               VALUES ($1, $2, $3, 'presensi', false, '/dashboard')`,
              [st.id, notifJudul, notifPesan]
            );
            notifiedCount++;
          }
        } catch (notifErr) {
          console.warn("[PRESENSI CONFIG NOTIF WARNING]", notifErr);
        }
      }

      return NextResponse.json({
        success: true,
        notifiedCount,
        message:
          notifiedCount > 0
            ? `Pengaturan presensi disimpan & notifikasi terkirim ke ${notifiedCount} siswa!`
            : "Pengaturan jadwal presensi siswa berhasil disimpan ke database.",
        siswa: {
          jam_masuk: jamMasuk,
          jam_terlambat: jamTerlambat,
          jam_tutup: jamTutup,
          hari_aktif: hariAktif,
        },
      });
    }

    const jamMasukGuru = normalizeTime(body.jam_masuk, "07:00");
    const jamTerlambatGuru = normalizeTime(body.jam_terlambat, "07:15");
    const jamPulangGuru = normalizeTime(body.jam_pulang, "15:00");
    const hariAktifGuru = sanitizeDays(body.hari_aktif);

    await pool.query(
      `UPDATE public.sekolah
       SET
         jam_masuk_guru = $2::time,
         jam_terlambat_guru = $3::time,
         jam_pulang_guru = $4::time,
         hari_aktif_guru = $5::jsonb
       WHERE id = $1::uuid`,
      [
        sekolahId,
        `${jamMasukGuru}:00`,
        `${jamTerlambatGuru}:00`,
        `${jamPulangGuru}:00`,
        JSON.stringify(hariAktifGuru),
      ]
    );

    return NextResponse.json({
      success: true,
      message: "Pengaturan jadwal absensi guru & staf berhasil disimpan.",
      pegawai: {
        jam_masuk: jamMasukGuru,
        jam_terlambat: jamTerlambatGuru,
        jam_pulang: jamPulangGuru,
        hari_aktif: hariAktifGuru,
      },
    });
  } catch (err: any) {
    console.error("[ADMIN PRESENSI CONFIG PATCH ERROR]", err);
    return NextResponse.json({ error: err.message || "Gagal menyimpan pengaturan presensi." }, { status: 500 });
  }
}
