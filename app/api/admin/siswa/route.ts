import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import {
  parseTingkatFromNamaKelas,
  sortKelasItems,
} from "@/lib/jurusan-kelas-utils";

export const dynamic = "force-dynamic";

function computeStudentCompleteness(row: any): {
  filled: number;
  total: number;
  percent: number;
  missing: string[];
} {
  const checks: Array<{ label: string; ok: boolean }> = [
    { label: "Nama Lengkap", ok: Boolean(row.nama_lengkap && String(row.nama_lengkap).trim()) },
    { label: "NISN", ok: Boolean(row.nisn && String(row.nisn).trim()) },
    { label: "Kelas", ok: Boolean(row.kelas_id) },
    { label: "Jenis Kelamin", ok: Boolean(row.jenis_kelamin && String(row.jenis_kelamin).trim()) },
    { label: "TTL", ok: Boolean(row.tempat_lahir && row.tanggal_lahir) },
    { label: "No. WA", ok: Boolean(row.no_wa && String(row.no_wa).trim()) },
  ];
  const filled = checks.filter((c) => c.ok).length;
  const total = checks.length;
  const missing = checks.filter((c) => !c.ok).map((c) => c.label);
  return {
    filled,
    total,
    percent: Math.round((filled / total) * 100),
    missing,
  };
}

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();

    const [{ rows: studentRows }, { rows: kelasRows }] = await Promise.all([
      pool.query(
        `SELECT
           p.id,
           p.nama_lengkap,
           u.email,
           p.nisn,
           p.nis,
           p.jenis_kelamin,
           p.tempat_lahir,
           p.tanggal_lahir,
           p.no_wa,
           p.jurusan,
           p.tahun_ajaran,
           p.foto_url,
           p.poin,
           p.streak,
           p.dibuat_pada,
           ak.kelas_id,
           k.nama_kelas,
           COALESCE(am_cnt.mapel_count, 0)::int AS mapel_count
         FROM public.profil p
         LEFT JOIN auth.users u ON u.id = p.id
         LEFT JOIN LATERAL (
           SELECT kelas_id FROM public.anggota_kelas
           WHERE siswa_id = p.id
           ORDER BY dibuat_pada DESC
           LIMIT 1
         ) ak ON true
         LEFT JOIN public.kelas k ON k.id = ak.kelas_id
         LEFT JOIN (
           SELECT siswa_id, COUNT(*)::int AS mapel_count
           FROM public.anggota_mapel
           GROUP BY siswa_id
         ) am_cnt ON am_cnt.siswa_id = p.id
         WHERE p.peran = 'siswa'
         ORDER BY k.nama_kelas ASC NULLS LAST, p.nama_lengkap ASC`
      ),
      pool.query(
        `SELECT k.id, k.nama_kelas, k.tingkat, k.kode_paralel,
                j.kode AS jurusan_kode, j.urutan AS jurusan_urutan
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id`
      ),
    ]);

    const students = studentRows.map((row: any) => {
      const completeness = computeStudentCompleteness(row);
      return {
        id: String(row.id),
        nama_lengkap: String(row.nama_lengkap || "Siswa"),
        email: row.email ? String(row.email) : "",
        nisn: row.nisn ? String(row.nisn) : "",
        nis: row.nis ? String(row.nis) : "",
        jenis_kelamin: row.jenis_kelamin ? String(row.jenis_kelamin) : "",
        tempat_lahir: row.tempat_lahir ? String(row.tempat_lahir) : "",
        tanggal_lahir: row.tanggal_lahir ? String(row.tanggal_lahir) : "",
        no_wa: row.no_wa ? String(row.no_wa) : "",
        jurusan: row.jurusan ? String(row.jurusan) : "",
        tahun_ajaran: row.tahun_ajaran ? String(row.tahun_ajaran) : "",
        foto_url: row.foto_url ? String(row.foto_url) : null,
        poin: Number(row.poin || 0),
        streak: Number(row.streak || 0),
        kelas_id: row.kelas_id ? String(row.kelas_id) : "",
        nama_kelas: row.nama_kelas ? String(row.nama_kelas) : "",
        mapel_count: Number(row.mapel_count || 0),
        completeness,
      };
    });

    const sortedAvailableKelas = sortKelasItems(
      kelasRows.map((k: any) => ({
        id: String(k.id),
        nama_kelas: String(k.nama_kelas),
        tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
        jurusan_kode: k.jurusan_kode ? String(k.jurusan_kode) : "",
        jurusan_urutan: k.jurusan_urutan != null ? Number(k.jurusan_urutan) : 999,
        kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
      }))
    );

    return NextResponse.json({
      success: true,
      students,
      availableKelas: sortedAvailableKelas.map((k) => ({
        id: k.id,
        nama_kelas: k.nama_kelas,
        tingkat: k.tingkat,
        jurusan_kode: k.jurusan_kode,
      })),
    });
  } catch (err: any) {
    console.error("[ADMIN SISWA GET ERROR]", err);
    return NextResponse.json({ error: err.message || "Gagal memuat data siswa." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const {
      id,
      nama_lengkap,
      nisn,
      nis,
      jenis_kelamin,
      tempat_lahir,
      tanggal_lahir,
      no_wa,
      jurusan,
      tahun_ajaran,
      kelas_id,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "ID siswa wajib disertakan." }, { status: 400 });
    }
    if (!nama_lengkap || !String(nama_lengkap).trim()) {
      return NextResponse.json({ error: "Nama lengkap siswa wajib diisi." }, { status: 400 });
    }

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();

    // Sinkronkan profil.jurusan otomatis dengan kelas baru jika kelas_id diubah
    let resolvedJurusan = jurusan ? String(jurusan).trim() : null;
    if (kelas_id && String(kelas_id).trim()) {
      const { rows: kInfo } = await pool.query(
        `SELECT k.nama_kelas, j.kode AS jurusan_kode
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         WHERE k.id = $1::uuid
         LIMIT 1`,
        [String(kelas_id).trim()]
      );
      if (kInfo[0]) {
        resolvedJurusan =
          String(kInfo[0].jurusan_kode || kInfo[0].nama_kelas || "").trim() ||
          resolvedJurusan;
      }
    }

    const { rows: updated } = await pool.query(
      `UPDATE public.profil
       SET
         nama_lengkap = $2,
         nisn = $3,
         nis = $4,
         jenis_kelamin = $5,
         tempat_lahir = $6,
         tanggal_lahir = $7,
         no_wa = $8,
         jurusan = $9,
         tahun_ajaran = $10,
         diperbarui_pada = now()
       WHERE id = $1::uuid AND peran = 'siswa'
       RETURNING id, nama_lengkap`,
      [
        id,
        String(nama_lengkap).trim(),
        nisn ? String(nisn).trim() : null,
        nis ? String(nis).trim() : null,
        jenis_kelamin ? String(jenis_kelamin).trim() : null,
        tempat_lahir ? String(tempat_lahir).trim() : null,
        tanggal_lahir ? String(tanggal_lahir).trim() : null,
        no_wa ? String(no_wa).trim() : null,
        resolvedJurusan,
        tahun_ajaran ? String(tahun_ajaran).trim() : null,
      ]
    );

    if (!updated[0]) {
      return NextResponse.json({ error: "Data siswa tidak ditemukan." }, { status: 404 });
    }

    // Perbarui penempatan kelas rombel jika kelas_id dikirim
    if (kelas_id !== undefined) {
      await pool.query(`DELETE FROM public.anggota_kelas WHERE siswa_id = $1::uuid`, [id]);
      if (kelas_id && String(kelas_id).trim()) {
        await pool.query(
          `INSERT INTO public.anggota_kelas (kelas_id, siswa_id)
           VALUES ($1::uuid, $2::uuid)
           ON CONFLICT (kelas_id, siswa_id) DO NOTHING`,
          [String(kelas_id).trim(), id]
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: `Data siswa ${updated[0].nama_lengkap} berhasil diperbarui.`,
    });
  } catch (err: any) {
    console.error("[ADMIN SISWA PATCH ERROR]", err);
    return NextResponse.json({ error: err.message || "Gagal memperbarui data siswa." }, { status: 500 });
  }
}
