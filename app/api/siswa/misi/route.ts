import { NextResponse } from "next/server";
import { autoClaimMisi } from "@/lib/misi";
import { requireApiAuth } from "@/lib/auth/server-guard";


// ─── GET: Ambil misi harian siswa (Kosong sesuai batasan MVP) ───────────────
export async function GET() {
  const auth = await requireApiAuth();
  if (auth.response) return auth.response;

  return NextResponse.json({
    success: true,
    missions: [],
    message: "Gamifikasi & misi harian dinonaktifkan sesuai modul kerja MVP Thinksy.",
  });
}

// ─── POST: Klaim reward misi harian (Dinonaktifkan) ───────────────────────────
export async function POST() {
  const auth = await requireApiAuth();
  if (auth.response) return auth.response;

  return NextResponse.json({
    success: false,
    error: "Fitur klaim misi dan poin telah dinonaktifkan sesuai spesifikasi modul kerja MVP.",
  });
}
