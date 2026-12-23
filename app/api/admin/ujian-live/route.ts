import { NextResponse } from "next/server";
import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import {
  ExamQuestion,
  getExamPackage,
  saveExamPackage,
} from "@/lib/exam-questions-store";
import {
  embedExamLiveConfig,
  getRollingTokenState,
  parseExamLiveConfig,
} from "@/lib/exam-rolling-token";

const DEFAULT_SEKOLAH_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const url = new URL(req.url);
    const ujianId = url.searchParams.get("ujianId");
    const adminDb = createAdminClient();
    const nowMs = Date.now();

    // Detail 1 ujian: daftar peserta masuk + daftar butir soal
    if (ujianId) {
      const { data: exam } = await adminDb
        .from("ujian")
        .select("*")
        .eq("id", ujianId)
        .maybeSingle();

      if (!exam) {
        return NextResponse.json(
          { error: "Room ujian tidak ditemukan." },
          { status: 404 }
        );
      }

      const cfg = parseExamLiveConfig(exam.deskripsi);
      const rollingEnabled = cfg.rolling_token !== false;
      const tokenState = getRollingTokenState(exam.id, cfg.token_salt || "v1", nowMs);

      const pkg = getExamPackage(exam.id);
      const soalList: ExamQuestion[] = pkg?.soalList || [];

      const { data: sessions } = await adminDb
        .from("sesi_ujian")
        .select(
          "id, siswa_id, status, nilai_akhir, server_start_time, server_end_time, jumlah_pelanggaran, jawaban_sementara"
        )
        .eq("ujian_id", exam.id)
        .order("server_start_time", { ascending: false });

      const siswaIds = Array.from(
        new Set((sessions || []).map((s: any) => s.siswa_id).filter(Boolean))
      );

      const profileMap = new Map<
        string,
        { nama: string; nisn: string; kelas: string }
      >();

      if (siswaIds.length > 0) {
        try {
          const pool = getDbPool();
          const { rows } = await pool.query(
            `SELECT p.id, p.nama_lengkap, p.nisn,
                    COALESCE(k.nama_kelas, p.jurusan, '-') AS nama_kelas
             FROM public.profil p
             LEFT JOIN LATERAL (
               SELECT k2.nama_kelas
               FROM public.anggota_kelas ak
               JOIN public.kelas k2 ON k2.id = ak.kelas_id
               WHERE ak.siswa_id = p.id
               ORDER BY ak.dibuat_pada DESC
               LIMIT 1
             ) k ON true
             WHERE p.id = ANY($1::uuid[])`,
            [siswaIds]
          );
          rows.forEach((r: any) => {
            profileMap.set(String(r.id), {
              nama: String(r.nama_lengkap || "Siswa"),
              nisn: String(r.nisn || "-"),
              kelas: String(r.nama_kelas || "-"),
            });
          });
        } catch {}
      }

      const participants = (sessions || []).map((s: any) => {
        const p = profileMap.get(String(s.siswa_id)) || {
          nama: "Siswa",
          nisn: "-",
          kelas: "-",
        };
        let answeredCount = 0;
        if (s.jawaban_sementara && typeof s.jawaban_sementara === "object") {
          answeredCount = Object.keys(s.jawaban_sementara).length;
        }
        return {
          sesiId: s.id,
          siswaId: s.siswa_id,
          nama: p.nama,
          nisn: p.nisn,
          kelas: p.kelas,
          status: s.status || "berlangsung",
          waktuMasuk: s.server_start_time || null,
          waktuSelesai: s.server_end_time || null,
          nilaiAkhir: s.nilai_akhir ?? null,
          pelanggaran: Number(s.jumlah_pelanggaran || 0),
          answeredCount,
        };
      });

      return NextResponse.json({
        success: true,
        exam: {
          id: exam.id,
          judul: exam.judul,
          mapel: exam.mapel,
          status: exam.status,
          durasi_menit: exam.durasi_menit || 90,
          passing_grade: exam.passing_grade || 75,
          tingkat: cfg.tingkat || 10,
          jurusan: cfg.jurusan || [],
          acak_soal: cfg.acak_soal !== false,
          acak_opsi: cfg.acak_opsi !== false,
          rolling_token: rollingEnabled,
          liveToken: rollingEnabled ? tokenState.token : exam.token || tokenState.token,
          remainingSeconds: rollingEnabled ? tokenState.remainingSeconds : 0,
          totalSoal: soalList.length,
        },
        soalList,
        participants,
      });
    }

    // List seluruh Room Ujian Resmi
    const { data: exams, error } = await adminDb
      .from("ujian")
      .select(
        "id, judul, deskripsi, mapel, tipe, durasi_menit, passing_grade, status, token, dibuat_pada"
      )
      .eq("tipe", "ujian")
      .order("dibuat_pada", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const examIds = (exams || []).map((e: any) => e.id);
    const statsMap = new Map<
      string,
      { total: number; sedang: number; selesai: number; terkunci: number }
    >();

    if (examIds.length > 0) {
      const { data: sessRows } = await adminDb
        .from("sesi_ujian")
        .select("ujian_id, status")
        .in("ujian_id", examIds);

      (sessRows || []).forEach((s: any) => {
        const cur = statsMap.get(s.ujian_id) || {
          total: 0,
          sedang: 0,
          selesai: 0,
          terkunci: 0,
        };
        cur.total += 1;
        if (s.status === "selesai") cur.selesai += 1;
        else if (s.status === "terkunci") cur.terkunci += 1;
        else cur.sedang += 1;
        statsMap.set(s.ujian_id, cur);
      });
    }

    const items = (exams || []).map((e: any) => {
      const cfg = parseExamLiveConfig(e.deskripsi);
      const rollingEnabled = cfg.rolling_token !== false;
      const tokenState = getRollingTokenState(e.id, cfg.token_salt || "v1", nowMs);
      const pkg = getExamPackage(e.id);
      const st = statsMap.get(e.id) || {
        total: 0,
        sedang: 0,
        selesai: 0,
        terkunci: 0,
      };

      return {
        id: e.id,
        judul: e.judul,
        mapel: e.mapel || "Umum",
        status: e.status || "dipublikasi",
        durasi_menit: e.durasi_menit || 90,
        passing_grade: e.passing_grade || 75,
        tingkat: cfg.tingkat || 10,
        jurusan: cfg.jurusan || [],
        acak_soal: cfg.acak_soal !== false,
        acak_opsi: cfg.acak_opsi !== false,
        rolling_token: rollingEnabled,
        liveToken: rollingEnabled ? tokenState.token : e.token || tokenState.token,
        remainingSeconds: rollingEnabled ? tokenState.remainingSeconds : 0,
        totalSoal: pkg?.soalList?.length || 0,
        peserta: st,
        dibuat_pada: e.dibuat_pada,
      };
    });

    return NextResponse.json({
      success: true,
      serverNow: nowMs,
      exams: items,
    });
  } catch (err: any) {
    console.error("[ADMIN UJIAN LIVE GET ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memuat ruang ujian live." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json();
    const action = String(body.action || "");
    const adminDb = createAdminClient();
    const nowMs = Date.now();

    // 1. Admin membuat Room Ujian baru langsung + soal opsional
    if (action === "create_exam") {
      const judul = String(body.judul || "").trim();
      const mapel = String(body.mapel || "").trim();
      if (!judul || !mapel) {
        return NextResponse.json(
          { error: "Judul ujian dan mata pelajaran wajib diisi." },
          { status: 400 }
        );
      }

      const tingkat = ([10, 11, 12].includes(Number(body.tingkat))
        ? Number(body.tingkat)
        : 10) as 10 | 11 | 12;
      const jurusan: string[] = Array.isArray(body.jurusan) ? body.jurusan : [];
      const durasiMenit = Math.max(10, Math.min(300, Number(body.durasi_menit || 90)));
      const passingGrade = Math.max(0, Math.min(100, Number(body.passing_grade || 75)));
      const acakSoal = body.acak_soal !== false;
      const acakOpsi = body.acak_opsi !== false;
      const rollingToken = body.rolling_token !== false;

      const examId = crypto.randomUUID();
      const tokenSalt = crypto.randomBytes(4).toString("hex");
      const tokenState = getRollingTokenState(examId, tokenSalt, nowMs);

      const deskripsi = embedExamLiveConfig(
        String(body.deskripsi || `Ujian Resmi CBT ${mapel}`).trim(),
        {
          tingkat,
          jurusan,
          acak_soal: acakSoal,
          acak_opsi: acakOpsi,
          rolling_token: rollingToken,
          token_salt: tokenSalt,
          token_rotated_at: nowMs,
        }
      );

      const { error: insertErr } = await adminDb.from("ujian").insert({
        id: examId,
        sekolah_id: auth.profil.sekolah_id || DEFAULT_SEKOLAH_ID,
        dibuat_oleh: auth.user.id,
        judul,
        deskripsi,
        mapel,
        tipe: "ujian",
        durasi_menit: durasiMenit,
        passing_grade: passingGrade,
        status: "dipublikasi",
        token: tokenState.token,
      });

      if (insertErr) {
        return NextResponse.json({ error: insertErr.message }, { status: 500 });
      }

      const rawSoal: any[] = Array.isArray(body.soalList) ? body.soalList : [];
      const cleanSoal: ExamQuestion[] = rawSoal.map((s, idx) => ({
        id: s.id || `q-${Date.now()}-${idx + 1}`,
        pertanyaan: String(s.pertanyaan || "").trim(),
        tipeSoal: s.tipeSoal || "pilihan_ganda",
        kunciJawaban: String(s.kunciJawaban || "A"),
        pembahasan: String(s.pembahasan || ""),
        poin: Number(s.poin || 10),
        opsi: Array.isArray(s.opsi)
          ? s.opsi.map((o: any, oIdx: number) => ({
              id: o.id || `opt-${idx + 1}-${oIdx}`,
              teks: String(o.teks || ""),
              benar: Boolean(o.benar),
            }))
          : [],
      }));

      saveExamPackage({
        id: examId,
        judul,
        deskripsi,
        mapel,
        tipe: "ujian",
        durasi_menit: durasiMenit,
        passing_grade: passingGrade,
        status: "dipublikasi",
        token: tokenState.token,
        soalList: cleanSoal,
      });

      return NextResponse.json({
        success: true,
        examId,
        liveToken: tokenState.token,
        message: `Room Ujian "${judul}" berhasil dibuat dengan token aktif ${tokenState.token}.`,
      });
    }

    // 2. Simpan / Update daftar soal di Room Ujian
    if (action === "save_questions") {
      const ujianId = String(body.ujianId || "").trim();
      if (!ujianId) {
        return NextResponse.json({ error: "ujianId wajib diisi." }, { status: 400 });
      }

      const { data: exam } = await adminDb
        .from("ujian")
        .select("*")
        .eq("id", ujianId)
        .maybeSingle();

      if (!exam) {
        return NextResponse.json({ error: "Ujian tidak ditemukan." }, { status: 404 });
      }

      const rawSoal: any[] = Array.isArray(body.soalList) ? body.soalList : [];
      const cleanSoal: ExamQuestion[] = rawSoal
        .filter((s) => String(s.pertanyaan || "").trim().length > 0)
        .map((s, idx) => ({
          id: s.id || `q-${Date.now()}-${idx + 1}`,
          pertanyaan: String(s.pertanyaan || "").trim(),
          tipeSoal: s.tipeSoal || "pilihan_ganda",
          kunciJawaban: String(s.kunciJawaban || "A"),
          pembahasan: String(s.pembahasan || ""),
          poin: Number(s.poin || 10),
          opsi: Array.isArray(s.opsi)
            ? s.opsi.map((o: any, oIdx: number) => ({
                id: o.id || `opt-${idx + 1}-${oIdx}`,
                teks: String(o.teks || ""),
                benar: Boolean(o.benar),
              }))
            : [],
        }));

      saveExamPackage({
        id: exam.id,
        judul: exam.judul,
        deskripsi: exam.deskripsi || "",
        mapel: exam.mapel || "Umum",
        tipe: "ujian",
        durasi_menit: exam.durasi_menit || 90,
        passing_grade: exam.passing_grade || 75,
        status: exam.status || "dipublikasi",
        token: exam.token || "",
        soalList: cleanSoal,
      });

      return NextResponse.json({
        success: true,
        totalSoal: cleanSoal.length,
        message: `${cleanSoal.length} soal berhasil disimpan ke Room Ujian.`,
      });
    }

    // 3. Acak Token Instan (Rotate Salt Sekarang)
    if (action === "rotate_token") {
      const ujianId = String(body.ujianId || "").trim();
      const { data: exam } = await adminDb
        .from("ujian")
        .select("id, deskripsi")
        .eq("id", ujianId)
        .maybeSingle();

      if (!exam) {
        return NextResponse.json({ error: "Ujian tidak ditemukan." }, { status: 404 });
      }

      const newSalt = crypto.randomBytes(4).toString("hex");
      const tokenState = getRollingTokenState(exam.id, newSalt, nowMs);
      const nextDesc = embedExamLiveConfig(exam.deskripsi, {
        rolling_token: true,
        token_salt: newSalt,
        token_rotated_at: nowMs,
      });

      await adminDb
        .from("ujian")
        .update({
          token: tokenState.token,
          deskripsi: nextDesc,
        })
        .eq("id", exam.id);

      return NextResponse.json({
        success: true,
        liveToken: tokenState.token,
        remainingSeconds: tokenState.remainingSeconds,
        message: `Token baru diacak: ${tokenState.token}`,
      });
    }

    // 4. Toggle Pengaturan (Buka/Tutup, Acak Soal, Acak Opsi, Rolling Token)
    if (action === "toggle_settings") {
      const ujianId = String(body.ujianId || "").trim();
      const { data: exam } = await adminDb
        .from("ujian")
        .select("id, status, deskripsi")
        .eq("id", ujianId)
        .maybeSingle();

      if (!exam) {
        return NextResponse.json({ error: "Ujian tidak ditemukan." }, { status: 404 });
      }

      const patchCfg: any = {};
      if (typeof body.acak_soal === "boolean") patchCfg.acak_soal = body.acak_soal;
      if (typeof body.acak_opsi === "boolean") patchCfg.acak_opsi = body.acak_opsi;
      if (typeof body.rolling_token === "boolean")
        patchCfg.rolling_token = body.rolling_token;

      const nextDesc = embedExamLiveConfig(exam.deskripsi, patchCfg);
      const nextStatus =
        body.status === "dipublikasi" || body.status === "ditutup"
          ? body.status
          : exam.status;

      await adminDb
        .from("ujian")
        .update({
          status: nextStatus,
          deskripsi: nextDesc,
        })
        .eq("id", exam.id);

      return NextResponse.json({
        success: true,
        message: "Pengaturan Room Ujian berhasil diperbarui.",
      });
    }

    // 5. Aksi Peserta (Unlock / Force Submit / Reset Sesi)
    if (action === "participant_action") {
      const sesiId = String(body.sesiId || "").trim();
      const subAction = String(body.subAction || "");
      if (!sesiId) {
        return NextResponse.json({ error: "sesiId wajib diisi." }, { status: 400 });
      }

      if (subAction === "unlock") {
        await adminDb
          .from("sesi_ujian")
          .update({ status: "berlangsung" })
          .eq("id", sesiId);
        return NextResponse.json({
          success: true,
          message: "Sesi siswa berhasil dibuka kuncinya.",
        });
      }

      if (subAction === "force_submit") {
        await adminDb
          .from("sesi_ujian")
          .update({
            status: "selesai",
            server_end_time: new Date().toISOString(),
          })
          .eq("id", sesiId);
        return NextResponse.json({
          success: true,
          message: "Sesi siswa berhasil diselesaikan paksa.",
        });
      }

      if (subAction === "reset") {
        await adminDb.from("sesi_ujian").delete().eq("id", sesiId);
        return NextResponse.json({
          success: true,
          message: "Sesi siswa berhasil direset. Siswa dapat masuk ulang.",
        });
      }

      return NextResponse.json(
        { error: "subAction tidak dikenali." },
        { status: 400 }
      );
    }

    return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
  } catch (err: any) {
    console.error("[ADMIN UJIAN LIVE POST ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memproses aksi ruang ujian." },
      { status: 500 }
    );
  }
}
