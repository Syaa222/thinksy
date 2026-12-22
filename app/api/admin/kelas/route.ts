import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import {
  parseTingkatFromNamaKelas,
  sortKelasItems,
} from "@/lib/jurusan-kelas-utils";

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();

    const [{ rows: kelasRows }, { rows: anggotaRows }] = await Promise.all([
      pool.query(
        `SELECT k.id, k.nama_kelas, k.sekolah_id, k.wali_kelas_id,
                k.jurusan_id, k.tingkat, k.kode_paralel,
                j.kode AS jurusan_kode, j.nama_lengkap AS jurusan_nama, j.urutan AS jurusan_urutan
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id`
      ),
      pool.query(
        `SELECT ak.kelas_id, COUNT(*)::int AS total_siswa
         FROM public.anggota_kelas ak
         JOIN public.profil p ON p.id = ak.siswa_id AND p.peran = 'siswa'
         GROUP BY ak.kelas_id`
      ),
    ]);

    const countMap = new Map<string, number>();
    anggotaRows.forEach((row: any) => {
      if (row.kelas_id) {
        countMap.set(String(row.kelas_id), Number(row.total_siswa || 0));
      }
    });

    const classes = sortKelasItems(
      kelasRows.map((k: any) => ({
        id: String(k.id),
        nama_kelas: String(k.nama_kelas),
        jurusan_id: k.jurusan_id ? String(k.jurusan_id) : null,
        jurusan_kode: k.jurusan_kode ? String(k.jurusan_kode) : "",
        jurusan_nama: k.jurusan_nama ? String(k.jurusan_nama) : "",
        jurusan_urutan: k.jurusan_urutan != null ? Number(k.jurusan_urutan) : 999,
        tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
        kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
        total_siswa: countMap.get(String(k.id)) || 0,
      }))
    );

    return NextResponse.json({ success: true, classes });
  } catch (err: any) {
    console.error("[ADMIN KELAS LIST ERROR]", err);
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}
