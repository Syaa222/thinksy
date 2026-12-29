import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDbPool } from "@/lib/db";
import {
  getExamCardTemplateConfig,
  getStudentExamCardById,
} from "@/lib/exam-card-password";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pool = getDbPool();
    const [card, cardTemplate] = await Promise.all([
      getStudentExamCardById(pool, user.id),
      getExamCardTemplateConfig(pool),
    ]);

    if (!card) {
      return NextResponse.json(
        { error: "Data profil siswa tidak ditemukan." },
        { status: 404 }
      );
    }

    // Ambil nama sekolah untuk header Kartu Ujian Digital
    let sekolahNama = "SMK / SMA THINKSY";
    try {
      const { rows } = await pool.query(
        `SELECT s.nama_sekolah
         FROM public.profil p
         LEFT JOIN public.sekolah s ON s.id = p.sekolah_id
         WHERE p.id = $1::uuid
         LIMIT 1`,
        [user.id]
      );
      if (rows[0]?.nama_sekolah) {
        sekolahNama = String(rows[0].nama_sekolah);
      }
    } catch {}

    // Keamanan: Password Kartu Ujian HANYA diberikan jika status LUNAS atau DISPENSASI
    return NextResponse.json({
      success: true,
      sekolahNama: cardTemplate?.sekolah_nama || sekolahNama,
      cardTemplate,
      card: {
        id: card.id,
        nama_lengkap: card.nama_lengkap,
        nisn: card.nisn,
        email: card.email,
        foto_url: card.foto_url,
        nama_kelas: card.nama_kelas,
        tingkat: card.tingkat,
        jurusan_kode: card.jurusan_kode,
        nomor_peserta_ujian: card.nomor_peserta_ujian,
        status_pembayaran_ujian: card.status_pembayaran_ujian,
        periode_kartu_ujian: card.periode_kartu_ujian,
        pembayaran_diperbarui_pada: card.pembayaran_diperbarui_pada,
        ruangan_nama: card.ruangan_nama,
        eligible: card.eligible,
        password_ujian: card.eligible ? card.password_ujian : null,
      },
    });
  } catch (err: any) {
    console.error("[SISWA KARTU UJIAN GET ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Gagal memuat kartu ujian." },
      { status: 500 }
    );
  }
}
