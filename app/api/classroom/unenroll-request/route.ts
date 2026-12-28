import { NextResponse } from "next/server";
import {
  getAllUnenrollRequests,
  createUnenrollRequest,
  updateUnenrollRequestStatus,
  cancelUnenrollRequest,
} from "@/lib/unenroll-requests";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { isStaffRole, requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";
import { removeStudentEnrollment } from "@/lib/student-enrollments";
import { removeStudentEnrollmentByClassDb } from "@/lib/guru-mapel-db";

export async function GET() {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    const list = getAllUnenrollRequests();
    const isStaff = isStaffRole(auth.profil.peran);
    const filteredList = isStaff
      ? list
      : list.filter((r) => r.studentId === auth.user.id);
    return NextResponse.json({ success: true, requests: filteredList });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { studentId, studentName, classId, className, action } = body;

    const effectiveStudentId = auth.user.id || studentId || "student-1";

    // Jika action adalah cancel
    if (action === "cancel") {
      const target = classId || body.requestId;
      if (!target) {
        return NextResponse.json({ error: "classId or requestId required" }, { status: 400 });
      }
      cancelUnenrollRequest(effectiveStudentId, target);
      return NextResponse.json({ success: true, message: "Permintaan keluar kelas dibatalkan." });
    }

    if (!classId || !className) {
      return NextResponse.json({ error: "classId and className are required" }, { status: 400 });
    }

    const created = createUnenrollRequest(
      effectiveStudentId,
      studentName || auth.profil?.nama_lengkap || "Siswa Thinksy",
      classId,
      className
    );

    return NextResponse.json({
      success: true,
      message: "Permintaan keluar mapel berhasil dikirim. Menunggu konfirmasi guru.",
      request: created,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { requestId, action } = body;

    if (!requestId || (action !== "approve" && action !== "reject")) {
      return NextResponse.json(
        { error: "requestId and valid action (approve/reject) are required" },
        { status: 400 }
      );
    }

    const updated = updateUnenrollRequestStatus(
      requestId,
      action === "approve" ? "approved" : "rejected"
    );

    if (!updated) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    // Jika disetujui, BARU cabut keanggotaan siswa dari database (kelas_aktif_mapel_siswa + anggota_kelas)
    if (action === "approve" && updated.studentId && updated.classId) {
      removeStudentEnrollment(updated.studentId, updated.classId);
      try {
        await removeStudentEnrollmentByClassDb(updated.studentId, updated.classId);
      } catch (dbErr) {
        console.warn("[UNENROLL MAPEL DB REMOVE WARNING]", dbErr);
      }
      try {
        const adminDb = createAdminClient();
        await adminDb
          .from("anggota_kelas")
          .delete()
          .eq("siswa_id", updated.studentId)
          .eq("kelas_id", updated.classId);
      } catch (dbErr) {
        console.warn("[UNENROLL DB REMOVE WARNING]", dbErr);
      }
    }

    // Kirim notifikasi ke akun siswa (baik saat disetujui maupun ditolak)
    if (updated.studentId) {
      try {
        const pool = getDbPool();
        const notifJudul =
          action === "approve"
            ? `Keluar Kelas Disetujui: ${updated.className}`
            : `Keluar Kelas Ditolak: ${updated.className}`;
        const notifPesan =
          action === "approve"
            ? `Guru telah menyetujui permintaan Anda untuk keluar dari kelas ${updated.className}.`
            : `Guru menolak permintaan keluar dari kelas ${updated.className}. Anda tetap terdaftar di kelas ini.`;
        await pool.query(
          `INSERT INTO public.notifikasi (user_id, judul, pesan, tipe, dibaca, link_url)
           VALUES ($1, $2, $3, $4, false, '/dashboard')`,
          [
            updated.studentId,
            notifJudul,
            notifPesan,
            action === "approve" ? "info" : "peringatan",
          ]
        );
      } catch (notifErr) {
        console.warn("[UNENROLL STUDENT NOTIF WARNING]", notifErr);
      }
    }

    return NextResponse.json({
      success: true,
      message:
        action === "approve"
          ? "Permintaan keluar mapel telah disetujui."
          : "Permintaan keluar mapel ditolak.",
      request: updated,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
