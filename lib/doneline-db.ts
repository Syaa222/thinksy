import { getDbPool } from "@/lib/db";

let donelineSchemaReady = false;

export async function ensureDonelineSchema(): Promise<void> {
  if (donelineSchemaReady) return;
  const pool = getDbPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.doneline_folders (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      nama TEXT NOT NULL,
      deskripsi TEXT DEFAULT '',
      kode_join TEXT NOT NULL UNIQUE,
      warna TEXT DEFAULT '#2563EB',
      pemilik_id UUID NOT NULL,
      pemilik_nama TEXT NOT NULL,
      pemilik_peran TEXT NOT NULL DEFAULT 'guru',
      dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS public.doneline_folder_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      folder_id UUID NOT NULL REFERENCES public.doneline_folders(id) ON DELETE CASCADE,
      user_id UUID NOT NULL,
      bergabung_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (folder_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS public.doneline_files (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      folder_id UUID NOT NULL REFERENCES public.doneline_folders(id) ON DELETE CASCADE,
      nama_file TEXT NOT NULL,
      tipe_item TEXT NOT NULL DEFAULT 'upload',
      kategori TEXT NOT NULL DEFAULT 'pdf',
      file_url TEXT NOT NULL,
      ukuran_bytes BIGINT DEFAULT 0,
      pengupload_id UUID NOT NULL,
      pengupload_nama TEXT NOT NULL,
      pengupload_peran TEXT NOT NULL DEFAULT 'guru',
      dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  donelineSchemaReady = true;
}

export function generateDonelineCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "DL";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function detectFileCategory(filename: string): string {
  const ext = (filename.split(".").pop() || "").toLowerCase();
  if (ext === "pdf") return "pdf";
  if (["doc", "docx", "rtf", "odt"].includes(ext)) return "word";
  if (["xls", "xlsx", "csv", "ods"].includes(ext)) return "excel";
  if (["ppt", "pptx", "odp"].includes(ext)) return "ppt";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  return "other";
}

export function detectGoogleProductCategory(url: string, explicit?: string): string {
  if (
    explicit &&
    ["google_docs", "google_sheets", "google_slides", "google_forms", "google_drive"].includes(
      explicit
    )
  ) {
    return explicit;
  }
  const u = url.toLowerCase();
  if (u.includes("docs.google.com/document")) return "google_docs";
  if (u.includes("docs.google.com/spreadsheets")) return "google_sheets";
  if (u.includes("docs.google.com/presentation")) return "google_slides";
  if (u.includes("docs.google.com/forms") || u.includes("forms.gle")) return "google_forms";
  return "google_drive";
}
