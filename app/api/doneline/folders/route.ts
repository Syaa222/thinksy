import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth/server-guard";
import { ensureDonelineSchema, generateDonelineCode } from "@/lib/doneline-db";

export async function GET() {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    await ensureDonelineSchema();
    const pool = getDbPool();
    const isAdmin = ["admin", "admin_sekolah", "superadmin"].includes(
      String(auth.profil?.peran || "").toLowerCase()
    );

    const query = isAdmin
      ? `
        SELECT
          f.*,
          (SELECT COUNT(*)::int FROM public.doneline_files fl WHERE fl.folder_id = f.id) AS file_count,
          (SELECT COUNT(*)::int FROM public.doneline_folder_members fm WHERE fm.folder_id = f.id) AS member_count,
          (f.pemilik_id = $1) AS is_owner
        FROM public.doneline_folders f
        ORDER BY f.dibuat_pada DESC
      `
      : `
        SELECT
          f.*,
          (SELECT COUNT(*)::int FROM public.doneline_files fl WHERE fl.folder_id = f.id) AS file_count,
          (SELECT COUNT(*)::int FROM public.doneline_folder_members fm WHERE fm.folder_id = f.id) AS member_count,
          (f.pemilik_id = $1) AS is_owner
        FROM public.doneline_folders f
        WHERE f.pemilik_id = $1
           OR EXISTS (
             SELECT 1 FROM public.doneline_folder_members m
             WHERE m.folder_id = f.id AND m.user_id = $1
           )
        ORDER BY f.dibuat_pada DESC
      `;

    const res = await pool.query(query, [auth.user.id]);
    return NextResponse.json({
      success: true,
      folders: res.rows,
      currentUserId: auth.user.id,
      currentUserRole: auth.profil?.peran || "siswa",
    });
  } catch (err: any) {
    console.error("[DONELINE FOLDERS GET ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal memuat folder Doneline." },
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
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "create");

    if (action === "join") {
      const rawInput = String(body.kodeJoin || body.kode_join || "").trim();
      let extracted = rawInput;
      // Ekstrak kode jika pengguna paste link folder (misal ?join=DL8X2K atau mengandung kode DLxxxx)
      const queryMatch = rawInput.match(/[?&](?:join|code|kode)=([A-Za-z0-9_-]+)/i);
      if (queryMatch?.[1]) {
        extracted = queryMatch[1];
      } else {
        const codeMatch = rawInput.match(/\b(DL[A-Z0-9]{4,8})\b/i);
        if (codeMatch?.[1]) extracted = codeMatch[1];
      }
      const rawCode = extracted.trim().toUpperCase();
      if (!rawCode) {
        return NextResponse.json(
          { success: false, error: "Kode atau link folder wajib diisi." },
          { status: 400 }
        );
      }

      const fRes = await pool.query(
        `SELECT * FROM public.doneline_folders WHERE UPPER(kode_join) = $1 LIMIT 1`,
        [rawCode]
      );
      const folder = fRes.rows[0];
      if (!folder) {
        return NextResponse.json(
          { success: false, error: `Folder dengan kode "${rawCode}" tidak ditemukan.` },
          { status: 404 }
        );
      }

      await pool.query(
        `INSERT INTO public.doneline_folder_members (folder_id, user_id)
         VALUES ($1, $2) ON CONFLICT (folder_id, user_id) DO NOTHING`,
        [folder.id, auth.user.id]
      );

      return NextResponse.json({
        success: true,
        message: `Berhasil bergabung ke folder "${folder.nama}"!`,
        folder,
      });
    }

    // Default: create folder
    const nama = String(body.nama || "").trim();
    const deskripsi = String(body.deskripsi || "").trim();
    const warna = String(body.warna || "#2563EB").trim();

    if (!nama) {
      return NextResponse.json(
        { success: false, error: "Nama folder wajib diisi." },
        { status: 400 }
      );
    }

    let kodeJoin = generateDonelineCode();
    for (let i = 0; i < 5; i++) {
      const dup = await pool.query(
        `SELECT 1 FROM public.doneline_folders WHERE UPPER(kode_join) = $1 LIMIT 1`,
        [kodeJoin]
      );
      if (dup.rows.length === 0) break;
      kodeJoin = generateDonelineCode();
    }

    const ins = await pool.query(
      `INSERT INTO public.doneline_folders
         (nama, deskripsi, kode_join, warna, pemilik_id, pemilik_nama, pemilik_peran)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        nama,
        deskripsi,
        kodeJoin,
        warna,
        auth.user.id,
        auth.profil?.nama_lengkap || "Pengguna",
        auth.profil?.peran || "siswa",
      ]
    );
    const created = ins.rows[0];

    await pool.query(
      `INSERT INTO public.doneline_folder_members (folder_id, user_id)
       VALUES ($1, $2) ON CONFLICT (folder_id, user_id) DO NOTHING`,
      [created.id, auth.user.id]
    );

    return NextResponse.json({
      success: true,
      message: `Folder "${nama}" berhasil dibuat (Kode: ${kodeJoin})!`,
      folder: { ...created, file_count: 0, member_count: 1, is_owner: true },
    });
  } catch (err: any) {
    console.error("[DONELINE FOLDERS POST ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal memproses folder Doneline." },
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
    const folderId = searchParams.get("folderId");
    if (!folderId) {
      return NextResponse.json({ success: false, error: "folderId wajib diisi." }, { status: 400 });
    }

    const fRes = await pool.query(`SELECT * FROM public.doneline_folders WHERE id = $1 LIMIT 1`, [
      folderId,
    ]);
    const folder = fRes.rows[0];
    if (!folder) {
      return NextResponse.json({ success: false, error: "Folder tidak ditemukan." }, { status: 404 });
    }

    const isAdmin = ["admin", "admin_sekolah", "superadmin"].includes(
      String(auth.profil?.peran || "").toLowerCase()
    );
    const isOwner = String(folder.pemilik_id) === String(auth.user.id);

    if (isOwner || isAdmin) {
      await pool.query(`DELETE FROM public.doneline_folders WHERE id = $1`, [folderId]);
      return NextResponse.json({ success: true, message: `Folder "${folder.nama}" dihapus.` });
    } else {
      await pool.query(
        `DELETE FROM public.doneline_folder_members WHERE folder_id = $1 AND user_id = $2`,
        [folderId, auth.user.id]
      );
      return NextResponse.json({ success: true, message: `Keluar dari folder "${folder.nama}".` });
    }
  } catch (err: any) {
    console.error("[DONELINE FOLDERS DELETE ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Gagal menghapus folder." },
      { status: 500 }
    );
  }
}
