import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { redirect } from "next/navigation";
import { getExamPackage } from "@/lib/exam-questions-store";
import { getStudentJoinedClasses } from "@/lib/student-enrollments";
import { parseTingkatFromNamaKelas } from "@/lib/jurusan-kelas-utils";
import DaftarUjianClient from "@/app/(siswa)/ujian/DaftarUjianClient";

export default async function DaftarUjianPage() {
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/masuk");
  }

  // 1. Ambil profil siswa
  const { data: profil } = await adminSupabase
    .from("profil")
    .select(`
      id,
      nama_lengkap,
      email,
      peran,
      poin,
      streak,
      nisn,
      nis,
      jurusan,
      tahun_ajaran,
      foto_url,
      sekolah_id,
      anggota_kelas (
        kelas (
          id,
          nama_kelas
        )
      )
    `)
    .eq("id", user.id)
    .maybeSingle();

  const rawKelas = (profil as any)?.anggota_kelas?.[0]?.kelas;
  let studentKelasId: string | null = rawKelas?.id || null;
  let namaKelas = rawKelas?.nama_kelas || "";
  let waliKelasNama: string | null = null;

  try {
    const pool = getDbPool();
    const { rows: kelasRows } = await pool.query(
      `SELECT k.id AS kelas_id, k.nama_kelas, wali.nama_lengkap AS wali_kelas_nama
       FROM public.anggota_kelas ak
       JOIN public.kelas k ON k.id = ak.kelas_id
       LEFT JOIN public.profil wali ON wali.id = k.wali_kelas_id
       WHERE ak.siswa_id = $1::uuid
       ORDER BY ak.dibuat_pada DESC
       LIMIT 1`,
      [user.id]
    );
    if (kelasRows[0]) {
      if (kelasRows[0].kelas_id) studentKelasId = String(kelasRows[0].kelas_id);
      if (kelasRows[0].nama_kelas) namaKelas = String(kelasRows[0].nama_kelas);
      if (kelasRows[0].wali_kelas_nama) waliKelasNama = String(kelasRows[0].wali_kelas_nama);
    }
  } catch {}
  const userGrade = parseTingkatFromNamaKelas(namaKelas);

  // 2. Ambil data sekolah
  let sekolahData = null;
  if (profil?.sekolah_id) {
    const { data: sek } = await supabase
      .from("sekolah")
      .select("id, nama, motto, deskripsi, bg_image_url, links, alamat, npsn, jam_masuk, jam_terlambat, jam_tutup")
      .eq("id", profil.sekolah_id)
      .single();

    if (sek) {
      let parsedLinks = [];
      if (typeof sek.links === "string") {
        try {
          parsedLinks = JSON.parse(sek.links);
        } catch {}
      } else if (Array.isArray(sek.links)) {
        parsedLinks = sek.links;
      }

      sekolahData = {
        id: sek.id,
        nama: sek.nama,
        motto: sek.motto,
        deskripsi: sek.deskripsi,
        bg_image_url: sek.bg_image_url,
        links: parsedLinks,
        alamat: sek.alamat,
        npsn: sek.npsn,
        jam_masuk: sek.jam_masuk || "07:00:00",
        jam_terlambat: sek.jam_terlambat || "07:15:00",
        jam_tutup: sek.jam_tutup || "08:00:00",
      };
    }
  }

  if (!sekolahData) {
    sekolahData = {
      id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      nama: "SMK Muhammadiyah Pakem",
      npsn: "20402099",
      alamat: "Jl. Pakem - Turi No.23, Area Sawah, Pakembinangun, Kec. Pakem, Kab. Sleman, D.I. Yogyakarta",
      motto: "Pusat Keunggulan & Pesantren Vokasi • Bahagia Bersama",
      deskripsi: "SMK Muhammadiyah Pakem (MUPA) merupakan Sekolah Pusat Keunggulan dan Sekolah yang mengusung konsep Pesantren Vokasi dengan jurusan unggulan berstandar industri dan teknologi modern.",
      bg_image_url: "/images/smk-muh-pakem.png",
      links: [
        { label: "Website Resmi", url: "https://smkmuhpakem.sch.id/#", icon: "Globe" },
        { label: "Portal SPMB", url: "https://smkmuhpakem.sch.id/ppdb/", icon: "ExternalLink" },
        { label: "Instagram", url: "https://www.instagram.com/smkmuhpakem/?hl=id", icon: "Instagram" },
      ],
      jam_masuk: "07:00:00",
      jam_terlambat: "07:15:00",
      jam_tutup: "08:00:00",
    };
  }

  // 3. Ambil data presensi hari ini (Asia/Jakarta)
  const todayWIB = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const { data: presensiToday } = await supabase
    .from("presensi")
    .select("waktu_masuk, status")
    .eq("siswa_id", user.id)
    .eq("tanggal", todayWIB)
    .maybeSingle();

  let isCheckedIn = false;
  let checkInTime: string | null = null;
  let checkInStatus: string | null = null;

  if (presensiToday) {
    isCheckedIn = true;
    checkInTime = new Date(presensiToday.waktu_masuk).toLocaleTimeString("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    });
    checkInStatus = presensiToday.status || "Hadir (Tepat Waktu)";
  }

  // 3b. Ambil data bab / kurikulum nyata dari database
  const { data: rawListBab } = await supabase
    .from("bab")
    .select(`
      id,
      judul,
      deskripsi,
      urutan,
      mapel,
      kelas,
      semester
    `)
    .order("urutan", { ascending: true });

  const listBab = (rawListBab || []).filter((b: any) => Number(b.kelas) !== 8);

  // 4. Ambil daftar ujian & ulangan aktif
  let query = adminSupabase
    .from("ujian")
    .select(`
      id,
      judul,
      deskripsi,
      mapel,
      tipe,
      kelas_id,
      durasi_menit,
      passing_grade,
      waktu_mulai,
      waktu_berakhir,
      status,
      token,
      bab_id,
      dibuat_pada
    `)
    .in("status", ["dipublikasi", "ditutup"])
    .order("dibuat_pada", { ascending: false });

  if (profil?.sekolah_id) {
    query = query.or(`sekolah_id.eq.${profil.sekolah_id},sekolah_id.eq.a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11,sekolah_id.is.null`);
  }

  const { data: rawExams } = await query;

  // 5. Ambil riwayat sesi_ujian siswa
  const userSessions: Record<string, any> = {};
  const { data: sesiList } = await adminSupabase
    .from("sesi_ujian")
    .select("id, ujian_id, status, nilai_akhir, server_start_time, server_end_time")
    .eq("siswa_id", user.id);

  if (sesiList) {
    sesiList.forEach((s) => {
      userSessions[s.ujian_id] = s;
    });
  }

  const filteredMathExams = (rawExams || []).filter((u) => {
    // Jika siswa dihapus/dikeluarkan oleh guru dari ujian ini, sembunyikan kartu
    if (u.deskripsi && user?.id) {
      const match = u.deskripsi.match(/<!-- EXAM_ROSTER:(.*?) -->/);
      if (match) {
        try {
          const parsed = JSON.parse(match[1]);
          if (Array.isArray(parsed.excluded) && parsed.excluded.includes(user.id)) {
            return false;
          }
        } catch {}
      }
    }

    // Ujian resmi yang dipublikasi Admin Sekolah tampil untuk dipilih siswa berdasarkan tab Kelas X / XI / XII
    // Hanya tampilkan yang statusnya 'dipublikasi' (atau sudah selesai dikerjakan siswa agar bukti jawaban tetap bisa dilihat)
    if (u.tipe === "ujian") {
      const sesi = userSessions[u.id];
      if (u.status !== "dipublikasi" && sesi?.status !== "selesai") {
        return false;
      }
      return true;
    }

    // Jika ulangan ditargetkan ke kelas spesifik, pastikan cocok dengan kelas siswa
    if (u.kelas_id && studentKelasId && String(u.kelas_id) !== String(studentKelasId)) {
      return false;
    }

    const j = (u.judul || "").toLowerCase();
    const isSimulasi =
      j.includes("survei karakter") ||
      j.includes("literasi membaca") ||
      j.includes("numerasi bernalar") ||
      u.tipe === "simulasi";
    return !isSimulasi;
  });

  const examMap = new Map<string, any>();

  // Masukkan data dari database
  filteredMathExams.forEach((u) => {
    const isOfficial =
      u.tipe === "ujian" ||
      u.id === "e5eebc99-9c0b-4ef8-bb6d-6bb9bd380a55" ||
      /pts|pas|ujian resmi/i.test(u.judul || "");

    const calculatedTipe: "ulangan" | "ujian" = isOfficial ? "ujian" : "ulangan";
    const judul = u.judul;

    const isPerBab = calculatedTipe === "ulangan" && (Boolean(u.bab_id) || /bab\s*\d+/i.test(u.judul || ""));
    const isKeseluruhanBab = calculatedTipe === "ulangan" && !isPerBab;
    const localPkg = getExamPackage(u.id);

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

    examMap.set(u.id, {
      ...u,
      judul,
      deskripsi: String(u.deskripsi || "")
        .replace(/<!--[\s\S]*?-->/g, "")
        .trim(),
      tipe: calculatedTipe,
      tingkat: derivedTingkat as 10 | 11 | 12,
      isPerBab,
      isKeseluruhanBab,
      status: u.status || localPkg?.status || "dipublikasi",
      durasi_menit: u.durasi_menit || localPkg?.durasi_menit || (isOfficial ? 90 : 60),
      passing_grade: u.passing_grade || localPkg?.passing_grade || 75,
    });
  });

  const exams = Array.from(examMap.values())
    .filter((u) => u.status !== "draft")
    .map((u) => {
    const sesi = userSessions[u.id];
    let sessionStatus = "belum_mulai";
    let score = null;

    if (sesi) {
      sessionStatus = sesi.status;
      score = sesi.nilai_akhir;
    }

    const calculatedTipe: "ulangan" | "ujian" = u.tipe || "ulangan";

    // Jika ini adalah ujian resmi dan status sesi masih 'sedang_mengerjakan' padahal siswa sedang berada di luar ruang ujian
    // (misalnya siswa navigasi kembali, keluar tab, dsb), otomatis kunci status sesi di database
    if (calculatedTipe === "ujian" && sessionStatus === "sedang_mengerjakan" && sesi?.id) {
      sessionStatus = "terkunci";
      adminSupabase
        .from("sesi_ujian")
        .update({ status: "terkunci" })
        .eq("id", sesi.id)
        .then(() => {});
    }

    return {
      id: u.id,
      judul: u.judul,
      deskripsi: u.deskripsi,
      mapel: u.mapel || "Matematika",
      tipe: calculatedTipe,
      tingkat: (u.tingkat || 10) as 10 | 11 | 12,
      waktu_mulai: u.waktu_mulai ? String(u.waktu_mulai) : null,
      waktu_berakhir: u.waktu_berakhir ? String(u.waktu_berakhir) : null,
      bab_id: u.bab_id || null,
      isPerBab: Boolean(u.isPerBab),
      isKeseluruhanBab: Boolean(u.isKeseluruhanBab),
      durasi_menit: u.durasi_menit || 60,
      passing_grade: u.passing_grade || 75,
      sessionStatus,
      score,
      sesiId: sesi?.id,
      status: u.status || "dipublikasi",
      hasToken: Boolean(u.token),
    };
  });

  const joinedClasses = getStudentJoinedClasses(user.id);
  const enrolledSubjects = joinedClasses
    .map((c) => (c.mata_pelajaran || c.nama_kelas || "").toLowerCase().trim())
    .filter(Boolean);

  const visibleExams = exams.filter((ex) => {
    // Ujian resmi dari Admin Sekolah selalu tampil untuk siswa target tingkat/jurusan
    if (ex.tipe === "ujian") return true;
    if (joinedClasses.length === 0) return false;
    const exMapel = (ex.mapel || "").toLowerCase().trim();
    if (!exMapel) return true;
    return enrolledSubjects.some(
      (s) => s.includes(exMapel) || exMapel.includes(s)
    );
  });

  const visibleBabs =
    joinedClasses.length === 0
      ? []
      : (listBab || []).filter((b: any) => {
          const bMapel = (b.mapel || "").toLowerCase().trim();
          if (!bMapel) return enrolledSubjects.some((s) => s.includes("mat"));
          return enrolledSubjects.some(
            (s) => s.includes(bMapel) || bMapel.includes(s)
          );
        });

  return (
    <DaftarUjianClient
      userProfile={{
        nama_lengkap: profil?.nama_lengkap || "Siswa THINKSY",
        email: profil?.email || user.email || "",
        peran: "siswa",
        poin: profil?.poin || 0,
        streak: profil?.streak || 0,
        rank: 1,
        totalStudents: 1,
        isCheckedIn,
        checkInTime,
        checkInStatus,
        tingkat_kelas: userGrade,
        nama_kelas: namaKelas,
        wali_kelas_nama: waliKelasNama,
        nisn: profil?.nisn || "0089247182",
        nis: profil?.nis || "260481",
        jurusan: namaKelas || profil?.jurusan || "",
        tahun_ajaran: profil?.tahun_ajaran || "2026/2027",
        foto_url: profil?.foto_url || null,
      }}
      sekolahData={sekolahData}
      exams={visibleExams}
      chapters={visibleBabs}
    />
  );
}
