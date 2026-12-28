import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";

function extractTingkatFromNamaKelas(namaKelas?: string | null): 10 | 11 | 12 {
  const up = String(namaKelas || "").toUpperCase().trim();
  if (/^XII\b|\b12\b/.test(up)) return 12;
  if (/^XI\b|\b11\b/.test(up)) return 11;
  return 10;
}

function extractJurusanFromNamaKelas(namaKelas?: string | null): string {
  const up = String(namaKelas || "").toUpperCase();
  const known = ["TKR", "TSM", "RPL", "DKV", "ANIMASI", "PBS"];
  for (const j of known) {
    if (up.includes(j)) return j;
  }
  return "UMUM";
}

export async function GET() {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const pool = getDbPool();

    // 1. Ambil semua siswa beserta nama kelasnya
    const stuRes = await pool.query(`
      SELECT DISTINCT ON (p.id)
        p.id,
        p.nama_lengkap,
        p.nisn,
        p.foto_profil,
        k.nama_kelas
      FROM public.profil p
      LEFT JOIN public.anggota_kelas ak ON ak.siswa_id = p.id
      LEFT JOIN public.kelas k ON k.id = ak.kelas_id
      WHERE p.peran = 'siswa'
      ORDER BY p.id, k.nama_kelas ASC NULLS LAST
    `);

    // 2. Ambil semua sesi kuis yang sudah selesai beserta info bab
    const sesiRes = await pool.query(`
      SELECT
        s.id,
        s.siswa_id,
        s.bab_id,
        s.skor_akhir,
        s.status_sesi,
        s.selesai_pada,
        s.mulai_pada,
        b.judul AS bab_judul,
        b.mapel AS bab_mapel,
        b.kelas AS bab_kelas,
        b.semester AS bab_semester,
        b.urutan AS bab_urutan
      FROM public.sesi s
      LEFT JOIN public.bab b ON b.id = s.bab_id
      WHERE s.status_sesi = 'selesai'
        AND COALESCE(b.kelas, 10) <> 8
      ORDER BY COALESCE(s.selesai_pada, s.mulai_pada) DESC
    `);

    const sesiByStudent = new Map<string, any[]>();
    for (const row of sesiRes.rows) {
      const sid = String(row.siswa_id);
      const arr = sesiByStudent.get(sid) || [];
      arr.push({
        sesiId: String(row.id),
        babId: String(row.bab_id || ""),
        babJudul: String(row.bab_judul || "Kuis Bab"),
        mapel: String(row.bab_mapel || "Mata Pelajaran"),
        semester: Number(row.bab_semester) || 1,
        skor: row.skor_akhir !== null ? Math.round(Number(row.skor_akhir)) : 0,
        selesaiPada: row.selesai_pada || row.mulai_pada,
      });
      sesiByStudent.set(sid, arr);
    }

    const students = (stuRes.rows || []).map((st: any) => {
      const namaKelas = String(st.nama_kelas || "X UMUM").trim();
      const tingkat = extractTingkatFromNamaKelas(namaKelas);
      const jurusan = extractJurusanFromNamaKelas(namaKelas);
      const submissions = sesiByStudent.get(String(st.id)) || [];
      const avgScore =
        submissions.length > 0
          ? Math.round(
              submissions.reduce((acc, item) => acc + Number(item.skor || 0), 0) /
                submissions.length
            )
          : null;

      return {
        id: String(st.id),
        namaLengkap: String(st.nama_lengkap || "Siswa"),
        nisn: String(st.nisn || "-"),
        fotoProfil: st.foto_profil ? String(st.foto_profil) : null,
        namaKelas,
        tingkat,
        jurusan,
        totalSelesai: submissions.length,
        rataRataNilai: avgScore,
        terakhirDikerjakan: submissions[0]?.selesaiPada || null,
        submissions,
      };
    });

    return NextResponse.json({
      success: true,
      students,
    });
  } catch (err: any) {
    console.error("[GET /api/guru/kuis-monitor ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal memuat data kuis siswa.", students: [] },
      { status: 500 }
    );
  }
}
