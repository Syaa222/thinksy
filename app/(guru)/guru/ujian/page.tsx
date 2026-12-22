import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import fs from "fs";
import path from "path";
import GuruLayout from "@/components/guru/GuruLayout";
import GuruUjianGridClient from "@/components/guru/GuruUjianGridClient";
import { getExamPackage } from "@/lib/exam-questions-store";
import { isMapelHidden } from "@/lib/mapel-lifecycle";
import { Plus, Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

function getDeletedUjianIds(): string[] {
  try {
    const filePath = path.join(process.cwd(), "data", "deleted_ujian.json");
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(content);
    }
  } catch {}
  return [];
}

export default async function GuruDaftarUjianPage() {
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profil } = await adminSupabase
    .from("profil")
    .select("id, nama_lengkap, sekolah_id")
    .eq("id", user?.id || "")
    .maybeSingle();

  let query = adminSupabase
    .from("ujian")
    .select(`
      id,
      judul,
      deskripsi,
      mapel,
      tipe,
      bab_id,
      durasi_menit,
      passing_grade,
      waktu_mulai,
      waktu_berakhir,
      status,
      dibuat_pada,
      kelas:kelas_id ( id, nama_kelas )
    `)
    .order("waktu_mulai", { ascending: false });

  if (profil?.sekolah_id) {
    query = query.eq("sekolah_id", profil.sekolah_id);
  }

  const { data: rawExams } = await query;

  // Ambil data sesi untuk statistik
  const examIds = (rawExams || []).map((e) => e.id);
  const { data: allSessions } =
    examIds.length > 0
      ? await adminSupabase
          .from("sesi_ujian")
          .select("id, ujian_id, status, nilai_akhir")
          .in("ujian_id", examIds)
      : { data: [] as any[] };

  const statsMap = new Map<string, { total: number; selesai: number; sedang: number; totalScore: number }>();
  (allSessions || []).forEach((s) => {
    const cur = statsMap.get(s.ujian_id) || { total: 0, selesai: 0, sedang: 0, totalScore: 0 };
    cur.total++;
    if (s.status === "selesai") {
      cur.selesai++;
      cur.totalScore += s.nilai_akhir || 0;
    } else if (s.status === "sedang_mengerjakan") {
      cur.sedang++;
    }
    statsMap.set(s.ujian_id, cur);
  });

  const guruExamsMap = new Map<string, any>();

  (rawExams || [])
    .filter((e) => {
      if (isMapelHidden(e.mapel || "Matematika")) return false;
      const isOfficial =
        e.tipe === "ujian" ||
        e.id === "e5eebc99-9c0b-4ef8-bb6d-6bb9bd380a55" ||
        /pts|pas|ujian resmi/i.test(e.judul || "");
      return !isOfficial;
    })
    .forEach((e) => {
      const calculatedTipe: "ulangan" | "ujian" = "ulangan";
      const judul = e.judul;
      const localPkg = getExamPackage(e.id);

      guruExamsMap.set(e.id, {
        ...e,
        judul,
        tipe: calculatedTipe,
        status: localPkg?.status || e.status || "dipublikasi",
        durasi_menit: localPkg?.durasi_menit || e.durasi_menit || 60,
        passing_grade: localPkg?.passing_grade || e.passing_grade || 75,
      });
    });

  const deletedIds = getDeletedUjianIds();

  const exams = Array.from(guruExamsMap.values())
    .filter((e) => !deletedIds.includes(e.id))
    .map((e) => {
    const st = statsMap.get(e.id) || { total: 0, selesai: 0, sedang: 0, totalScore: 0 };
    const avgScore = st.selesai > 0 ? Math.round(st.totalScore / st.selesai) : 0;

    return {
      ...e,
      nama_kelas: (e.kelas as any)?.nama_kelas || (e.mapel ? `Mapel ${e.mapel}` : "Kelas Aktif"),
      peserta_total: st.total,
      peserta_selesai: st.selesai,
      rata_rata_nilai: avgScore,
    };
  });

  return (
    <GuruLayout activeView="ujian">
      <div className="space-y-6">
        {/* Header Hero */}
        <div className="saas-card rounded-3xl p-6 sm:p-8 bg-white border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-black px-3.5 py-1.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 inline-block">
              Manajemen Asesmen & Ujian Server-Timed
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight">
              Ruang Kelola CBT, Ulangan & Pengawas
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
              Buat <strong>Ulangan Harian</strong> untuk kelas Anda, <strong>Generate & Kirim Soal Ujian (X, XI, XII)</strong> ke Admin Sekolah untuk diacak dan dipublikasi, serta pantau jadwal <strong>Pengawas Ujian</strong> Anda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/guru/ujian/create?tipe=ulangan"
              className="px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs flex items-center gap-2 transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Ulangan</span>
            </Link>
            <Link
              href="/guru/ujian/kirim-soal"
              className="px-4 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs flex items-center gap-2 transition shadow-sm cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Generate & Kirim Soal Ujian</span>
            </Link>
          </div>
        </div>

        {/* Exams Grid & 3-Room Tingkat (X, XI, XII) */}
        <Suspense fallback={null}>
          <GuruUjianGridClient initialExams={exams} />
        </Suspense>
      </div>
    </GuruLayout>
  );
}
