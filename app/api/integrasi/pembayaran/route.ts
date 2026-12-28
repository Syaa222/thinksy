import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDbPool } from "@/lib/db";
import {
  normalizePaymentStatus,
  updateStudentPaymentStatus,
} from "@/lib/exam-card-password";

export const dynamic = "force-dynamic";

function getExpectedApiKey(): string {
  return (
    process.env.PAYMENT_WEBHOOK_API_KEY ||
    process.env.THINKSY_PAYMENT_API_KEY ||
    "THINKSY-PAY-2026-SECRET"
  );
}

function isApiKeyValid(provided: string | null): boolean {
  if (!provided) return false;
  const expected = getExpectedApiKey();
  const a = Buffer.from(provided.trim());
  const b = Buffer.from(expected.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  const apiKey =
    req.headers.get("x-api-key") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    null;

  if (!isApiKeyValid(apiKey)) {
    return NextResponse.json(
      { error: "Unauthorized. Sertakan header x-api-key yang valid." },
      { status: 401 }
    );
  }

  return NextResponse.json({
    success: true,
    service: "THINKSY Payment → Exam Card Integration Webhook",
    endpoint: "/api/integrasi/pembayaran",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "<PAYMENT_WEBHOOK_API_KEY>",
    },
    acceptedStatus: ["lunas", "belum_lunas", "dispensasi"],
    exampleSinglePayload: {
      nisn: "0081234567",
      status: "lunas",
      periode: "PTS/PAS 2026/2027",
    },
    exampleBatchPayload: {
      periode: "PTS/PAS 2026/2027",
      items: [
        { nisn: "0081234567", status: "lunas" },
        { email: "siswa@sekolah.sch.id", status: "lunas" },
      ],
    },
  });
}

export async function POST(req: Request) {
  try {
    const apiKey =
      req.headers.get("x-api-key") ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      null;

    if (!isApiKeyValid(apiKey)) {
      return NextResponse.json(
        { error: "Unauthorized. Header x-api-key tidak valid." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const pool = getDbPool();
    const defaultPeriode = body.periode ? String(body.periode).trim() : undefined;

    const rawItems: any[] = Array.isArray(body.items)
      ? body.items
      : [body];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Payload kosong. Kirimkan nisn/email/studentId dan status." },
        { status: 400 }
      );
    }

    const results: Array<{
      identifier: string;
      updated: boolean;
      studentId?: string;
      nama_lengkap?: string;
      nomor_peserta_ujian?: string;
      status: string;
      kartu_ujian_aktif: boolean;
    }> = [];

    let updatedCount = 0;

    for (const item of rawItems) {
      const studentId = item.studentId ? String(item.studentId).trim() : undefined;
      const nisn = item.nisn ? String(item.nisn).trim() : undefined;
      const email = item.email ? String(item.email).trim() : undefined;
      const status = normalizePaymentStatus(item.status);
      const periode = item.periode ? String(item.periode).trim() : defaultPeriode;
      const identifier = nisn || email || studentId || "-";

      if (!studentId && !nisn && !email) {
        results.push({
          identifier,
          updated: false,
          status,
          kartu_ujian_aktif: false,
        });
        continue;
      }

      const res = await updateStudentPaymentStatus(pool, {
        studentId,
        nisn,
        email,
        status,
        periode,
      });

      if (res.updated) updatedCount++;
      results.push({
        identifier,
        updated: res.updated,
        studentId: res.studentId,
        nama_lengkap: res.nama_lengkap,
        nomor_peserta_ujian: res.nomor_peserta_ujian,
        status: res.status,
        kartu_ujian_aktif:
          res.updated && (res.status === "lunas" || res.status === "dispensasi"),
      });
    }

    return NextResponse.json({
      success: true,
      updatedCount,
      totalReceived: rawItems.length,
      results,
      message: `${updatedCount} dari ${rawItems.length} status pembayaran & kartu ujian siswa berhasil disinkronkan.`,
    });
  } catch (err: any) {
    console.error("[PAYMENT WEBHOOK ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Gagal memproses webhook pembayaran." },
      { status: 500 }
    );
  }
}
