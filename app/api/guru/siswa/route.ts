import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";
import { isMapelHidden } from "@/lib/mapel-lifecycle";
import {
  getAllActiveMapelsFromDb,
  getMapelsByTeacherFromDb,
} from "@/lib/guru-mapel-db";

const LEGACY_KELAS8_BAB_IDS = new Set([
  "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "b2eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
  "b3eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
  "b4eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
  "b5eebc99-9c0b-4ef8-bb6d-6bb9bd380a55",
  "b6eebc99-9c0b-4ef8-bb6d-6bb9bd380a66",
  "b7eebc99-9c0b-4ef8-bb6d-6bb9bd380a77",
  "b8eebc99-9c0b-4ef8-bb6d-6bb9bd380a88",
]);

export async function GET() {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const adminDb = createAdminClient();

    // 1. Fetch all real students from profil
    let rawStudents: any[] = [];
    try {
      const { data: dbStudents, error: stErr } = await adminDb
        .from("profil")
        .select("id, nama_lengkap, nisn, foto_url, poin, streak, dibuat_pada")
        .eq("peran", "siswa")
        .order("nama_lengkap", { ascending: true });

      if (!stErr && dbStudents && dbStudents.length > 0) {
        rawStudents = dbStudents;
      }
    } catch (err) {
      console.warn("Notice: Fetch profil fallback to canonical roster in siswa:", err);
    }

    // Gunakan murni daftar siswa nyata yang terdaftar di Supabase (tanpa mock roster)
    const effectiveStudents = rawStudents;
    const studentIds = effectiveStudents.map((s) => s.id);

    // 1b. Fetch jurusan & keanggotaan jurusan nyata siswa (TKR, TSM, DPIB, RPL, ANIMASI, PBS)
    let availableKelas: string[] = [];
    const studentKelasMap = new Map<string, string[]>();
    try {
      const { data: kelasRows } = await adminDb
        .from("kelas")
        .select("id, nama_kelas")
        .order("nama_kelas", { ascending: true });

      const kelasNameById = new Map<string, string>();
      const kelasSet = new Set<string>();
      (kelasRows || []).forEach((k: any) => {
        if (k?.id && k?.nama_kelas) {
          kelasNameById.set(k.id, String(k.nama_kelas));
          kelasSet.add(String(k.nama_kelas));
        }
      });

      if (studentIds.length > 0) {
        const { data: anggotaRows } = await adminDb
          .from("anggota_kelas")
          .select("siswa_id, kelas_id")
          .in("siswa_id", studentIds);

        (anggotaRows || []).forEach((row: any) => {
          const namaKelas = kelasNameById.get(row.kelas_id);
          if (!namaKelas) return;
          const existing = studentKelasMap.get(row.siswa_id) || [];
          if (!existing.includes(namaKelas)) {
            existing.push(namaKelas);
            studentKelasMap.set(row.siswa_id, existing);
          }
        });
      }

      availableKelas = Array.from(kelasSet).sort((a, b) => {
        const parseRank = (s: string) => {
          const u = s.trim().toUpperCase();
          if (/^(XII|12)\b/.test(u)) return 12;
          if (/^(XI|11)\b/.test(u)) return 11;
          if (/^(X|10)\b/.test(u)) return 10;
          return 99;
        };
        const ra = parseRank(a);
        const rb = parseRank(b);
        if (ra !== rb) return ra - rb;
        return a.localeCompare(b, "id", { numeric: true });
      });
    } catch (err) {
      console.warn("Notice: Fetch kelas/anggota_kelas:", err);
    }

    // 2. Fetch real sessions from Supabase
    let allSesi: any[] = [];
    if (studentIds.length > 0) {
      try {
        const { data } = await adminDb
          .from("sesi")
          .select("id, siswa_id, bab_id, status_sesi, tipe_sesi, skor_akhir, mulai_pada, selesai_pada")
          .in("siswa_id", studentIds);
        if (data) allSesi = data;
      } catch {}
    }

    const sesiIds = allSesi.map((s) => s.id);

    // Fetch real answers without querying non-existent columns like `label`
    let allJawaban: any[] = [];
    if (sesiIds.length > 0) {
      try {
        const { data: jwbData } = await adminDb
          .from("jawaban")
          .select(`
            id,
            sesi_id,
            soal_id,
            opsi_dipilih_id,
            jawaban_teks,
            is_benar,
            nilai,
            umpan_balik_ai,
            soal (
              id,
              pertanyaan,
              tipe_soal,
              kunci_jawaban,
              pembahasan,
              opsi_soal (
                id,
                teks_opsi,
                benar,
                alasan_salah
              )
            )
          `)
          .in("sesi_id", sesiIds);
        if (jwbData) allJawaban = jwbData;
      } catch (err) {
        console.warn("Notice: Fetch jawaban fallback:", err);
      }
    }

    const jawabanBySesiMap = new Map<string, any[]>();
    allJawaban.forEach((j) => {
      const arr = jawabanBySesiMap.get(j.sesi_id) || [];
      arr.push(j);
      jawabanBySesiMap.set(j.sesi_id, arr);
    });

    const sesiByStudentMap = new Map<string, any[]>();
    allSesi.forEach((s) => {
      const arr = sesiByStudentMap.get(s.siswa_id) || [];
      arr.push(s);
      sesiByStudentMap.set(s.siswa_id, arr);
    });

    // 3. Fetch real exam sessions from Supabase
    let allSesiUjian: any[] = [];
    if (studentIds.length > 0) {
      try {
        const { data } = await adminDb
          .from("sesi_ujian")
          .select(`
            id,
            siswa_id,
            ujian_id,
            status,
            nilai_akhir,
            dikumpulkan_pada,
            umpan_balik_guru,
            ujian (
              id,
              judul,
              tipe
            )
          `)
          .in("siswa_id", studentIds);
        if (data) allSesiUjian = data;
      } catch {}
    }

    const sesiUjianIds = allSesiUjian.map((su) => su.id);
    let allJawabanUjian: any[] = [];
    if (sesiUjianIds.length > 0) {
      try {
        const { data: juData } = await adminDb
          .from("jawaban_ujian")
          .select(`
            id,
            sesi_ujian_id,
            soal_id,
            opsi_dipilih_id,
            jawaban_esai,
            is_benar,
            skor_diperoleh,
            koreksi_ai,
            koreksi_guru,
            soal:soal_id (
              id,
              pertanyaan,
              tipe_soal,
              kunci_jawaban,
              pembahasan,
              opsi_soal (
                id,
                teks_opsi,
                benar,
                alasan_salah
              )
            )
          `)
          .in("sesi_ujian_id", sesiUjianIds);
        if (juData) allJawabanUjian = juData;
      } catch (err) {
        console.warn("Notice: Fetch jawaban_ujian fallback:", err);
      }
    }

    const jawabanUjianBySesiMap = new Map<string, any[]>();
    allJawabanUjian.forEach((ju) => {
      const arr = jawabanUjianBySesiMap.get(ju.sesi_ujian_id) || [];
      arr.push(ju);
      jawabanUjianBySesiMap.set(ju.sesi_ujian_id, arr);
    });

    const sesiUjianByStudentMap = new Map<string, any[]>();
    allSesiUjian.forEach((su) => {
      const arr = sesiUjianByStudentMap.get(su.siswa_id) || [];
      arr.push(su);
      sesiUjianByStudentMap.set(su.siswa_id, arr);
    });

    // 3b. Fetch daftar ujian & bab real dari database (hanya dari Classes nyata buatan guru; kosong jika guru belum buat kelas/bab)
    const realUlanganList: Array<{ id: string; judul: string; mapel: string; tipe: string }> = [];
    const realUjianList: Array<{ id: string; judul: string; mapel: string; tipe: string }> = [];
    let effectiveBabs: Array<{ id: string; judul: string; mapel: string; urutan: number }> = [];
    try {
      const activeGuruMapels =
        auth.profil.peran === "admin_sekolah"
          ? (await getAllActiveMapelsFromDb()).filter((m) => Boolean(m.guruId))
          : (await getMapelsByTeacherFromDb(auth.user.id)).activeClasses;

      const activeMapelNames = new Set(
        activeGuruMapels
          .flatMap((m) => [m.mapel, m.name])
          .filter(Boolean)
          .map((s) => String(s).trim().toLowerCase())
      );

      if (activeMapelNames.size > 0) {
        const { data: dbBabs } = await adminDb
          .from("bab")
          .select("id, judul, mapel, urutan, kelas")
          .neq("kelas", 8)
          .order("urutan", { ascending: true });
        if (dbBabs && dbBabs.length > 0) {
          effectiveBabs = dbBabs
            .filter((b: any) => {
              if (LEGACY_KELAS8_BAB_IDS.has(String(b.id))) return false;
              if (Number(b.kelas) === 8) return false;
              const mName = String(b.mapel || "").trim().toLowerCase();
              return mName && activeMapelNames.has(mName) && !isMapelHidden(b.mapel);
            })
            .map((b: any, idx: number) => ({
              id: b.id,
              judul: b.judul,
              mapel: b.mapel || "Mata Pelajaran",
              urutan: Number(b.urutan || idx + 1),
            }));
        }
      }
    } catch {}
    const realStudentIdSet = new Set(rawStudents.map((r: any) => r.id));
    try {
      const { data: ujianRows } = await adminDb
        .from("ujian")
        .select("id, judul, mapel, tipe")
        .order("dibuat_pada", { ascending: true });
      (ujianRows || []).forEach((u: any) => {
        const m = (u.mapel || "").toLowerCase();
        const isOther = /ipa|inggris|indonesia|ips|agama|pjok|seni|karakter|literasi|logika/i.test(m) || u.tipe === "simulasi";
        if (isOther) return;
        if (isMapelHidden(u.mapel || "Matematika")) return;
        const item = {
          id: u.id,
          judul: u.judul,
          mapel: u.mapel || "Matematika",
          tipe: u.tipe || "ulangan",
        };
        if (u.tipe === "ujian") {
          realUjianList.push(item);
        } else {
          realUlanganList.push(item);
        }
      });
    } catch {}

    // 3c. Build formatted student assessments
    let classTotalScoreSum = 0;
    let classScoreCount = 0;
    let studentsCompletedCount = 0;
    let studentsPendingCount = 0;

    const formattedStudents = effectiveStudents.map((st) => {
      const studentSesi = sesiByStudentMap.get(st.id) || [];
      const studentSesiUjian = sesiUjianByStudentMap.get(st.id) || [];

      // =========================================================================
      // KATEGORI 1: KUIS BAB (Sesuai Bab Matematika di database)
      // =========================================================================
      const kuisAssessments: any[] = [];
      let kuisScoreSum = 0;
      let kuisDoneCount = 0;

      effectiveBabs.forEach((b) => {
        // Cek sesi real dari Supabase
        const completedSesi = studentSesi.find(
          (s) => s.bab_id === b.id && s.status_sesi === "selesai" && s.skor_akhir !== null
        );

        const isDone = Boolean(completedSesi);
        const finalScore = completedSesi ? Number(completedSesi.skor_akhir) : null;

        let questionReviews: any[] = [];
        if (completedSesi) {
          const rawAnswers = jawabanBySesiMap.get(completedSesi.id) || [];
          questionReviews = rawAnswers.map((jwb: any, qIdx: number) => {
            const s = Array.isArray(jwb.soal) ? jwb.soal[0] : jwb.soal;
            const chosenOpt = s?.opsi_soal?.find((o: any) => o.id === jwb.opsi_dipilih_id);
            const correctOpt = s?.opsi_soal?.find((o: any) => o.benar);

            return {
              id: jwb.id || `q-${qIdx}`,
              pertanyaan: s?.pertanyaan || `Soal #${qIdx + 1}`,
              tipeSoal: s?.tipe_soal || "pilihan_ganda",
              jawabanSiswa: chosenOpt?.teks_opsi || jwb.jawaban_teks || "(Tidak dijawab)",
              kunciJawaban: correctOpt?.teks_opsi || s?.kunci_jawaban || "-",
              pembahasan: s?.pembahasan || "Pembahasan sesuai kaidah konsep materi.",
              isBenar: Boolean(jwb.is_benar),
              nilai: jwb.nilai ?? (jwb.is_benar ? 10 : 0),
              miskonsepsi: (!jwb.is_benar && chosenOpt?.alasan_salah) ? chosenOpt.alasan_salah : null,
              umpanBalik: jwb.umpan_balik_ai || null,
            };
          });
        }

        if (isDone && finalScore !== null) {
          kuisDoneCount++;
          kuisScoreSum += finalScore;

          kuisAssessments.push({
            id: completedSesi.id,
            targetId: b.id,
            tipe: "kuis_bab",
            kategori: "kuis",
            judul: `Kuis ${b.judul}`,
            mapel: b.mapel || "Mata Pelajaran",
            status: "selesai",
            isDone: true,
            skor: finalScore,
            tanggalSelesai: completedSesi?.selesai_pada
              ? new Date(completedSesi.selesai_pada).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Selesai",
            totalSoal: questionReviews.length > 0 ? questionReviews.length : 10,
            soalList: questionReviews,
          });
        } else {
          // Status ABU-ABU / BELUM DIKERJAKAN
          kuisAssessments.push({
            id: `pending-bab-${b.id}-${st.id}`,
            targetId: b.id,
            tipe: "kuis_bab",
            kategori: "kuis",
            judul: `Kuis ${b.judul}`,
            mapel: b.mapel || "Mata Pelajaran",
            status: "belum_dikerjakan",
            isDone: false,
            skor: null,
            tanggalSelesai: null,
            totalSoal: 10,
            soalList: [],
          });
        }
      });

      // =========================================================================
      // KATEGORI 2: ULANGAN (Sesuai daftar ujian bertipe ulangan di database)
      // =========================================================================
      const ulanganAssessments: any[] = [];
      let ulanganScoreSum = 0;
      let ulanganDoneCount = 0;

      realUlanganList.forEach((u) => {
        const completedExam = studentSesiUjian.find(
          (su) =>
            (su.ujian_id === u.id || (su.ujian?.judul && su.ujian.judul.toLowerCase().includes(u.judul.toLowerCase()))) &&
            su.status === "selesai"
        );

        const isDone = Boolean(completedExam);
        const finalScore = completedExam ? Number(completedExam.nilai_akhir || 0) : null;

        let questionReviews: any[] = [];
        if (completedExam) {
          const rawAnswers = jawabanUjianBySesiMap.get(completedExam.id) || [];
          questionReviews = rawAnswers.map((jwb: any, qIdx: number) => {
            const s = Array.isArray(jwb.soal) ? jwb.soal[0] : jwb.soal;
            const chosenOpt = s?.opsi_soal?.find((o: any) => o.id === jwb.opsi_dipilih_id);
            const correctOpt = s?.opsi_soal?.find((o: any) => o.benar);

            return {
              id: jwb.id || `qu-${qIdx}`,
              pertanyaan: s?.pertanyaan || `Soal Ulangan #${qIdx + 1}`,
              tipeSoal: s?.tipe_soal || "pilihan_ganda",
              jawabanSiswa: chosenOpt?.teks_opsi || jwb.jawaban_esai || "(Tidak dijawab)",
              kunciJawaban: correctOpt?.teks_opsi || s?.kunci_jawaban || "-",
              pembahasan: s?.pembahasan || "Pembahasan komprehensif konsep materi.",
              isBenar: Boolean(jwb.is_benar),
              nilai: jwb.skor_diperoleh ?? (jwb.is_benar ? 10 : 0),
              miskonsepsi: (!jwb.is_benar && chosenOpt?.alasan_salah) ? chosenOpt.alasan_salah : null,
              umpanBalik: jwb.koreksi_guru || jwb.koreksi_ai || null,
            };
          });
        }

        if (isDone && finalScore !== null) {
          ulanganDoneCount++;
          ulanganScoreSum += finalScore;

          ulanganAssessments.push({
            id: completedExam?.id || `ulangan-${u.id}-${st.id}`,
            targetId: u.id,
            tipe: "ulangan",
            kategori: "ulangan",
            judul: u.judul,
            mapel: u.mapel || "Matematika",
            status: "selesai",
            isDone: true,
            skor: finalScore,
            tanggalSelesai: completedExam?.dikumpulkan_pada
              ? new Date(completedExam.dikumpulkan_pada).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Selesai",
            totalSoal: questionReviews.length > 0 ? questionReviews.length : 20,
            soalList: questionReviews,
          });
        } else {
          // Status ABU-ABU / BELUM DIKERJAKAN
          ulanganAssessments.push({
            id: `pending-ulangan-${u.id}-${st.id}`,
            targetId: u.id,
            tipe: "ulangan",
            kategori: "ulangan",
            judul: u.judul,
            mapel: u.mapel || "Matematika",
            status: "belum_dikerjakan",
            isDone: false,
            skor: null,
            tanggalSelesai: null,
            totalSoal: 20,
            soalList: [],
          });
        }
      });

      // =========================================================================
      // KATEGORI 3: UJIAN (Sesuai daftar ujian bertipe ujian di database)
      // =========================================================================
      const ujianAssessments: any[] = [];
      let ujianDoneCount = 0;
      let ujianScoreSum = 0;

      realUjianList.forEach((u) => {
        const studentExam = studentSesiUjian.find(
          (su) => su.ujian_id === u.id || (su.ujian?.judul && su.ujian.judul.toLowerCase() === u.judul.toLowerCase())
        );

        const isDone = Boolean(studentExam?.status === "selesai");
        const finalScore = studentExam?.status === "selesai" ? Number(studentExam.nilai_akhir || 0) : null;

        let questionReviews: any[] = [];
        if (studentExam && studentExam.status === "selesai") {
          const rawAnswers = jawabanUjianBySesiMap.get(studentExam.id) || [];
          questionReviews = rawAnswers.map((jwb: any, qIdx: number) => {
            const s = Array.isArray(jwb.soal) ? jwb.soal[0] : jwb.soal;
            const chosenOpt = s?.opsi_soal?.find((o: any) => o.id === jwb.opsi_dipilih_id);
            const correctOpt = s?.opsi_soal?.find((o: any) => o.benar);

            return {
              id: jwb.id || `quj-${qIdx}`,
              pertanyaan: s?.pertanyaan || `Soal Ujian Resmi #${qIdx + 1}`,
              tipeSoal: s?.tipe_soal || "pilihan_ganda",
              jawabanSiswa: chosenOpt?.teks_opsi || jwb.jawaban_esai || "(Tidak dijawab)",
              kunciJawaban: correctOpt?.teks_opsi || s?.kunci_jawaban || "-",
              pembahasan: s?.pembahasan || "Pembahasan terstandar CBT sekolah.",
              isBenar: Boolean(jwb.is_benar),
              nilai: jwb.skor_diperoleh ?? (jwb.is_benar ? 10 : 0),
              miskonsepsi: (!jwb.is_benar && chosenOpt?.alasan_salah) ? chosenOpt.alasan_salah : null,
              umpanBalik: jwb.koreksi_guru || jwb.koreksi_ai || null,
            };
          });
        }

        if (isDone && finalScore !== null) {
          ujianDoneCount++;
          ujianScoreSum += finalScore;

          ujianAssessments.push({
            id: studentExam?.id || `ujian-${u.id}-${st.id}`,
            targetId: u.id,
            tipe: "ujian",
            kategori: "ujian",
            judul: u.judul,
            mapel: u.mapel || "Matematika",
            status: "selesai",
            isDone: true,
            skor: finalScore,
            tanggalSelesai: studentExam?.dikumpulkan_pada
              ? new Date(studentExam.dikumpulkan_pada).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Selesai",
            totalSoal: questionReviews.length > 0 ? questionReviews.length : 25,
            soalList: questionReviews,
          });
        } else {
          // Status ABU-ABU / BELUM DIKERJAKAN
          ujianAssessments.push({
            id: `pending-ujian-${u.id}-${st.id}`,
            targetId: u.id,
            tipe: "ujian",
            kategori: "ujian",
            judul: u.judul,
            mapel: u.mapel || "Matematika",
            status: "belum_dikerjakan",
            isDone: false,
            skor: null,
            tanggalSelesai: null,
            totalSoal: 25,
            soalList: [],
          });
        }
      });

      const ujianScore = ujianDoneCount > 0 ? Math.round(ujianScoreSum / ujianDoneCount) : 0;

      // Kombinasi seluruh asesmen yang relevan (Kuis: 8, Ulangan: 2, Ujian: 1 => Total: 11)
      const allStudentAssessments = [
        ...kuisAssessments,
        ...ulanganAssessments,
        ...ujianAssessments,
      ];

      const studentFinishedCount = kuisDoneCount + ulanganDoneCount + ujianDoneCount;
      const totalAssignments = allStudentAssessments.length;
      const pendingCount = totalAssignments - studentFinishedCount;
      const hasCompletedAny = studentFinishedCount > 0;

      const kuisAverage = kuisDoneCount > 0 ? Math.round(kuisScoreSum / kuisDoneCount) : 0;
      const ulanganAverage = ulanganDoneCount > 0 ? Math.round(ulanganScoreSum / ulanganDoneCount) : 0;

      // Hitung Nilai Akhir Terpadu KKM: (Kuis 30% + Ulangan 30% + Ujian 40%)
      let nilaiAkhir = 0;
      if (hasCompletedAny) {
        const parts: { val: number; weight: number }[] = [];
        if (kuisDoneCount > 0) parts.push({ val: kuisAverage, weight: 0.3 });
        if (ulanganDoneCount > 0) parts.push({ val: ulanganAverage, weight: 0.3 });
        if (ujianDoneCount > 0) parts.push({ val: ujianScore, weight: 0.4 });

        if (parts.length > 0) {
          const totalWeight = parts.reduce((acc, p) => acc + p.weight, 0);
          const weightedSum = parts.reduce((acc, p) => acc + p.val * p.weight, 0);
          nilaiAkhir = Math.round(weightedSum / totalWeight);
        }
      }

      if (hasCompletedAny) {
        studentsCompletedCount++;
        classTotalScoreSum += nilaiAkhir;
        classScoreCount++;
      } else {
        studentsPendingCount++;
      }

      const statusKetuntasan =
        !hasCompletedAny
          ? "Belum Ada Nilai"
          : nilaiAkhir >= 75
          ? "Tuntas"
          : "Remedial";

      const email = `${(st.nama_lengkap || "siswa")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, ".")}@sekolah.sch.id`;

      const joinedKelas = studentKelasMap.get(st.id) || [];
      const namaKelas = joinedKelas.length > 0 ? joinedKelas.join(", ") : "Belum Masuk Kelas";

      return {
        id: st.id,
        nama: st.nama_lengkap || "Siswa",
        email,
        nisn: st.nisn || "-",
        foto: (st as any).foto_url || null,
        poin: st.poin || 0,
        streak: st.streak || 0,
        namaKelas,
        kelasList: joinedKelas,
        status: hasCompletedAny ? "Sudah Mengerjakan" : "Belum Mengerjakan",
        hasCompletedAny,
        completedCount: studentFinishedCount,
        pendingCount,
        totalAssignments,
        // 3 Kategori Mandiri
        kuisCompletedCount: kuisDoneCount,
        kuisTotalCount: kuisAssessments.length,
        kuisAverage,
        kuisAssessments,

        ulanganCompletedCount: ulanganDoneCount,
        ulanganTotalCount: ulanganAssessments.length,
        ulanganAverage,
        ulanganAssessments,

        ujianCompletedCount: ujianDoneCount,
        ujianTotalCount: ujianAssessments.length,
        ujianScore,
        ujianAssessments,

        rataRataNilai: nilaiAkhir,
        statusKetuntasan,
        assessments: allStudentAssessments,
      };
    });

    const rataRataKelas = classScoreCount > 0 ? Math.round(classTotalScoreSum / classScoreCount) : 0;

    return NextResponse.json({
      success: true,
      students: formattedStudents,
      availableKelas,
      summary: {
        totalSiswa: formattedStudents.length,
        totalSudahMengerjakan: studentsCompletedCount,
        totalBelumMengerjakan: studentsPendingCount,
        rataRataKelas,
      },
    });
  } catch (err: any) {
    console.error("Error GET /api/guru/siswa:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
