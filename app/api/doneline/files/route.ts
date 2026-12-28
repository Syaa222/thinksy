import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getDbPool } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth/server-guard";
import {
  detectFileCategory,
  detectGoogleProductCategory,
  ensureDonelineSchema,
} from "@/lib/doneline-db";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "doneline");

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    await ensureDonelineSchema();
    const { searchParams } = new URL(req.url);
    const folderId = searchParams.get("folderId");
    if (!folderId) {
      return NextResponse.json({ success: false, error: "folderId wajib diisi." }, { status: 400 });
    }

    const pool = getDbPool();
    const res = await pool.query(
      `SELECT * FROM public.doneline_files WHERE folder_id = $1 ORDER BY dibuat_pada DESC`,
      [folderId]
    );

    return NextResponse.json({
      success: true,
      files: res.rows,
    });
  } catch (err: any) {
    console.error("[DONELINE FILES GET ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal memuat file." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    await ensureDonelineSchema();
    const pool = getDbPool();
    const contentType = req.headers.get("content-type") || "";

    // Mode 1: Multipart Upload (PDF, Word, Excel, PowerPoint, Gambar)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const folderId = String(formData.get("folderId") || "").trim();
      const file = formData.get("file") as File | null;

      if (!folderId || !file) {
        return NextResponse.json(
          { success: false, error: "Folder dan file wajib dipilih." },
          { status: 400 }
        );
      }

      if (file.size > 25 * 1024 * 1024) {
        return NextResponse.json(
          { success: false, error: "Ukuran file maksimal 25 MB." },
          { status: 400 }
        );
      }

      if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      }

      const safeOrig = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storedName = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${safeOrig}`;
      const fullPath = path.join(UPLOAD_DIR, storedName);
      const buffer = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(fullPath, buffer);

      const fileUrl = `/uploads/doneline/${storedName}`;
      const kategori = detectFileCategory(file.name);

      const ins = await pool.query(
        `INSERT INTO public.doneline_files
           (folder_id, nama_file, tipe_item, kategori, file_url, ukuran_bytes, pengupload_id, pengupload_nama, pengupload_peran)
         VALUES ($1, $2, 'upload', $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          folderId,
          file.name,
          kategori,
          fileUrl,
          file.size,
          auth.user.id,
          auth.profil?.nama_lengkap || "Pengguna",
          auth.profil?.peran || "siswa",
        ]
      );

      return NextResponse.json({
        success: true,
        message: `File "${file.name}" berhasil diupload!`,
        file: ins.rows[0],
      });
    }

    // Mode 2: JSON Tautan Produk Google (Docs, Sheets, Slides, Forms, Drive)
    const body = await req.json().catch(() => ({}));
    const folderId = String(body.folderId || "").trim();
    const namaFile = String(body.namaFile || body.nama_file || "").trim();
    const rawUrl = String(body.url || body.file_url || "").trim();
    const explicitProduct = String(body.kategori || "").trim();

    if (!folderId || !namaFile || !rawUrl) {
      return NextResponse.json(
        { success: false, error: "Folder, nama dokumen, dan tautan Google wajib diisi." },
        { status: 400 }
      );
    }

    const finalUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const kategori = detectGoogleProductCategory(finalUrl, explicitProduct);

    const ins = await pool.query(
      `INSERT INTO public.doneline_files
         (folder_id, nama_file, tipe_item, kategori, file_url, ukuran_bytes, pengupload_id, pengupload_nama, pengupload_peran)
       VALUES ($1, $2, 'google_link', $3, $4, 0, $5, $6, $7)
       RETURNING *`,
      [
        folderId,
        namaFile,
        kategori,
        finalUrl,
        auth.user.id,
        auth.profil?.nama_lengkap || "Pengguna",
        auth.profil?.peran || "siswa",
      ]
    );

    return NextResponse.json({
      success: true,
      message: `Tautan "${namaFile}" berhasil ditambahkan!`,
      file: ins.rows[0],
    });
  } catch (err: any) {
    console.error("[DONELINE FILES POST ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal mengupload file." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    await ensureDonelineSchema();
    const pool = getDbPool();
    const { searchParams } = new URL(req.url);
    const fileId = searchParams.get("fileId");
    if (!fileId) {
      return NextResponse.json({ success: false, error: "fileId wajib diisi." }, { status: 400 });
    }

    const fRes = await pool.query(
      `SELECT fl.*, fo.pemilik_id AS folder_owner_id
       FROM public.doneline_files fl
       JOIN public.doneline_folders fo ON fo.id = fl.folder_id
       WHERE fl.id = $1 LIMIT 1`,
      [fileId]
    );
    const item = fRes.rows[0];
    if (!item) {
      return NextResponse.json({ success: false, error: "File tidak ditemukan." }, { status: 404 });
    }

    const isAdmin = ["admin", "admin_sekolah", "superadmin"].includes(
      String(auth.profil?.peran || "").toLowerCase()
    );
    const canDelete =
      isAdmin ||
      String(item.pengupload_id) === String(auth.user.id) ||
      String(item.folder_owner_id) === String(auth.user.id);

    if (!canDelete) {
      return NextResponse.json(
        { success: false, error: "Hanya pengupload, pemilik folder, atau admin yang dapat menghapus file ini." },
        { status: 403 }
      );
    }

    await pool.query(`DELETE FROM public.doneline_files WHERE id = $1`, [fileId]);

    if (item.tipe_item === "upload" && String(item.file_url || "").startsWith("/uploads/doneline/")) {
      try {
        const diskPath = path.join(process.cwd(), "public", item.file_url);
        if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
      } catch {}
    }

    return NextResponse.json({ success: true, message: `File "${item.nama_file}" dihapus.` });
  } catch (err: any) {
    console.error("[DONELINE FILES DELETE ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal menghapus file." },
      { status: 500 }
    );
  }
}
