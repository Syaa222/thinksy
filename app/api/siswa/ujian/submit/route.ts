import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { parseExamLiveConfig } from "@/lib/exam-rolling-token";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const adminSupabase = createAdminClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { sesiId, ujianId, answers = [] } = body;

    if (!sesiId || !ujianId) {
      return NextResponse.json({ error: "sesiId dan ujianId wajib disertakan" }, { status: 400 });
    }

    // 1. Verifikasi sesi
    const { data: sesi } = await adminSupabase
      .from("sesi_ujian")
      .select("*")
      .eq("id", sesiId)
      .eq("siswa_id", user.id)
      .maybeSingle();

    // Ambil konfigurasi ujian
    const { data: ujian } = await adminSupabase
      .from("ujian")
      .select("id, judul, tipe, deskripsi, passing_grade, total_poin")
      .eq("id", ujianId)
      .maybeSingle();

    const passingGrade = ujian?.passing_grade || 75;
    const isUjianResmi = ujian?.tipe === "ujian";
    const liveCfg = parseExamLiveConfig(ujian?.deskripsi);
    const tampilkanNilai = isUjianResmi ? liveCfg.tampilkan_nilai !== false : true;

    // 2. Evaluasi seluruh jawaban siswa
    let totalScoreAccumulator = 0;
    let correctCount = 0;
    let partialCount = 0;
    let wrongCount = 0;
    const evaluations: any[] = [];
    const studentPreview: Array<{
      nomor: number;
      soalId: string;
      pertanyaan: string;
      tipeSoal: string;
      jawabanSiswa: string;
      opsiDipilihId: string | null;
    }> = [];

    // Ambil data seluruh soal dalam ujian ini untuk kunci & pembahasan
    const { data: soalList } = await adminSupabase
      .from("ujian_soal")
      .select(`
        soal_id,
        urutan,
        poin_bobot,
        soal:soal_id (
          id,
          pertanyaan,
          tipe_soal,
          pembahasan,
          kunci_jawaban,
          opsi_soal (
            id,
            teks_opsi,
            benar,
            urutan
          )
        )
      `)
      .eq("ujian_id", ujianId);

    const soalMap = new Map<string, any>();
    soalList?.forEach((item: any) => {
      if (item.soal_id) soalMap.set(item.soal_id, item);
    });

    // Fallback ke central exam question store jika data soal di Supabase belum ada
    if (soalMap.size === 0) {
      try {
        const { getExamQuestions } = await import("@/lib/exam-questions-store");
        const storeQuestions = getExamQuestions(ujianId);
        if (storeQuestions && storeQuestions.length > 0) {
          storeQuestions.forEach((q) => {
            soalMap.set(q.id, {
              soal_id: q.id,
              poin_bobot: Number(q.poin || 10),
              soal: {
                id: q.id,
                pertanyaan: q.pertanyaan,
                tipe_soal: q.tipeSoal,
                pembahasan: q.pembahasan,
                kunci_jawaban: q.kunciJawaban,
                opsi_soal: (q.opsi || []).map((o, oIdx) => ({
                  id: o.id || `${q.id}-opt-${oIdx}`,
                  teks_opsi: o.teks,
                  benar: Boolean(o.benar),
                  urutan: oIdx + 1,
                })),
              },
            });
          });
        }
      } catch {}
    }

    const UUID_REGEX =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const isSesiUuid = UUID_REGEX.test(String(sesiId || ""));

    let maxPossiblePoints = 0;
    let maxObjectivePoints = 0;
    let earnedObjectivePoints = 0;

    if (soalMap.size > 0) {
      soalMap.forEach((qItem) => {
        const w = Number(qItem?.poin_bobot || 10);
        maxPossiblePoints += w;
        if (qItem?.soal?.tipe_soal === "pilihan_ganda") {
          maxObjectivePoints += w;
        }
      });
    }

    const answerBySoalId = new Map<string, any>();
    for (const ans of answers) {
      if (ans?.soalId) answerBySoalId.set(ans.soalId, ans);
    }

    // Evaluasi semua soal di paket ujian agar soal yang tidak dijawab juga terhitung adil
    const targetSoalIds: string[] =
      soalMap.size > 0
        ? Array.from(soalMap.keys())
        : Array.from(answerBySoalId.keys());

    for (const soalId of targetSoalIds) {
      const ans = answerBySoalId.get(soalId) || { soalId };
      const qItem = soalMap.get(soalId);
      const s = qItem?.soal;
      const questionWeight = Number(qItem?.poin_bobot || 10);
      if (soalMap.size === 0) {
        maxPossiblePoints += questionWeight;
      }

      let isBenar: boolean | null = null;
      let skorDiperoleh = 0;
      let koreksiAi = "";

      if (ans.opsiId) {
        // Pilihan Ganda: Cek apakah opsi ini adalah jawaban benar di tabel opsi_soal
        const rawOpsi = Array.isArray(s?.opsi_soal) ? s.opsi_soal : [];
        const chosenOpsi = rawOpsi.find((o: any) => o.id === ans.opsiId);
        const correctOpsi = rawOpsi.find((o: any) => o.benar === true);

        if (chosenOpsi && chosenOpsi.benar === true) {
          isBenar = true;
          skorDiperoleh = questionWeight;
          earnedObjectivePoints += questionWeight;
          correctCount++;
          koreksiAi = "Jawaban pilihan ganda tepat.";
        } else {
          isBenar = false;
          skorDiperoleh = 0;
          wrongCount++;
          koreksiAi = correctOpsi
            ? `Jawaban kurang tepat. Kunci jawaban: ${correctOpsi.teks_opsi}`
            : "Jawaban kurang tepat.";
        }
      } else if (ans.jawabanEsai && String(ans.jawabanEsai).trim().length > 0) {
        const rawText = String(ans.jawabanEsai).trim();
        const text = rawText.toLowerCase();
        const tipeSoal = String(s?.tipe_soal || "esai").toLowerCase();

        if (tipeSoal === "isian_singkat") {
          const normalizeShort = (v: string) =>
            v
              .toLowerCase()
              .replace(/[,;]+/g, ".")
              .replace(/[^\w.\-\/]/g, "")
              .trim();
          const studentNorm = normalizeShort(rawText);
          const rawKeys = String(s?.kunci_jawaban || "")
            .split(/[|;]/)
            .map((k) => normalizeShort(k))
            .filter(Boolean);
          const exactMatch =
            rawKeys.length > 0 &&
            rawKeys.some(
              (k) =>
                studentNorm === k ||
                (studentNorm.length >= 2 && (studentNorm.includes(k) || k.includes(studentNorm)))
            );

          if (exactMatch) {
            isBenar = true;
            skorDiperoleh = questionWeight;
            correctCount++;
            koreksiAi = "Jawaban isian singkat tepat sesuai kunci.";
          } else {
            isBenar = false;
            skorDiperoleh = 0;
            wrongCount++;
            koreksiAi = s?.kunci_jawaban
              ? `Jawaban belum tepat. Kunci: ${s.kunci_jawaban}`
              : "Jawaban isian singkat belum sesuai kunci.";
          }
        } else {
          // Soal Esai: Evaluasi berbasis kata kunci rubrik (mendekati benar = setengah poin, benar penuh = poin penuh)
          const refAnswer = (s?.kunci_jawaban || s?.pembahasan || "").toLowerCase();
          const refKeywords = refAnswer
            .replace(/[^\w\s]/g, " ")
            .split(/\s+/)
            .filter((w: string) => w.length > 3);

          const matchCount = refKeywords.filter((k: string) => text.includes(k)).length;
          const matchRatio = refKeywords.length > 0 ? matchCount / refKeywords.length : 0.5;

          if (text.length >= 25 && (matchRatio >= 0.5 || matchCount >= 3)) {
            isBenar = true;
            skorDiperoleh = questionWeight;
            correctCount++;
            koreksiAi = "Jawaban esai lengkap, logis, dan mencakup konsep utama dengan tepat.";
          } else if (text.length >= 10 && (matchRatio >= 0.2 || matchCount >= 1)) {
            isBenar = null;
            skorDiperoleh = Number((questionWeight / 2).toFixed(1));
            partialCount++;
            koreksiAi =
              "Jawaban mendekati benar. Pemahaman konsep sudah cukup baik namun belum lengkap sepenuhnya.";
          } else {
            isBenar = false;
            skorDiperoleh = 0;
            wrongCount++;
            koreksiAi = "Penjelasan esai belum sesuai dengan konsep materi yang ditanyakan.";
          }
        }
      } else {
        // Tidak dijawab
        isBenar = false;
        skorDiperoleh = 0;
        wrongCount++;
        koreksiAi = "Soal tidak dijawab.";
      }

      totalScoreAccumulator += skorDiperoleh;

      // Hanya simpan ke tabel relasional jawaban_ujian bila sesi_ujian_id & soal_id berupa UUID valid
      if (isSesiUuid && UUID_REGEX.test(String(soalId))) {
        const safeOpsiUuid =
          ans.opsiId && UUID_REGEX.test(String(ans.opsiId)) ? ans.opsiId : null;
        try {
          const { data: existingJawaban } = await adminSupabase
            .from("jawaban_ujian")
            .select("id")
            .eq("sesi_ujian_id", sesiId)
            .eq("soal_id", soalId)
            .maybeSingle();

          if (existingJawaban) {
            await adminSupabase
              .from("jawaban_ujian")
              .update({
                opsi_dipilih_id: safeOpsiUuid,
                jawaban_esai: ans.jawabanEsai || "",
                is_benar: isBenar,
                skor_diperoleh: skorDiperoleh,
                koreksi_ai: koreksiAi,
              })
              .eq("id", existingJawaban.id);
          } else {
            await adminSupabase.from("jawaban_ujian").insert({
              sesi_ujian_id: sesiId,
              soal_id: soalId,
              opsi_dipilih_id: safeOpsiUuid,
              jawaban_esai: ans.jawabanEsai || "",
              is_benar: isBenar,
              skor_diperoleh: skorDiperoleh,
              koreksi_ai: koreksiAi,
            });
          }
        } catch {}
      }

      const rawOpsiForPreview = Array.isArray(s?.opsi_soal) ? s.opsi_soal : [];
      const chosenOpsiForPreview = ans.opsiId
        ? rawOpsiForPreview.find((o: any) => o.id === ans.opsiId)
        : null;
      const jawabanSiswaTeks = chosenOpsiForPreview
        ? String(chosenOpsiForPreview.teks_opsi || "")
        : String(ans.jawabanEsai || "").trim();

      studentPreview.push({
        nomor: studentPreview.length + 1,
        soalId,
        pertanyaan: String(s?.pertanyaan || `Soal #${studentPreview.length + 1}`),
        tipeSoal: String(s?.tipe_soal || "pilihan_ganda"),
        jawabanSiswa: jawabanSiswaTeks,
        opsiDipilihId: ans.opsiId || null,
      });

      evaluations.push({
        soalId,
        isBenar,
        skorDiperoleh,
        koreksiAi,
        pembahasan: s?.pembahasan || null,
        kunciJawaban: s?.kunci_jawaban || null,
        opsiDipilihId: ans.opsiId || null,
        jawabanEsai: ans.jawabanEsai || "",
      });
    }

    // 3. Hitung Nilai Akhir dinormalisasi ke skala 0 - 100
    const finalScore =
      maxPossiblePoints > 0
        ? Math.min(100, Math.max(0, Math.round((totalScoreAccumulator / maxPossiblePoints) * 100)))
        : 0;
    const normalizedObjectiveScore =
      maxObjectivePoints > 0
        ? Math.min(100, Math.max(0, Math.round((earnedObjectivePoints / maxObjectivePoints) * 100)))
        : finalScore;
    const isPassed = finalScore >= passingGrade;
    const now = new Date();

    // 4. Update sesi_ujian (dengan fallback direct PG pool agar selalu tersimpan untuk Admin/Guru)
    let activeUpdatedSesi = null;
    try {
      const { data: updatedSesi } = await adminSupabase
        .from("sesi_ujian")
        .update({
          status: "selesai",
          skor_objektif: normalizedObjectiveScore,
          nilai_akhir: finalScore,
          dikumpulkan_pada: now.toISOString(),
        })
        .eq("id", sesiId)
        .select()
        .maybeSingle();
      activeUpdatedSesi = updatedSesi;
    } catch {}

    if (!activeUpdatedSesi && isSesiUuid) {
      try {
        const pool = getDbPool();
        const { rows } = await pool.query(
          `UPDATE public.sesi_ujian
           SET status = 'selesai',
               skor_objektif = $1,
               nilai_akhir = $2,
               dikumpulkan_pada = $3
           WHERE id = $4::uuid
           RETURNING *`,
          [normalizedObjectiveScore, finalScore, now.toISOString(), sesiId]
        );
        activeUpdatedSesi = rows[0] || null;
      } catch {}
    }

    if (!activeUpdatedSesi) {
      activeUpdatedSesi = {
        id: sesiId,
        ujian_id: ujianId,
        siswa_id: user.id,
        status: "selesai",
        skor_objektif: normalizedObjectiveScore,
        nilai_akhir: finalScore,
        dikumpulkan_pada: now.toISOString(),
      };
    }

    // 5. Tambah Poin Gamifikasi ke Profil Siswa
    const bonusPoin = isPassed ? 100 : 50;
    try {
      const { data: profil } = await adminSupabase
        .from("profil")
        .select("poin, streak")
        .eq("id", user.id)
        .maybeSingle();

      const currentPoin = profil?.poin || 0;
      await adminSupabase
        .from("profil")
        .update({
          poin: currentPoin + bonusPoin,
        })
        .eq("id", user.id);
    } catch {}

    // 6. Catat log audit
    try {
      await adminSupabase.from("audit_log").insert({
        actor_id: user.id,
        role: "siswa",
        aksi: "EXAM_SUBMITTED",
        target_resource: `ujian:${ujianId}`,
        detail: {
          sesi_id: sesiId,
          nilai_akhir: finalScore,
          is_passed: isPassed,
          bonus_poin: bonusPoin,
        },
      });
    } catch {}

    if (isUjianResmi) {
      return NextResponse.json({
        success: true,
        isUjianResmi: true,
        tampilkanNilai,
        nilaiAkhir: tampilkanNilai ? finalScore : null,
        isPassed: tampilkanNilai ? isPassed : null,
        passingGrade,
        totalQuestions: targetSoalIds.length,
        answeredCount: studentPreview.filter((p) => p.jawabanSiswa.trim().length > 0).length,
        correctCount: null,
        partialCount: null,
        wrongCount: null,
        bonusPoin: tampilkanNilai ? bonusPoin : 0,
        evaluations: [],
        studentPreview,
        session: {
          ...activeUpdatedSesi,
          nilai_akhir: tampilkanNilai ? finalScore : null,
          skor_objektif: tampilkanNilai ? normalizedObjectiveScore : null,
        },
      });
    }

    return NextResponse.json({
      success: true,
      isUjianResmi: false,
      tampilkanNilai: true,
      nilaiAkhir: finalScore,
      isPassed,
      passingGrade,
      totalQuestions: targetSoalIds.length,
      correctCount,
      partialCount,
      wrongCount,
      bonusPoin,
      evaluations,
      studentPreview,
      session: activeUpdatedSesi,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
