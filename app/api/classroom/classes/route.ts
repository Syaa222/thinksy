import { NextResponse } from "next/server";
import { isStaffRole, requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";
import {
  archiveSharedClass,
  deleteSharedClassWithMeta,
  findClassRecordInAnyStore,
  getDeletedClassIds,
  getDeletedClassRecords,
  restoreSharedClass,
  saveSharedClass,
} from "@/lib/shared-classes";
import { purgeMapelDataPermanently } from "@/lib/mapel-lifecycle";
import {
  createOrUpdateGuruMapelInDb,
  deleteGuruMapelInDb,
  getAllActiveMapelsFromDb,
  getAllArchivedMapelsFromDb,
  getMapelsByTeacherFromDb,
  setGuruMapelArchivedInDb,
  updateGuruMapelInDb,
} from "@/lib/guru-mapel-db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    const url = new URL(req.url);
    const scope = url.searchParams.get("scope");
    const deletedClassIds = getDeletedClassIds();
    const deletedRecords = getDeletedClassRecords();

    // Bagi guru/staff (default): kembalikan HANYA mapel milik user guru yang login dari database
    if (isStaffRole(auth.profil.peran) && scope !== "all") {
      const { activeClasses, archivedClasses, archivedClassIds } =
        await getMapelsByTeacherFromDb(auth.user.id);

      return NextResponse.json({
        success: true,
        scope: "mine",
        guruId: auth.user.id,
        classes: activeClasses,
        archivedClasses,
        archivedClassIds,
        archivedRecords: archivedClasses,
        deletedClassIds,
        deletedRecords,
      });
    }

    // Bagi siswa / scope=all: kembalikan seluruh mapel aktif di database untuk sinkronisasi metadata & status arsip
    const [activeClasses, archivedClasses] = await Promise.all([
      getAllActiveMapelsFromDb(),
      getAllArchivedMapelsFromDb(),
    ]);
    const archivedClassIds = Array.from(
      new Set(
        archivedClasses.flatMap((a) =>
          [a.id, a.dbId, a.subjectCode, a.kode_kelas]
            .filter(Boolean)
            .map((v) => String(v).toLowerCase().trim())
        )
      )
    );

    return NextResponse.json({
      success: true,
      scope: "all",
      classes: activeClasses,
      archivedClasses,
      archivedClassIds,
      archivedRecords: archivedClasses,
      deletedClassIds,
      deletedRecords,
    });
  } catch (err: any) {
    console.error("[CLASSROOM CLASSES GET ERROR]", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json();
    if (!body || !body.subjectCode) {
      return NextResponse.json({ error: "Data mapel dan token wajib ada." }, { status: 400 });
    }

    const teacherDisplayName =
      auth.profil.nama_lengkap || body.teacherName || body.nama_guru || "Guru Pengampu";

    const savedDb = await createOrUpdateGuruMapelInDb({
      guruId: auth.user.id,
      guruName: teacherDisplayName,
      sekolahId: auth.profil.sekolah_id || null,
      payload: {
        ...body,
        clientKey: body.clientKey || body.id || null,
      },
    });

    // Sinkronkan registry sekunder untuk kompatibilitas modul lifecycle/agenda
    try {
      saveSharedClass(savedDb);
    } catch {}

    return NextResponse.json({ success: true, class: savedDb });
  } catch (err: any) {
    const status = Number(err?.status) || 500;
    return NextResponse.json({ error: err.message || "Gagal menyimpan mapel." }, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { action, classId, updates } = body;

    if (!classId) {
      return NextResponse.json({ error: "classId wajib disertakan." }, { status: 400 });
    }

    const allowAdmin = auth.profil.peran === "admin_sekolah";

    if (action === "update") {
      const updated = await updateGuruMapelInDb({
        guruId: auth.user.id,
        allowAdmin,
        classId,
        patch: updates || body,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "Mapel tidak ditemukan atau bukan milik akun ini." },
          { status: 404 }
        );
      }
      try {
        saveSharedClass(updated);
      } catch {}

      return NextResponse.json({
        success: true,
        action: "update",
        class: updated,
        message: `Data mapel ${updated.name} berhasil diperbarui di database.`,
      });
    }

    if (action === "archive" || action === "unenroll") {
      const updated = await setGuruMapelArchivedInDb({
        guruId: auth.user.id,
        allowAdmin,
        classIdOrCode: classId,
        isArchived: true,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "Mapel tidak ditemukan atau Anda tidak memiliki akses arsip." },
          { status: 404 }
        );
      }
      try {
        archiveSharedClass(updated.id);
      } catch {}

      const { archivedClassIds } = await getMapelsByTeacherFromDb(auth.user.id);
      return NextResponse.json({
        success: true,
        action: "archive",
        classId: updated.id,
        archivedClassIds,
        message: `Mapel ${updated.name} berhasil di-unenroll dan dipindahkan ke arsip. Data kuis, ulangan, ujian, dan agenda terkait mapel ikut disembunyikan (soft delete), kecuali presensi sekolah.`,
      });
    }

    if (action === "restore") {
      const updated = await setGuruMapelArchivedInDb({
        guruId: auth.user.id,
        allowAdmin,
        classIdOrCode: classId,
        isArchived: false,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "Mapel tidak ditemukan di arsip akun ini." },
          { status: 404 }
        );
      }
      try {
        restoreSharedClass(updated.id);
      } catch {}

      const { archivedClassIds } = await getMapelsByTeacherFromDb(auth.user.id);
      return NextResponse.json({
        success: true,
        action: "restore",
        classId: updated.id,
        class: updated,
        archivedClassIds,
        message: `Mapel ${updated.name} berhasil dipulihkan ke daftar pengampuan aktif.`,
      });
    }

    return NextResponse.json(
      { error: "Aksi tidak dikenali (hanya 'update', 'archive', atau 'restore')." },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const url = new URL(req.url);
    let classId = url.searchParams.get("id") || url.searchParams.get("classId");

    if (!classId) {
      try {
        const body = await req.json();
        classId = body?.id || body?.classId;
      } catch {}
    }

    if (!classId) {
      return NextResponse.json(
        { error: "classId atau id wajib disertakan untuk menghapus mapel." },
        { status: 400 }
      );
    }

    const allowAdmin = auth.profil.peran === "admin_sekolah";
    const deletedDb = await deleteGuruMapelInDb({
      guruId: auth.user.id,
      allowAdmin,
      classIdOrCode: classId,
    });

    if (!deletedDb) {
      return NextResponse.json(
        { error: "Mapel tidak ditemukan atau Anda tidak memiliki akses menghapusnya." },
        { status: 404 }
      );
    }

    const existingMeta = findClassRecordInAnyStore(classId);
    const { deletedRecord } = deleteSharedClassWithMeta(deletedDb.id || classId);
    const effectiveMeta = deletedRecord || existingMeta || {
      id: deletedDb.id,
      name: deletedDb.name,
      mapel: deletedDb.mapel,
      subjectCode: deletedDb.subjectCode,
      kode_kelas: deletedDb.kode_kelas,
    };

    const purged = await purgeMapelDataPermanently(deletedDb.id, effectiveMeta);
    const deletedClassIds = getDeletedClassIds();

    return NextResponse.json({
      success: true,
      message: `Mapel ${deletedDb.name} dan seluruh data asesmen terkait berhasil dihapus secara permanen (presensi sekolah tetap terjaga).`,
      deletedId: deletedDb.id,
      deletedClassIds,
      purged,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
