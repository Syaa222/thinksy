import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import {
  parseTingkatFromNamaKelas,
  sortKelasItems,
} from "@/lib/jurusan-kelas-utils";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SekolahRefItem {
  id: string;
  nama: string;
  npsn: string | null;
  alamat: string | null;
}

export interface KelasRefItem {
  id: string;
  nama_kelas: string;
  sekolah_id: string;
  sekolah_nama: string | null;
  tingkat: number;
  jurusan_id: string | null;
  jurusan_kode: string;
  jurusan_nama: string;
  kode_paralel: string;
  jurusan_urutan?: number;
}

export async function GET(request: Request) {
  try {
    await ensureJurusanAndKelasSchema();

    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") || "all").toLowerCase();
    const rawQuery = (searchParams.get("q") || "").trim();
    const rawSekolahId = (searchParams.get("sekolahId") || "").trim();
    const rawTingkat = Number(searchParams.get("tingkat") || 0);
    const validTingkat = [10, 11, 12].includes(rawTingkat) ? rawTingkat : null;
    const validSekolahId = UUID_REGEX.test(rawSekolahId) ? rawSekolahId : null;
    const likePattern = `%${rawQuery}%`;

    let sekolahList: SekolahRefItem[] = [];
    let kelasList: KelasRefItem[] = [];

    try {
      const pool = getDbPool();

      if (type === "sekolah" || type === "all") {
        const res = await pool.query<SekolahRefItem>(
          `SELECT id, nama, npsn, alamat
           FROM sekolah
           WHERE ($1 = '' OR nama ILIKE $2 OR COALESCE(npsn, '') ILIKE $2)
           ORDER BY nama ASC
           LIMIT 20`,
          [rawQuery, likePattern]
        );
        sekolahList = res.rows || [];
      }

      if (type === "kelas" || type === "all") {
        const res = await pool.query(
          `SELECT
             k.id,
             k.nama_kelas,
             k.sekolah_id,
             k.tingkat,
             k.jurusan_id,
             COALESCE(k.kode_paralel, '') AS kode_paralel,
             s.nama AS sekolah_nama,
             COALESCE(j.kode, '') AS jurusan_kode,
             COALESCE(j.nama_lengkap, '') AS jurusan_nama,
             COALESCE(j.urutan, 999) AS jurusan_urutan
           FROM public.kelas k
           LEFT JOIN public.sekolah s ON s.id = k.sekolah_id
           LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
           WHERE ($1::uuid IS NULL OR k.sekolah_id = $1::uuid)
             AND ($4::int IS NULL OR k.tingkat = $4::int)
             AND ($2 = '' OR k.nama_kelas ILIKE $3 OR COALESCE(j.kode, '') ILIKE $3 OR COALESCE(j.nama_lengkap, '') ILIKE $3)
           LIMIT 120`,
          [validSekolahId, rawQuery, likePattern, validTingkat]
        );
        kelasList = sortKelasItems(
          (res.rows || []).map((k: any) => ({
            id: String(k.id),
            nama_kelas: String(k.nama_kelas),
            sekolah_id: String(k.sekolah_id),
            sekolah_nama: k.sekolah_nama ? String(k.sekolah_nama) : null,
            tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
            jurusan_id: k.jurusan_id ? String(k.jurusan_id) : null,
            jurusan_kode: k.jurusan_kode ? String(k.jurusan_kode) : "",
            jurusan_nama: k.jurusan_nama ? String(k.jurusan_nama) : "",
            kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
            jurusan_urutan: Number(k.jurusan_urutan ?? 999),
          }))
        );
      }

      return NextResponse.json({
        success: true,
        sekolah: sekolahList,
        kelas: kelasList,
      });
    } catch (pgErr) {
      console.warn("[REFERENSI PG FALLBACK]", pgErr);
      const adminDb = createAdminClient();

      if (type === "sekolah" || type === "all") {
        let sQuery = adminDb
          .from("sekolah")
          .select("id, nama, npsn, alamat")
          .order("nama", { ascending: true })
          .limit(20);
        if (rawQuery) {
          sQuery = sQuery.ilike("nama", likePattern);
        }
        const { data } = await sQuery;
        sekolahList = (data as SekolahRefItem[]) || [];
      }

      if (type === "kelas" || type === "all") {
        let kQuery = adminDb
          .from("kelas")
          .select("id, nama_kelas, sekolah_id, tingkat, jurusan_id, kode_paralel, sekolah:sekolah_id(nama)")
          .order("nama_kelas", { ascending: true })
          .limit(120);
        if (validSekolahId) {
          kQuery = kQuery.eq("sekolah_id", validSekolahId);
        }
        if (validTingkat) {
          kQuery = kQuery.eq("tingkat", validTingkat);
        }
        if (rawQuery) {
          kQuery = kQuery.ilike("nama_kelas", likePattern);
        }
        const { data } = await kQuery;
        kelasList = sortKelasItems(
          (data || []).map((k: any) => ({
            id: String(k.id),
            nama_kelas: String(k.nama_kelas),
            sekolah_id: String(k.sekolah_id),
            sekolah_nama: Array.isArray(k.sekolah)
              ? k.sekolah[0]?.nama || null
              : k.sekolah?.nama || null,
            tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
            jurusan_id: k.jurusan_id ? String(k.jurusan_id) : null,
            jurusan_kode: "",
            jurusan_nama: "",
            kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
          }))
        );
      }

      return NextResponse.json({
        success: true,
        sekolah: sekolahList,
        kelas: kelasList,
      });
    }
  } catch (err: any) {
    console.error("[AUTH REFERENSI ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal memuat referensi" },
      { status: 500 }
    );
  }
}
