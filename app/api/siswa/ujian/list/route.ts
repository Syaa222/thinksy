import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMapelHidden } from "@/lib/mapel-lifecycle";
import { parseTingkatFromNamaKelas } from "@/lib/jurusan-kelas-utils";

export async function GET() {
  try {
    const supabase = await createClient();
    const adminSupabase = createAdminClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Ambil profil siswa
    const { data: profil } = await adminSupabase
      .from("profil")
      .select("id, sekolah_id, nama_lengkap")
      .eq("id", user.id)
      .maybeSingle();

    // Ambil kelas siswa jika ada
    const { data: anggotaKelas } = await adminSupabase
      .from("anggota_kelas")
      .select("kelas_id, kelas:kelas_id ( nama_kelas )")
      .eq("siswa_id", user.id)
      .maybeSingle();

    const kelasId = anggotaKelas?.kelas_id || null;
    const kObj = Array.isArray((anggotaKelas as any)?.kelas)
      ? (anggotaKelas as any).kelas[0]
      : (anggotaKelas as any)?.kelas;
    const namaKelas = String(kObj?.nama_kelas || "");
    const studentTingkat = parseTingkatFromNamaKelas(namaKelas);
    const sekolahId = profil?.sekolah_id;

    // Query daftar ujian yang dipublikasi / ditutup
    let ujianQuery = adminSupabase
      .from("ujian")
      .select(`
        id,
        judul,
        deskripsi,
        mapel,
        tipe,
        bab_id,
        token,
        durasi_menit,
        passing_grade,
        waktu_mulai,
        waktu_berakhir,
        status,
        dibuat_pada,
        kelas_id
      `)
      .in("status", ["dipublikasi", "ditutup"])
      .order("waktu_mulai", { ascending: false });

    if (sekolahId) {
      ujianQuery = ujianQuery.eq("sekolah_id", sekolahId);
    }

    const { data: ujianList, error } = await ujianQuery;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Ambil riwayat sesi_ujian untuk siswa ini
    const { data: sesiList } = await adminSupabase
      .from("sesi_ujian")
      .select("id, ujian_id, status, nilai_akhir, server_start_time, server_end_time, dikumpulkan_pada")
      .eq("siswa_id", user.id);

    const sesiMap = new Map((sesiList || []).map((s) => [s.ujian_id, s]));

    // Gabungkan status sesi untuk setiap ujian (Ujian Resmi tampil sesuai status publikasi Admin Sekolah untuk semua tab Kelas X/XI/XII)
    const visibleUjianList = (ujianList || []).filter((u: any) => {
      if (u.mapel && isMapelHidden(u.mapel)) return false;
      if (u.tipe === "simulasi") return false;
      if (u.deskripsi) {
        const rosterMatch = u.deskripsi.match(/<!-- EXAM_ROSTER:(.*?) -->/);
        if (rosterMatch) {
          try {
            const parsed = JSON.parse(rosterMatch[1]);
            if (Array.isArray(parsed.excluded) && parsed.excluded.includes(user.id)) {
              return false;
            }
          } catch {}
        }
      }
      if (u.tipe === "ujian") {
        const sesi = sesiMap.get(u.id);
        if (u.status !== "dipublikasi" && sesi?.status !== "selesai") {
          return false;
        }
        return true;
      }
      if (u.kelas_id && kelasId && String(u.kelas_id) !== String(kelasId)) return false;
      return true;
    });
    const now = new Date();
    const result = visibleUjianList.map((u: any) => {
      const sesi = sesiMap.get(u.id);
      let sessionStatus = "belum_mulai";
      let remainingSeconds = u.durasi_menit * 60;
      let score = null;

      if (sesi) {
        sessionStatus = sesi.status;
        score = sesi.nilai_akhir;

        if (sesi.status === "sedang_mengerjakan") {
          const endTime = new Date(sesi.server_end_time);
          const diffMs = endTime.getTime() - now.getTime();
          remainingSeconds = Math.max(0, Math.floor(diffMs / 1000));

          if (diffMs <= 0) {
            sessionStatus = "habis_waktu";
          }
        }
      }

      let derivedTingkat = parseTingkatFromNamaKelas(u.judul || "");
      if (u.deskripsi) {
        const tm = String(u.deskripsi).match(/<!-- EXAM_TARGET:(.*?) -->/);
        if (tm) {
          try {
            const parsed = JSON.parse(tm[1]);
            if ([10, 11, 12].includes(Number(parsed.tingkat))) {
              derivedTingkat = Number(parsed.tingkat);
            }
          } catch {}
        }
      }

      return {
        id: u.id,
        judul: u.judul,
        deskripsi: String(u.deskripsi || "")
          .replace(/<!--[\s\S]*?-->/g, "")
          .trim(),
        mapel: u.mapel,
        tipe: u.tipe || "ulangan",
        tingkat: derivedTingkat as 10 | 11 | 12,
        bab_id: u.bab_id || null,
        durasi_menit: u.durasi_menit,
        passing_grade: u.passing_grade,
        waktu_mulai: u.waktu_mulai,
        waktu_berakhir: u.waktu_berakhir,
        status: u.status || "dipublikasi",
        hasToken: Boolean(u.token),
        sessionStatus,
        session_status: sessionStatus,
        remaining_seconds: remainingSeconds,
        score,
        nilai_akhir: score,
        sesiId: sesi?.id || null,
        sesi_id: sesi?.id || null,
      };
    });

    return NextResponse.json({ exams: result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
