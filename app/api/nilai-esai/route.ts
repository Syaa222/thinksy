import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { gradeSingleEssayWithAi, GradeEssayResult } from "@/lib/nilai-esai";

export type { GradeEssayResult };

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const adminDb = createAdminClient();

    // 1. Auth check
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Anda harus masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { soalId, jawabanTeks, jawabanId } = body;

    if (!soalId || !jawabanTeks) {
      return NextResponse.json(
        { error: "Parameter soalId dan jawabanTeks wajib diisi." },
        { status: 400 }
      );
    }

    // 2. Fetch soal & rubrik
    const { data: soal, error: soalErr } = await adminDb
      .from("soal")
      .select("id, pertanyaan, rubrik, kunci_jawaban, pembahasan, poin")
      .eq("id", soalId)
      .maybeSingle();

    if (soalErr || !soal) {
      return NextResponse.json(
        { error: "Soal tidak ditemukan." },
        { status: 404 }
      );
    }

    // 3. Evaluasi Esai menggunakan Gemini 3.1 Flash Lite & Rubrik
    const { result, tokens, latensiMs } = await gradeSingleEssayWithAi(
      soal.pertanyaan,
      soal.rubrik,
      jawabanTeks,
      soal.kunci_jawaban,
      soal.pembahasan
    );

    // 4. Update jawaban record jika jawabanId disertakan
    if (jawabanId) {
      await adminDb
        .from("jawaban")
        .update({
          nilai: result.skor_total,
          umpan_balik_ai: result.umpan_balik,
          keyakinan_ai: result.keyakinan,
          status_penilaian: "sementara_menunggu_guru",
          is_benar: result.skor_total >= 70,
        })
        .eq("id", jawabanId);
    }

    // 5. Catat log AI
    const totalTokens = tokens.input + tokens.output;
    const biayaUsd = (tokens.input * 0.075 + tokens.output * 0.3) / 1_000_000;

    await adminDb.from("log_ai").insert({
      pengguna_id: user.id,
      fitur: "grading_esai",
      model: "gemini-3.1-flash-lite",
      prompt_tokens: tokens.input,
      completion_tokens: tokens.output,
      total_tokens: totalTokens,
      biaya_usd: biayaUsd,
      latensi_ms: latensiMs,
      sukses: true,
    });

    return NextResponse.json({
      success: true,
      evaluation: result,
      statusPenilaian: "sementara_menunggu_guru",
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal mengevaluasi jawaban esai." },
      { status: 500 }
    );
  }
}
