import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { parseTingkatFromNamaKelas } from "@/lib/jurusan-kelas-utils";
import { getDashboardPathForRole, isStaffRole } from "@/lib/auth/server-guard";
import StudentDashboardClient from "./StudentDashboardClient";
import { normalizeMapel } from "@/lib/mapel";
import { getStudentJoinedClassesFromDb } from "@/lib/guru-mapel-db";
import { filterAgendasForStudent, mergeDbAndStoredAgendas } from "@/lib/academic-agendas";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { normalizeKbmDay } from "@/lib/jadwal-projection";
import { StudentDashboardProps, SekolahData, PeerStudent, ClassroomCardItem, ScheduleItem, deduplicateClasses } from "./types";

export default async function SiswaDashboardPage() {
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  // 1. Get current authenticated user (Wajib login & terdaftar di profil)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/masuk");
  }

  const { data: authProfil } = await adminSupabase
    .from("profil")
    .select("id, peran")
    .eq("id", user.id)
    .maybeSingle();

  if (!authProfil) {
    redirect("/masuk?error=belum_terdaftar");
  }

  if (isStaffRole(authProfil.peran)) {
    redirect(getDashboardPathForRole(authProfil.peran));
  }

  // Default User Profile (diisi dari data user terautentikasi)
  let userProfile: StudentDashboardProps["userProfile"] = {
    id: user.id,
    nama_lengkap: user.user_metadata?.nama_lengkap || user.email?.split("@")[0] || "Siswa Thinksy",
    email: user.email || "",
    peran: authProfil.peran || "siswa",
    poin: 0,
    streak: 0,
    rank: 1,
    totalStudents: 1,
    isCheckedIn: false,
    checkInTime: null,
    checkInStatus: null,
    tingkat_kelas: 10,
    kelas_id: null,
    nama_kelas: "",
    wali_kelas_nama: null,
    nisn: "",
    nis: "",
    jurusan: "",
    tahun_ajaran: "2026/2027",
    foto_url: null,
  };

  let completedQuizCount = 0;
  let answeredSoalCount = 0;
  let totalSoalCount = 0;
  let learningProgressPercent = 0;

  let sekolahData: SekolahData | null = null;

  let peerStudents: Array<{
    id: string;
    name: string;
    avatarUrl?: string | null;
    initials: string;
  }> = [];

  if (user) {
    // Get user profile data
    const { data: profil } = await supabase
      .from("profil")
      .select("id, nama_lengkap, peran, poin, streak, sekolah_id, nisn, nis, jurusan, tahun_ajaran, foto_url, jenis_kelamin, tempat_lahir, tanggal_lahir")
      .eq("id", user.id)
      .single();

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
          } catch { }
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

    const currentPoin = profil?.poin ?? 0;
    const currentStreak = profil?.streak ?? 0;

    // Calculate completed quiz count (sesi kuis/latihan mandiri)
    const { count: quizDoneCount } = await adminSupabase
      .from("sesi")
      .select("id", { count: "exact", head: true })
      .eq("siswa_id", user.id)
      .eq("status_sesi", "selesai");

    completedQuizCount = quizDoneCount || 0;

    // Calculate dynamic student rank among ALL users with peran = 'siswa' sorted by learning points
    let { data: allStudents } = await adminSupabase
      .from("profil")
      .select("id, nama_lengkap, poin")
      .eq("peran", "siswa")
      .order("poin", { ascending: false })
      .order("dibuat_pada", { ascending: true });

    if (!allStudents || allStudents.length <= 1) {
      const fallbackAll = await supabase
        .from("profil")
        .select("id, nama_lengkap, poin")
        .eq("peran", "siswa")
        .order("poin", { ascending: false })
        .order("dibuat_pada", { ascending: true });

      if (fallbackAll.data && fallbackAll.data.length > 0) {
        allStudents = fallbackAll.data;
      }
    }

    const totalSiswaCount = allStudents?.length || 1;
    const studentIndex = allStudents?.findIndex((s) => s.id === user.id) ?? -1;
    const studentRank = studentIndex >= 0 ? studentIndex + 1 : 1;

    // Fetch peer students in same school for class avatar badges
    let peersQuery = adminSupabase
      .from("profil")
      .select("id, nama_lengkap")
      .eq("peran", "siswa");

    if (profil?.sekolah_id) {
      peersQuery = peersQuery.eq("sekolah_id", profil.sekolah_id);
    }

    const { data: rawPeers } = await peersQuery.limit(20);

    if (rawPeers && rawPeers.length > 0) {
      peerStudents = rawPeers.map((p) => {
        const parts = (p.nama_lengkap || "Siswa").trim().split(" ");
        const initials =
          parts.length >= 2
            ? (parts[0][0] + parts[1][0]).toUpperCase()
            : (parts[0][0] || "S").toUpperCase();

        return {
          id: p.id,
          name: p.nama_lengkap || "Siswa",
          avatarUrl: null,
          initials,
        };
      });
    }

    // Calculate overall Learning Progress
    const { count: dbTotalSoal } = await supabase
      .from("soal_publik")
      .select("id", { count: "exact", head: true });

    totalSoalCount = dbTotalSoal || 10;

    const { data: answeredRows } = await adminSupabase
      .from("jawaban")
      .select("soal_id, sesi!inner(siswa_id)")
      .eq("sesi.siswa_id", user.id);

    const { data: answeredUjianRows } = await adminSupabase
      .from("jawaban_ujian")
      .select("soal_id, sesi_ujian!inner(siswa_id)")
      .eq("sesi_ujian.siswa_id", user.id);

    const answeredSet = new Set<string>();
    answeredRows?.forEach((r: any) => {
      if (r.soal_id) answeredSet.add(r.soal_id);
    });
    answeredUjianRows?.forEach((r: any) => {
      if (r.soal_id) answeredSet.add(r.soal_id);
    });
    answeredSoalCount = answeredSet.size;

    if (totalSoalCount > 0) {
      learningProgressPercent = Math.min(
        100,
        Math.round((answeredSoalCount / totalSoalCount) * 100)
      );
    }

    // Check today's attendance status in WIB timezone (Asia/Jakarta)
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
    let checkInTime = null;
    let checkInStatus = null;

    if (presensiToday) {
      isCheckedIn = true;
      checkInTime = new Date(presensiToday.waktu_masuk).toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      });
      checkInStatus = presensiToday.status || "Hadir (Tepat Waktu)";
    }

    // Ambil jurusan siswa & wali kelas yang diatur oleh Admin dari tabel anggota_kelas -> kelas -> profil
    let userTingkatKelas = 10;
    let userKelasId: string | null = null;
    let userNamaKelas = "";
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
        userKelasId = kelasRows[0].kelas_id ? String(kelasRows[0].kelas_id) : null;
        userNamaKelas = kelasRows[0].nama_kelas ? String(kelasRows[0].nama_kelas) : "";
        waliKelasNama = kelasRows[0].wali_kelas_nama ? String(kelasRows[0].wali_kelas_nama) : null;
      }
    } catch {
      const { data: memberKelas } = await adminSupabase
        .from("anggota_kelas")
        .select("kelas ( id, nama_kelas, wali_kelas_id )")
        .eq("siswa_id", user.id)
        .maybeSingle();

      if (memberKelas?.kelas) {
        const kObj = Array.isArray(memberKelas.kelas)
          ? memberKelas.kelas[0]
          : memberKelas.kelas;
        userKelasId = (kObj as any)?.id || null;
        userNamaKelas = (kObj as any)?.nama_kelas || "";
        const waliId = (kObj as any)?.wali_kelas_id;
        if (waliId) {
          const { data: waliProfil } = await adminSupabase
            .from("profil")
            .select("nama_lengkap")
            .eq("id", waliId)
            .maybeSingle();
          if (waliProfil?.nama_lengkap) {
            waliKelasNama = String(waliProfil.nama_lengkap);
          }
        }
      }
    }

    if (userNamaKelas) {
      userTingkatKelas = parseTingkatFromNamaKelas(userNamaKelas);
    }

    const userJenisKelamin =
      profil?.jenis_kelamin ||
      (user.user_metadata?.jenis_kelamin as string) ||
      "Laki-laki";

    const tempatLahir =
      profil?.tempat_lahir ||
      (user.user_metadata?.tempat_lahir as string) ||
      "Gunungkidul";
    const tglLahir =
      profil?.tanggal_lahir ||
      (user.user_metadata?.tanggal_lahir as string) ||
      "12 Agustus 2010";
    const tempatTglLahir = `${tempatLahir}, ${tglLahir}`;

    const defaultFotoByGender =
      userJenisKelamin === "Perempuan"
        ? "/images/pasfoto-siswi-1.jpg"
        : "/images/pasfoto-siswa-1.jpg";

    userProfile = {
      id: user.id,
      nama_lengkap:
        profil?.nama_lengkap ||
        (user.user_metadata?.nama_lengkap as string) ||
        user.email?.split("@")[0] ||
        "Siswa Thinksy",
      email: user.email || "budi.kartika@sekolah.sch.id",
      peran: profil?.peran || "siswa",
      poin: currentPoin,
      streak: currentStreak,
      rank: studentRank,
      totalStudents: totalSiswaCount,
      isCheckedIn,
      checkInTime,
      checkInStatus,
      tingkat_kelas: userTingkatKelas,
      kelas_id: userKelasId,
      nama_kelas: userNamaKelas,
      wali_kelas_nama: waliKelasNama,
      nisn: profil?.nisn || (user.user_metadata?.nisn as string) || "0089247182",
      nis: profil?.nis || (user.user_metadata?.nis as string) || "260481",
      jurusan: userNamaKelas || profil?.jurusan || "",
      tahun_ajaran: profil?.tahun_ajaran || "2026/2027",
      foto_url: profil?.foto_url || (user.user_metadata?.foto_url as string) || defaultFotoByGender,
      jenis_kelamin: userJenisKelamin,
      tempat_tgl_lahir: tempatTglLahir,
    };
  }

  // 2. Fetch Jadwal Mapel Tatap Muka (KBM Senin-Jumat) resmi dari Admin Sekolah khusus untuk kelas/jurusan siswa ini
  let schedules: ScheduleItem[] = [];
  if (userProfile.kelas_id) {
    try {
      await ensureJadwalAndPresensiSchema();
      const pool = getDbPool();
      const { rows: jadwalRows } = await pool.query(
        `SELECT
           jk.id,
           jk.kelas_id,
           k.nama_kelas,
           jk.mata_pelajaran,
           COALESCE(NULLIF(TRIM(p.nama_lengkap), ''), jk.nama_guru) AS nama_guru,
           jk.hari,
           to_char(jk.jam_mulai, 'HH24:MI') AS jam_mulai,
           to_char(jk.jam_selesai, 'HH24:MI') AS jam_selesai,
           jk.ruangan,
           COALESCE(jk.tahun_ajaran, '2026/2027') AS tahun_ajaran,
           COALESCE(jk.periode_mulai::text, '2026-07-01') AS periode_mulai,
           COALESCE(jk.periode_selesai::text, '2027-06-30') AS periode_selesai,
           COALESCE(jk.is_active, true) AS is_active
         FROM public.jadwal_kelas jk
         LEFT JOIN public.kelas k ON k.id = jk.kelas_id
         LEFT JOIN public.profil p ON p.id = jk.guru_id
         WHERE jk.kelas_id = $1::uuid
           AND COALESCE(jk.is_active, true) = true
         ORDER BY
           array_position(ARRAY['senin','selasa','rabu','kamis','jumat'], LOWER(TRIM(jk.hari))),
           jk.jam_mulai ASC`,
        [userProfile.kelas_id]
      );

      schedules = jadwalRows
        .filter((s: any) => Boolean(normalizeKbmDay(s.hari)))
        .map((s: any) => ({
          id: String(s.id),
          subject: String(s.mata_pelajaran),
          teacher: String(s.nama_guru || "Guru Pengajar"),
          day: normalizeKbmDay(s.hari) || "Senin",
          jam_mulai: String(s.jam_mulai || "07:30"),
          jam_selesai: String(s.jam_selesai || "09:00"),
          time: `${String(s.jam_mulai || "07:30")} - ${String(
            s.jam_selesai || "09:00"
          )} WIB`,
          room: String(s.ruangan || `Ruang ${userProfile.nama_kelas || "Kelas"}`),
          kelas_id: String(s.kelas_id),
          nama_kelas: String(s.nama_kelas || userProfile.nama_kelas || "Kelas"),
          tahun_ajaran: String(s.tahun_ajaran || "2026/2027"),
          periode_mulai: String(s.periode_mulai || "2026-07-01").slice(0, 10),
          periode_selesai: String(s.periode_selesai || "2027-06-30").slice(0, 10),
          is_active: Boolean(s.is_active),
        }));
    } catch (jadwalErr) {
      console.warn("[STUDENT DASHBOARD JADWAL QUERY WARNING]", jadwalErr);
    }
  }

  // 3. Fetch List of Chapters (Bab) with Semester and Compute Real Progress
  const { data: rawListBab } = await supabase
    .from("bab")
    .select(
      `
      id,
      judul,
      deskripsi,
      urutan,
      mapel,
      kelas,
      semester,
      materi (
        id,
        judul,
        urutan
      )
    `
    )
    .order("urutan", { ascending: true });

  // Filter strictly for Matematika SMP Kelas 8 Fase D per Modul Kerja
  const listBab = (rawListBab || []).filter((b: any) => {
    const mapelLower = (b.mapel || "").toLowerCase();
    const judulLower = (b.judul || "").toLowerCase();
    const isExplicitMath = mapelLower.includes("matematika") || mapelLower.includes("mtk") || !b.mapel;
    const isOtherSubject =
      mapelLower.includes("indonesia") ||
      mapelLower.includes("inggris") ||
      mapelLower.includes("ipa") ||
      mapelLower.includes("ips") ||
      mapelLower.includes("seni") ||
      mapelLower.includes("pjok") ||
      mapelLower.includes("agama") ||
      mapelLower.includes("pancasila") ||
      mapelLower.includes("informatika") ||
      judulLower.includes("observasi") ||
      judulLower.includes("puisi") ||
      judulLower.includes("surat") ||
      judulLower.includes("pidato") ||
      judulLower.includes("iklan");
    const isKelas8 = !b.kelas || Number(b.kelas) === 8;
    return isExplicitMath && !isOtherSubject && isKelas8;
  });

  // Fetch all questions per chapter to compute accurate per-chapter progress
  let chaptersWithProgress: Array<{
    id: string;
    judul: string;
    deskripsi: string | null;
    urutan: number;
    mapel?: string | null;
    kelas?: number | null;
    semester?: number | null;
    progress: number;
    materi?: Array<{ id: string; judul: string; urutan: number }>;
  }> = [];

  if (listBab && listBab.length > 0) {
    const { data: allQuestions } = await supabase
      .from("soal_publik")
      .select("id, bab_id");

    const questionsByBab = new Map<string, string[]>();
    allQuestions?.forEach((q) => {
      if (q.bab_id) {
        const arr = questionsByBab.get(q.bab_id) || [];
        arr.push(q.id);
        questionsByBab.set(q.bab_id, arr);
      }
    });

    let studentAnsweredIds = new Set<string>();
    if (user) {
      const { data: userAnswers } = await adminSupabase
        .from("jawaban")
        .select("soal_id, sesi!inner(siswa_id)")
        .eq("sesi.siswa_id", user.id);

      studentAnsweredIds = new Set(userAnswers?.map((a: any) => a.soal_id));
    }

    chaptersWithProgress = listBab.map((ch: any) => {
      const babQuestionIds = questionsByBab.get(ch.id) || [];
      const totalQ = babQuestionIds.length;
      const answeredQ = babQuestionIds.filter((qId) => studentAnsweredIds.has(qId)).length;
      const progress = totalQ > 0 ? Math.min(100, Math.round((answeredQ / totalQ) * 100)) : 0;

      return {
        id: ch.id,
        judul: ch.judul,
        deskripsi: ch.deskripsi,
        urutan: ch.urutan || 1,
        mapel: normalizeMapel(ch.mapel),
        kelas: ch.kelas || 8,
        semester: ch.semester || (ch.urutan <= 3 ? 1 : 2),
        progress,
        materi: ch.materi,
      };
    });
  }

  // 4. Fetch Agenda Akademik Kalender dari Supabase & store server (difilter per kelas & ID siswa di bawah)
  const { data: dbAgendas } = await adminSupabase
    .from("agenda_akademik")
    .select("*")
    .order("tanggal", { ascending: true });

  // 5. Ujian & Ulangan terintegrasi real-time dari database ujian
  let examsData: any[] = [];
  try {
    let examQuery = adminSupabase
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

    if (sekolahData?.id) {
      examQuery = examQuery.or(`sekolah_id.eq.${sekolahData.id},sekolah_id.eq.a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11,sekolah_id.is.null`);
    }

    const { data: rawExams } = await examQuery;

    // Ambil riwayat sesi_ujian siswa
    const userSessionMap = new Map<string, any>();
    if (user?.id) {
      const { data: userExamsSessions } = await adminSupabase
        .from("sesi_ujian")
        .select("id, ujian_id, status, nilai_akhir")
        .eq("siswa_id", user.id);

      (userExamsSessions || []).forEach((s) => {
        userSessionMap.set(s.ujian_id, s);
      });
    }

    const studentNamaKelas = userProfile.nama_kelas || "";
    const studentKelasId = userProfile.kelas_id || null;
    const studentTingkat = parseTingkatFromNamaKelas(studentNamaKelas);

    const validExams = (rawExams || []).filter((u) => {
      const j = (u.judul || "").toLowerCase();
      const isSimulasi =
        j.includes("survei karakter") ||
        j.includes("literasi membaca") ||
        j.includes("numerasi bernalar") ||
        u.tipe === "simulasi";
      if (isSimulasi) return false;

      // Cek apakah siswa dikeluarkan dari roster ujian oleh guru
      if (u.deskripsi && user?.id) {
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

      // Cek target kelas spesifik jika ditentukan
      if (u.kelas_id && studentKelasId && String(u.kelas_id) !== String(studentKelasId)) {
        return false;
      }

      // Untuk Ujian Resmi dari Admin Sekolah, cek kecocokan tingkat & jurusan
      if (u.tipe === "ujian" && u.deskripsi) {
        const targetMatch = u.deskripsi.match(/<!-- EXAM_TARGET:(.*?) -->/);
        if (targetMatch) {
          try {
            const target = JSON.parse(targetMatch[1]);
            if (target.tingkat && Number(target.tingkat) !== studentTingkat) {
              return false;
            }
            if (Array.isArray(target.jurusan) && target.jurusan.length > 0 && studentNamaKelas) {
              const upperKelas = studentNamaKelas.toUpperCase();
              const matchJur = target.jurusan.some((jur: string) =>
                upperKelas.includes(String(jur).toUpperCase())
              );
              if (!matchJur) return false;
            }
          } catch {}
        }
      }

      return true;
    });

    const examSourceMap = new Map<string, any>();

    validExams.forEach((u) => {
      const isOfficial =
        u.tipe === "ujian" ||
        u.id === "e5eebc99-9c0b-4ef8-bb6d-6bb9bd380a55" ||
        /pts|pas|ujian resmi/i.test(u.judul || "");
      const calculatedTipe: "ulangan" | "ujian" = isOfficial ? "ujian" : "ulangan";
      const judul = u.judul;

      examSourceMap.set(u.id, {
        ...u,
        judul,
        deskripsi: String(u.deskripsi || "")
          .replace(/<!--[\s\S]*?-->/g, "")
          .trim(),
        tipe: calculatedTipe,
        durasi_menit: u.durasi_menit || (isOfficial ? 90 : 60),
        passing_grade: u.passing_grade || 75,
      });
    });

    examsData = Array.from(examSourceMap.values()).map((u) => {
      const sesi = userSessionMap.get(u.id);
      const calculatedTipe: "ulangan" | "ujian" = u.tipe || "ulangan";

      let sessionStatus = sesi?.status || "belum_mulai";
      if (calculatedTipe === "ujian" && sessionStatus === "sedang_mengerjakan" && sesi?.id) {
        sessionStatus = "terkunci";
        adminSupabase
          .from("sesi_ujian")
          .update({ status: "terkunci" })
          .eq("id", sesi.id)
          .then(() => { });
      }

      return {
        id: u.id,
        judul: u.judul,
        deskripsi: u.deskripsi,
        mapel: u.mapel || "Matematika",
        durasi_menit: u.durasi_menit,
        passing_grade: u.passing_grade,
        waktu_mulai: u.waktu_mulai || new Date().toISOString(),
        waktu_berakhir: u.waktu_berakhir || new Date(Date.now() + 30 * 86400000).toISOString(),
        status: u.status || "dipublikasi", // "dipublikasi" | "ditutup"
        tipe: calculatedTipe,
        bab_id: u.bab_id,
        token: u.token,
        sessionStatus,
        score: sesi?.nilai_akhir ?? null,
        sesiId: sesi?.id,
      };
    });
  } catch { }

  // Fallback default sample peer avatars if no peers in DB yet
  if (peerStudents.length === 0) {
    peerStudents = [
      { id: "p1", name: "Raka Prasetya", initials: "RP" },
      { id: "p2", name: "Naya Anindita", initials: "NA" },
      { id: "p3", name: "Andi Wijaya", initials: "AW" },
      { id: "p4", name: "Siti Aminah", initials: "SA" },
      { id: "p5", name: "Budi Santoso", initials: "BS" },
      { id: "p6", name: "Dewi Lestari", initials: "DL" },
    ];
  }

  if (!sekolahData) {
    sekolahData = {
      id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      nama: "SMK Muhammadiyah 1",
      npsn: "20401318",
      alamat: "Jl. Pakem - Turi No.23, Area Sawah, Pakembinangun, Kec. Pakem, Kab. Sleman, D.I. Yogyakarta 55582",
      motto: "Pusat Keunggulan & Pesantren Vokasi • Bahagia Bersama",
      deskripsi: "SMK Muhammadiyah 1 merupakan Sekolah Pusat Keunggulan dan Pesantren Vokasi yang berkomitmen mencetak generasi muda berakhlak mulia, terampil, mandiri, dan menguasai keahlian industri masa depan.",
      bg_image_url: "/images/smk-muh-pakem-gedung.jpg",
      links: [
        { label: "Website Resmi", url: "https://smkmuhpakem.sch.id", icon: "Globe" },
        { label: "Portal PPDB", url: "https://smkmuhpakem.sch.id/ppdb/", icon: "ExternalLink" },
        { label: "Instagram", url: "https://www.instagram.com/smkmuhpakem/?hl=id", icon: "Instagram" },
      ],
      jam_masuk: "07:00:00",
      jam_terlambat: "07:15:00",
      jam_tutup: "08:00:00",
    };
  }

  // 6. Fetch enrolled classes strictly for the logged-in student from Supabase (empty [] if never joined)
  const dbJoinedClasses = await getStudentJoinedClassesFromDb(user.id);
  const classesData: ClassroomCardItem[] = deduplicateClasses(
    dbJoinedClasses as ClassroomCardItem[]
  );

  const enrolledSubjectLabels = classesData
    .map((c) => (c.mata_pelajaran || c.nama_kelas || "").toLowerCase().trim())
    .filter(Boolean);

  // Tampilkan seluruh Ujian Resmi target tingkat/jurusan siswa + Ulangan dari mapel kelas yang diikuti
  const filteredExamsData = examsData.filter((ex: any) => {
    if (ex.tipe === "ujian") return true;
    if (classesData.length === 0) return false;
    const exMapel = (ex.mapel || "").toLowerCase().trim();
    if (!exMapel) return true;
    return enrolledSubjectLabels.some(
      (s) => s.includes(exMapel) || exMapel.includes(s)
    );
  });

  // Filter agenda akademik agar siswa hanya menerima event untuk semua siswa, mapel yang diikuti, jurusan (TKR/TSM/DPIB/RPL/ANIMASI/PBS), atau ID siswa ini
  const agendasData = filterAgendasForStudent(
    mergeDbAndStoredAgendas(dbAgendas || []),
    user.id,
    classesData,
    {
      id: userProfile.kelas_id || null,
      nama_kelas: userProfile.nama_kelas || null,
    }
  );

  return (
    <Suspense fallback={null}>
      <StudentDashboardClient
        userProfile={userProfile}
        sekolahData={sekolahData}
        schedulesData={schedules}
        chapters={chaptersWithProgress}
        peerStudents={peerStudents}
        agendasData={agendasData}
        examsData={filteredExamsData}
        completedQuizCount={completedQuizCount}
        answeredSoalCount={answeredSoalCount}
        totalSoalCount={totalSoalCount}
        learningProgressPercent={learningProgressPercent}
        classesData={classesData}
      />
    </Suspense>
  );
}

