import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";

export const dynamic = "force-dynamic";

async function ensurePengaturanColumns() {
  const pool = getDbPool();
  await pool.query(`
    ALTER TABLE public.sekolah
      ADD COLUMN IF NOT EXISTS tahun_ajaran TEXT DEFAULT '2026/2027',
      ADD COLUMN IF NOT EXISTS semester_aktif INT DEFAULT 1,
      ADD COLUMN IF NOT EXISTS kkm_standar INT DEFAULT 75,
      ADD COLUMN IF NOT EXISTS alamat TEXT DEFAULT '';
  `);
}

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensurePengaturanColumns();
    const pool = getDbPool();
    const { rows } = await pool.query(`
      SELECT id, nama, tahun_ajaran, semester_aktif, kkm_standar, alamat
      FROM public.sekolah
      ORDER BY dibuat_pada ASC
      LIMIT 1
    `);

    const s = rows[0];
    return NextResponse.json({
      success: true,
      pengaturan: {
        id: s?.id || null,
        nama: String(s?.nama || "SMK Muhammadiyah 1"),
        tahun_ajaran: String(s?.tahun_ajaran || "2026/2027"),
        semester_aktif: Number(s?.semester_aktif) === 2 ? 2 : 1,
        kkm_standar: Number(s?.kkm_standar) || 75,
        alamat: String(s?.alamat || ""),
      },
    });
  } catch (err: any) {
    console.error("[ADMIN PENGATURAN GET ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Gagal memuat pengaturan sekolah." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensurePengaturanColumns();
    const pool = getDbPool();
    const body = await req.json().catch(() => ({}));

    const nama = String(body.nama || "").trim();
    const tahunAjaran = String(body.tahun_ajaran || "2026/2027").trim();
    const semesterAktif = Number(body.semester_aktif) === 2 ? 2 : 1;
    const kkmStandar = Math.max(0, Math.min(100, Number(body.kkm_standar) || 75));
    const alamat = String(body.alamat || "").trim();

    if (!nama) {
      return NextResponse.json({ error: "Nama sekolah wajib diisi." }, { status: 400 });
    }

    const { rows } = await pool.query(
      `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1`
    );
    const sekolahId = rows[0]?.id;
    if (!sekolahId) {
      return NextResponse.json({ error: "Data sekolah belum tersedia." }, { status: 404 });
    }

    await pool.query(
      `UPDATE public.sekolah
       SET nama = $2, tahun_ajaran = $3, semester_aktif = $4, kkm_standar = $5, alamat = $6
       WHERE id = $1::uuid`,
      [sekolahId, nama, tahunAjaran, semesterAktif, kkmStandar, alamat]
    );

    return NextResponse.json({
      success: true,
      message: "Pengaturan sekolah berhasil disimpan!",
      pengaturan: {
        id: sekolahId,
        nama,
        tahun_ajaran: tahunAjaran,
        semester_aktif: semesterAktif,
        kkm_standar: kkmStandar,
        alamat,
      },
    });
  } catch (err: any) {
    console.error("[ADMIN PENGATURAN PATCH ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Gagal menyimpan pengaturan sekolah." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  // Broadcast Pengumuman Sekolah ke Guru / Siswa / Semua
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const judul = String(body.judul || "").trim();
    const pesan = String(body.pesan || "").trim();
    const target = String(body.target || "all"); // "all" | "guru" | "siswa"

    if (!judul || !pesan) {
      return NextResponse.json(
        { error: "Judul dan isi pengumuman wajib diisi." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    let userSql = `SELECT id FROM public.profil WHERE peran IN ('guru', 'siswa')`;
    if (target === "guru") {
      userSql = `SELECT id FROM public.profil WHERE peran = 'guru'`;
    } else if (target === "siswa") {
      userSql = `SELECT id FROM public.profil WHERE peran = 'siswa'`;
    }

    const usersRes = await pool.query(userSql);
    let sentCount = 0;
    for (const u of usersRes.rows || []) {
      await pool.query(
        `INSERT INTO public.notifikasi (user_id, judul, pesan, tipe, dibaca, link_url)
         VALUES ($1, $2, $3, 'info', false, '/dashboard')`,
        [u.id, `📢 ${judul}`, pesan]
      );
      sentCount++;
    }

    return NextResponse.json({
      success: true,
      sentCount,
      message: `Pengumuman berhasil dikirim ke ${sentCount} akun!`,
    });
  } catch (err: any) {
    console.error("[ADMIN BROADCAST PENGUMUMAN ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Gagal mengirim pengumuman." },
      { status: 500 }
    );
  }
}
