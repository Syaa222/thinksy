import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const pool = getDbPool();
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ notifications: [] }, { status: 401 });
    }

    let rows: any[] = [];
    try {
      const adminDb = createAdminClient();
      const { data: sbRows, error: sbErr } = await adminDb
        .from("notifikasi")
        .select("id, judul, pesan, tipe, dibaca, dibuat_pada, link_url")
        .eq("user_id", user.id)
        .order("dibuat_pada", { ascending: false })
        .limit(25);
      if (!sbErr && sbRows) {
        rows = sbRows;
      } else {
        throw sbErr || new Error("Fallback to PG");
      }
    } catch {
      try {
        const res = await pool.query(
          `SELECT id, judul, pesan, tipe, dibaca, dibuat_pada, link_url
           FROM notifikasi
           WHERE user_id = $1
           ORDER BY dibuat_pada DESC
           LIMIT 25`,
          [user.id]
        );
        rows = res.rows;
      } catch (dbErr) {
        console.warn("[NOTIFIKASI DB SELECT USER FAILED]", dbErr);
      }
    }

    const formattedNotifs = rows.map((n) => {
      const dt = new Date(n.dibuat_pada);
      const timeStr = dt.toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      });
      return {
        id: String(n.id),
        title: n.judul,
        desc: n.pesan,
        time: `${timeStr} WIB`,
        type: n.tipe || "info",
        dibaca: Boolean(n.dibaca),
        link_url: n.link_url || "/ujian",
      };
    });

    return NextResponse.json({ notifications: formattedNotifs });
  } catch (err: any) {
    console.error("[NOTIFIKASI GET ERROR]", err);
    return NextResponse.json({ notifications: [] });
  }
}

export async function POST(request: Request) {
  return handleUpdateNotification(request);
}

export async function PATCH(request: Request) {
  return handleUpdateNotification(request);
}

async function handleUpdateNotification(request: Request) {
  try {
    const pool = getDbPool();
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { action, id, notifId, judul, pesan, tipe, studentId } = body;
    const targetId = id || notifId;

    // Action: Mark notification(s) as read in Database (scoped strictly to authenticated user)
    if (action === "mark_as_read" || action === "mark_all_read" || targetId) {
      if (targetId) {
        await pool.query(
          "UPDATE notifikasi SET dibaca = true WHERE id = $1 AND user_id = $2",
          [targetId, user.id]
        );
      } else {
        await pool.query(
          "UPDATE notifikasi SET dibaca = true WHERE user_id = $1",
          [user.id]
        );
      }

      return NextResponse.json({
        success: true,
        message: "Notifikasi berhasil ditandai dibaca di database.",
      });
    }

    // Action: Create new notification log
    if (judul && pesan) {
      const recipientId = body.target_user_id || studentId || user?.id;
      if (recipientId) {
        const ins = await pool.query(
          `INSERT INTO notifikasi (user_id, judul, pesan, tipe, dibaca, link_url)
           VALUES ($1, $2, $3, $4, false, $5)
           RETURNING id, user_id, judul, pesan, tipe, dibaca, dibuat_pada, link_url`,
          [recipientId, judul, pesan, tipe || "info", body.link_url || null]
        );

        return NextResponse.json({ success: true, notification: ins.rows[0] });
      }
    }

    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  } catch (err: any) {
    console.error("[NOTIFIKASI UPDATE ERROR]", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

