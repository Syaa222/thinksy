import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const url = new URL(req.url);
    const mapelId = (url.searchParams.get("mapelId") || "").trim();
    const subjectCode = (url.searchParams.get("subjectCode") || "").trim();

    if (!mapelId && !subjectCode) {
      return NextResponse.json({
        success: true,
        teachers: [
          {
            id: auth.user.id,
            name: auth.profil.nama_lengkap || "Guru Pengampu",
            role: "Guru Pengampu",
          },
        ],
        students: [],
      });
    }

    const pool = getDbPool();

    // Cari mapel di kelas_aktif_mapel berdasarkan id / client_key / kode_mapel
    let mapelRow: any = null;
    try {
      const condParts: string[] = [];
      const params: any[] = [];
      if (mapelId) {
        params.push(mapelId);
        if (UUID_RE.test(mapelId)) {
          condParts.push(`km.id = $${params.length}::uuid`);
        }
        condParts.push(`LOWER(COALESCE(km.client_key, '')) = LOWER($${params.length})`);
      }
      if (subjectCode) {
        params.push(subjectCode);
        condParts.push(`LOWER(COALESCE(km.kode_mapel, '')) = LOWER($${params.length})`);
      }

      if (condParts.length > 0) {
        const { rows } = await pool.query(
          `SELECT km.id, km.guru_id, km.guru_pengampu,
                  COALESCE(NULLIF(TRIM(gp.nama_lengkap), ''), NULLIF(TRIM(km.guru_pengampu), ''), 'Guru Pengampu') AS resolved_guru_nama
           FROM public.kelas_aktif_mapel km
           LEFT JOIN public.profil gp ON gp.id = km.guru_id
           WHERE ${condParts.join(" OR ")}
           LIMIT 1`,
          params
        );
        mapelRow = rows[0] || null;
      }
    } catch {}

    const teacherName =
      mapelRow?.resolved_guru_nama ||
      auth.profil.nama_lengkap ||
      "Guru Pengampu";

    const teachers = [
      {
        id: mapelRow?.guru_id || auth.user.id,
        name: String(teacherName),
        role: "Guru Pengampu",
      },
    ];

    // Jika mapel belum ada di DB atau belum ada siswa di anggota_mapel -> 0 students (clear)
    if (!mapelRow?.id) {
      return NextResponse.json({
        success: true,
        teachers,
        students: [],
      });
    }

    const { rows: memberRows } = await pool.query(
      `SELECT p.id, p.nama_lengkap, p.nisn, p.foto_url,
              COALESCE(k.nama_kelas, p.jurusan, '-') AS nama_kelas,
              am.dibuat_pada AS joined_at
       FROM public.anggota_mapel am
       JOIN public.profil p ON p.id = am.siswa_id
       LEFT JOIN LATERAL (
         SELECT k2.nama_kelas
         FROM public.anggota_kelas ak
         JOIN public.kelas k2 ON k2.id = ak.kelas_id
         WHERE ak.siswa_id = p.id
         ORDER BY ak.dibuat_pada DESC
         LIMIT 1
       ) k ON true
       WHERE am.mapel_id = $1::uuid
         AND p.peran = 'siswa'
       ORDER BY am.dibuat_pada DESC`,
      [mapelRow.id]
    );

    const students = memberRows.map((r: any) => ({
      id: String(r.id),
      name: String(r.nama_lengkap || "Siswa"),
      nisn: String(r.nisn || "-"),
      kelas: String(r.nama_kelas || "-"),
      points: 0,
      hadir: true,
      online: false,
      foto: r.foto_url || null,
      joinedAt: r.joined_at || null,
    }));

    return NextResponse.json({
      success: true,
      teachers,
      students,
    });
  } catch (err: any) {
    console.error("[MAPEL MEMBERS GET ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memuat anggota mapel." },
      { status: 500 }
    );
  }
}
