import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  normalizeTokenInput,
  parseExamLiveConfig,
  verifyRollingToken,
} from "@/lib/exam-rolling-token";
import { getDbPool } from "@/lib/db";
import { verifyStudentExamPassword } from "@/lib/exam-card-password";

function formatWibDateTime(iso: string): string {
  try {
    return (
      new Date(iso).toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }) + " WIB"
    );
  } catch {
    return iso;
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const adminSupabase = createAdminClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const body = await req.json();
    const {
      ujianId,
      token,
      passwordKartu,
      judul,
      mapel,
      babId: incomingBabId,
    } = body;

    if (!ujianId || !token) {
      return NextResponse.json(
        { error: "ID Ujian dan Token Ujian wajib disertakan." },
        { status: 400 }
      );
    }

    const inputToken = String(token).trim().toUpperCase();
    const inputPasswordKartu = String(passwordKartu || "").trim();

    const babId = incomingBabId || (ujianId.startsWith("ulangan-bab-") ? ujianId.replace("ulangan-bab-", "") : null);
    let targetUjianId = ujianId;

    // 1. Coba cari di database berdasarkan ID langsung
    let { data: ujian } = await adminSupabase
      .from("ujian")
      .select("id, judul, deskripsi, mapel, tipe, durasi_menit, passing_grade, status, token, waktu_mulai, waktu_berakhir, bab_id")
      .eq("id", targetUjianId)
      .maybeSingle();

    // 2. Jika belum ketemu dan ada babId, cari ujian berdasarkan bab_id
    if (!ujian && babId) {
      const { data: ujianByBab } = await adminSupabase
        .from("ujian")
        .select("id, judul, deskripsi, mapel, tipe, durasi_menit, passing_grade, status, token, waktu_mulai, waktu_berakhir, bab_id")
        .eq("bab_id", babId)
        .maybeSingle();

      if (ujianByBab) {
        ujian = ujianByBab;
        targetUjianId = ujianByBab.id;
      }
    }

    // 3. Fallback jika belum di-seed di Supabase, ambil dari central store
    if (!ujian) {
      try {
        const { getExamPackage } = await import("@/lib/exam-questions-store");
        const pkg = getExamPackage(targetUjianId);
        if (pkg) {
          ujian = {
            id: pkg.id,
            judul: pkg.judul,
            deskripsi: pkg.deskripsi,
            mapel: pkg.mapel,
            tipe: pkg.tipe,
            durasi_menit: pkg.durasi_menit,
            passing_grade: pkg.passing_grade,
            status: pkg.status,
            token: pkg.token || "",
            waktu_mulai: null,
            waktu_berakhir: null,
            bab_id: pkg.bab_id,
          };
        }
      } catch {}
    }

    if (!ujian) {
      return NextResponse.json(
        { error: "Ujian atau ulangan belum dibuat atau dipublikasikan oleh guru." },
        { status: 404 }
      );
    }

    // Cek apakah siswa dikeluarkan dari roster ujian oleh guru di Live Monitor
    if (user && ujian.deskripsi) {
      const rosterMatch = ujian.deskripsi.match(/<!-- EXAM_ROSTER:(.*?) -->/);
      if (rosterMatch) {
        try {
          const rosterMeta = JSON.parse(rosterMatch[1]);
          if (Array.isArray(rosterMeta.excluded) && rosterMeta.excluded.includes(user.id)) {
            return NextResponse.json(
              {
                error:
                  "Nama Anda belum di-invit ke sesi ujian ini oleh Guru Pengawas. Silakan hubungi Guru Pengawas untuk meng-invit Anda melalui Live Monitor.",
              },
              { status: 403 }
            );
          }
        } catch { }
      }
    }

    if (ujian.status === "ditutup") {
      return NextResponse.json(
        { error: "Akses ujian ini sedang ditutup oleh Admin / Guru." },
        { status: 403 }
      );
    }

    // Validasi jadwal waktu buka & tutup ujian
    const nowMs = Date.now();
    if (ujian.waktu_mulai) {
      const openMs = new Date(ujian.waktu_mulai).getTime();
      if (!Number.isNaN(openMs) && nowMs < openMs) {
        return NextResponse.json(
          {
            error: `Ujian belum dibuka. Jadwal buka ujian: ${formatWibDateTime(
              ujian.waktu_mulai
            )}.`,
          },
          { status: 403 }
        );
      }
    }
    if (ujian.waktu_berakhir) {
      const closeMs = new Date(ujian.waktu_berakhir).getTime();
      if (!Number.isNaN(closeMs) && nowMs > closeMs) {
        return NextResponse.json(
          {
            error: `Waktu ujian sudah ditutup pada ${formatWibDateTime(
              ujian.waktu_berakhir
            )}.`,
          },
          { status: 403 }
        );
      }
    }

    // Validasi Password Kartu Ujian khusus untuk Ujian Resmi (tipe === "ujian")
    if (ujian.tipe === "ujian") {
      if (!user) {
        return NextResponse.json(
          { error: "Silakan login sebagai siswa untuk masuk ke Room Ujian Resmi." },
          { status: 401 }
        );
      }
      if (!inputPasswordKartu) {
        return NextResponse.json(
          {
            error:
              "Password Kartu Ujian wajib diisi selain Token Ujian. Lihat kartu ujian Anda dari Admin Sekolah.",
          },
          { status: 400 }
        );
      }
      const checkPass = await verifyStudentExamPassword(
        getDbPool(),
        user.id,
        inputPasswordKartu
      );
      if (!checkPass.eligible) {
        return NextResponse.json(
          {
            success: false,
            valid: false,
            error:
              "Kartu Ujian Anda belum aktif karena administrasi pembayaran ujian masih Belum Lunas. Selesaikan pembayaran di Portal Pembayaran atau hubungi Admin Sekolah / TU.",
          },
          { status: 403 }
        );
      }
      if (!checkPass.valid) {
        return NextResponse.json(
          {
            success: false,
            valid: false,
            error:
              "Password Kartu Ujian tidak valid. Pastikan Anda memasukkan password sesuai kartu ujian pribadi Anda.",
          },
          { status: 403 }
        );
      }
    }

    // Periksa token: dukung Rolling Token 5 Menit untuk ujian resmi yang mengaktifkannya
    const liveCfg = parseExamLiveConfig(ujian.deskripsi);
    const isRollingOfficial =
      ujian.tipe === "ujian" && liveCfg.rolling_token !== false;

    let isTokenValid = false;
    if (isRollingOfficial) {
      isTokenValid = verifyRollingToken(
        targetUjianId,
        inputToken,
        liveCfg.token_salt || "v1",
        liveCfg.token_rotated_at || null
      );
    }

    if (!isTokenValid) {
      let expectedToken = (ujian.token || "").trim().toUpperCase();
      if (!expectedToken) {
        try {
          const { getExamPackage } = await import("@/lib/exam-questions-store");
          const pkg = getExamPackage(targetUjianId);
          if (pkg?.token) expectedToken = pkg.token.trim().toUpperCase();
        } catch {}
      }
      if (!isRollingOfficial) {
        isTokenValid = expectedToken
          ? normalizeTokenInput(inputToken) === normalizeTokenInput(expectedToken)
          : true;
      }
    }

    if (!isTokenValid) {
      return NextResponse.json(
        {
          success: false,
          valid: false,
          error: isRollingOfficial
            ? "Token ujian tidak valid atau sudah berganti (token berubah otomatis setiap 5 menit). Minta token terbaru dari Pengawas / Admin."
            : "Token ujian tidak valid. Periksa kembali token dari Guru atau Admin Sekolah.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      valid: true,
      ujianId: targetUjianId,
      judul: ujian.judul,
      mapel: ujian.mapel,
      tipe: ujian.tipe,
      durasi_menit: ujian.durasi_menit || 30,
      message: "Password valid! Membuka lembar ujian...",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Terjadi kesalahan internal." },
      { status: 500 }
    );
  }
}
