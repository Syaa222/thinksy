import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import {
  readTeacherAssignmentsMap,
  setTeacherAssignedKelasNames,
} from "@/lib/teacher-kelas";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import { ensureUjianWorkflowSchema } from "@/lib/ujian-workflow-schema";
import {
  parseTingkatFromNamaKelas,
  sortKelasItems,
} from "@/lib/jurusan-kelas-utils";

export const dynamic = "force-dynamic";

function computeTeacherCompleteness(row: any): {
  filled: number;
  total: number;
  percent: number;
  missing: string[];
} {
  const checks: Array<{ label: string; ok: boolean }> = [
    { label: "Nama Lengkap", ok: Boolean(row.nama_lengkap && String(row.nama_lengkap).trim()) },
    { label: "Email", ok: Boolean(row.email && String(row.email).trim()) },
    { label: "NIP / Identitas", ok: Boolean((row.nis && String(row.nis).trim()) || (row.nisn && String(row.nisn).trim())) },
    { label: "No. WA", ok: Boolean(row.no_wa && String(row.no_wa).trim()) },
    { label: "Jenis Kelamin", ok: Boolean(row.jenis_kelamin && String(row.jenis_kelamin).trim()) },
    { label: "TTL", ok: Boolean(row.tempat_lahir && row.tanggal_lahir) },
  ];
  const filled = checks.filter((c) => c.ok).length;
  const total = checks.length;
  const missing = checks.filter((c) => !c.ok).map((c) => c.label);
  return {
    filled,
    total,
    percent: Math.round((filled / total) * 100),
    missing,
  };
}

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await Promise.all([
      ensureJurusanAndKelasSchema(),
      ensureUjianWorkflowSchema(),
    ]);
    const pool = getDbPool();

    const [
      { rows: teachers },
      { rows: kelasRows },
      { rows: mapelRows },
      { rows: jurusanRows },
      { rows: penugasanRows },
    ] = await Promise.all([
      pool.query(
        `SELECT
           p.id,
           p.nama_lengkap,
           u.email,
           p.peran,
           p.nisn,
           p.nis,
           p.no_wa,
           p.jenis_kelamin,
           p.tempat_lahir,
           p.tanggal_lahir,
           p.foto_url,
           p.dibuat_pada,
           s.nama AS sekolah_nama
         FROM public.profil p
         LEFT JOIN auth.users u ON u.id = p.id
         LEFT JOIN public.sekolah s ON s.id = p.sekolah_id
         WHERE p.peran = 'guru'
         ORDER BY p.nama_lengkap ASC`
      ),
      pool.query(
        `SELECT k.id, k.nama_kelas, k.wali_kelas_id, k.tingkat, k.kode_paralel,
                j.kode AS jurusan_kode, j.urutan AS jurusan_urutan,
                w.nama_lengkap AS wali_kelas_nama
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         LEFT JOIN public.profil w ON w.id = k.wali_kelas_id`
      ),
      pool.query(
        `SELECT guru_id, COALESCE(NULLIF(TRIM(nama_tampilan), ''), nama_mapel) AS mapel_label
         FROM public.kelas_aktif_mapel
         WHERE COALESCE(is_active, true) = true AND COALESCE(is_archived, false) = false AND guru_id IS NOT NULL`
      ),
      pool.query(
        `SELECT id, kode, nama_lengkap FROM public.jurusan WHERE aktif = true ORDER BY urutan ASC, kode ASC`
      ),
      pool.query(
        `SELECT gp.id, gp.guru_id, gp.mapel, gp.tingkat, gp.jurusan_id,
                COALESCE(NULLIF(gp.jurusan_kode, ''), j.kode, '') AS jurusan_kode
         FROM public.guru_penugasan_ajar gp
         LEFT JOIN public.jurusan j ON j.id = gp.jurusan_id
         ORDER BY gp.tingkat ASC, gp.mapel ASC`
      ),
    ]);

    const assignmentsMap = readTeacherAssignmentsMap();
    const mapelsByGuru = new Map<string, string[]>();
    mapelRows.forEach((m: any) => {
      const gId = String(m.guru_id);
      const list = mapelsByGuru.get(gId) || [];
      if (m.mapel_label) list.push(String(m.mapel_label));
      mapelsByGuru.set(gId, list);
    });

    const kelasList = sortKelasItems(
      kelasRows.map((k: any) => ({
        id: String(k.id),
        nama_kelas: String(k.nama_kelas),
        tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
        jurusan_kode: k.jurusan_kode ? String(k.jurusan_kode) : "",
        jurusan_urutan: k.jurusan_urutan != null ? Number(k.jurusan_urutan) : 999,
        kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
        wali_kelas_id: k.wali_kelas_id ? String(k.wali_kelas_id) : null,
        wali_kelas_nama: k.wali_kelas_nama ? String(k.wali_kelas_nama) : null,
      }))
    );

    const penugasanByGuru = new Map<
      string,
      Array<{
        id: string;
        mapel: string;
        tingkat: number;
        jurusan_id: string | null;
        jurusan_kode: string;
      }>
    >();
    penugasanRows.forEach((p: any) => {
      const gId = String(p.guru_id);
      const list = penugasanByGuru.get(gId) || [];
      list.push({
        id: String(p.id),
        mapel: String(p.mapel),
        tingkat: Number(p.tingkat || 10),
        jurusan_id: p.jurusan_id ? String(p.jurusan_id) : null,
        jurusan_kode: String(p.jurusan_kode || ""),
      });
      penugasanByGuru.set(gId, list);
    });

    const formattedTeachers = teachers.map((t: any) => {
      const tId = String(t.id);
      const explicit = new Set(
        (assignmentsMap[tId] || []).map((v) => String(v).trim().toLowerCase())
      );

      const waliKelasRows = kelasList.filter((k) => k.wali_kelas_id === tId);
      const waliKelasList = waliKelasRows.map((k) => k.nama_kelas);
      const waliKelasIds = waliKelasRows.map((k) => k.id);

      const assignedKelas = kelasList
        .filter((k) => {
          if (k.wali_kelas_id === tId) return true;
          return explicit.has(k.id.toLowerCase()) || explicit.has(k.nama_kelas.toLowerCase());
        })
        .map((k) => k.nama_kelas);

      const completeness = computeTeacherCompleteness(t);

      return {
        id: tId,
        nama_lengkap: String(t.nama_lengkap || "Guru"),
        email: t.email ? String(t.email) : "",
        nip_nisn: String(t.nis || t.nisn || ""),
        nis: t.nis ? String(t.nis) : "",
        nisn: t.nisn ? String(t.nisn) : "",
        no_wa: t.no_wa ? String(t.no_wa) : "",
        jenis_kelamin: t.jenis_kelamin ? String(t.jenis_kelamin) : "",
        tempat_lahir: t.tempat_lahir ? String(t.tempat_lahir) : "",
        tanggal_lahir: t.tanggal_lahir ? String(t.tanggal_lahir) : "",
        foto_url: t.foto_url ? String(t.foto_url) : null,
        sekolah_nama: t.sekolah_nama ? String(t.sekolah_nama) : "SMK Muhammadiyah 1",
        wali_kelas: waliKelasList,
        wali_kelas_ids: waliKelasIds,
        assigned_kelas: assignedKelas,
        mapel_list: mapelsByGuru.get(tId) || [],
        penugasan_ajar: penugasanByGuru.get(tId) || [],
        completeness,
        dibuat_pada: t.dibuat_pada,
      };
    });

    return NextResponse.json({
      success: true,
      teachers: formattedTeachers,
      availableKelas: kelasList.map((k) => ({
        id: k.id,
        nama_kelas: k.nama_kelas,
        tingkat: k.tingkat,
        jurusan_kode: k.jurusan_kode,
        wali_kelas_id: k.wali_kelas_id,
        wali_kelas_nama: k.wali_kelas_nama,
      })),
      availableJurusan: jurusanRows.map((j: any) => ({
        id: String(j.id),
        kode: String(j.kode),
        nama_lengkap: String(j.nama_lengkap || j.kode),
      })),
    });
  } catch (err: any) {
    console.error("[ADMIN GURU GET ERROR]", err);
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const {
      id,
      nama_lengkap,
      nip_nisn,
      no_wa,
      jenis_kelamin,
      tempat_lahir,
      tanggal_lahir,
      wali_kelas_ids,
      penugasan_ajar,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "ID guru wajib disertakan." }, { status: 400 });
    }
    if (!nama_lengkap || !String(nama_lengkap).trim()) {
      return NextResponse.json({ error: "Nama lengkap guru wajib diisi." }, { status: 400 });
    }

    await Promise.all([
      ensureJurusanAndKelasSchema(),
      ensureUjianWorkflowSchema(),
    ]);
    const pool = getDbPool();
    const { rows } = await pool.query(
      `UPDATE public.profil
       SET
         nama_lengkap = $2,
         nis = $3,
         no_wa = $4,
         jenis_kelamin = $5,
         tempat_lahir = $6,
         tanggal_lahir = $7,
         diperbarui_pada = now()
       WHERE id = $1::uuid AND peran = 'guru'
       RETURNING id, nama_lengkap`,
      [
        id,
        String(nama_lengkap).trim(),
        nip_nisn ? String(nip_nisn).trim() : null,
        no_wa ? String(no_wa).trim() : null,
        jenis_kelamin ? String(jenis_kelamin).trim() : null,
        tempat_lahir ? String(tempat_lahir).trim() : null,
        tanggal_lahir ? String(tanggal_lahir).trim() : null,
      ]
    );

    if (!rows[0]) {
      return NextResponse.json({ error: "Akun guru tidak ditemukan." }, { status: 404 });
    }

    if (Array.isArray(wali_kelas_ids)) {
      const validIds = wali_kelas_ids
        .map((v: unknown) => String(v || "").trim())
        .filter((v: string) => /^[0-9a-f-]{36}$/i.test(v));

      if (validIds.length === 0) {
        await pool.query(
          `UPDATE public.kelas SET wali_kelas_id = NULL WHERE wali_kelas_id = $1::uuid`,
          [id]
        );
      } else {
        await pool.query(
          `UPDATE public.kelas
           SET wali_kelas_id = NULL
           WHERE wali_kelas_id = $1::uuid AND NOT (id = ANY($2::uuid[]))`,
          [id, validIds]
        );
        await pool.query(
          `UPDATE public.kelas
           SET wali_kelas_id = $1::uuid
           WHERE id = ANY($2::uuid[])`,
          [id, validIds]
        );
      }
    }

    if (Array.isArray(penugasan_ajar)) {
      await pool.query(
        `DELETE FROM public.guru_penugasan_ajar WHERE guru_id = $1::uuid`,
        [id]
      );
      for (const item of penugasan_ajar) {
        const mapel = String(item?.mapel || "").trim();
        const tingkat = [10, 11, 12].includes(Number(item?.tingkat))
          ? Number(item.tingkat)
          : 10;
        const jurusanId =
          item?.jurusan_id && /^[0-9a-f-]{36}$/i.test(String(item.jurusan_id))
            ? String(item.jurusan_id)
            : null;
        const jurusanKode = String(item?.jurusan_kode || "").trim().toUpperCase();
        if (!mapel) continue;
        await pool.query(
          `INSERT INTO public.guru_penugasan_ajar (guru_id, mapel, tingkat, jurusan_id, jurusan_kode)
           VALUES ($1::uuid, $2, $3, $4::uuid, $5)`,
          [id, mapel, tingkat, jurusanId, jurusanKode]
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: `Data kelengkapan, wali kelas & penugasan mengajar ${rows[0].nama_lengkap} berhasil diperbarui.`,
    });
  } catch (err: any) {
    console.error("[ADMIN GURU PATCH ERROR]", err);
    return NextResponse.json({ error: err.message || "Gagal memperbarui data guru." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const teacherId = String(body.teacherId || "").trim();
    const kelasNames: string[] = Array.isArray(body.kelasNames)
      ? body.kelasNames.map(String)
      : [];

    if (!teacherId) {
      return NextResponse.json({ error: "teacherId wajib disertakan." }, { status: 400 });
    }

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();
    const { rows } = await pool.query(
      `SELECT id, nama_lengkap FROM public.profil WHERE id = $1::uuid AND peran = 'guru' LIMIT 1`,
      [teacherId]
    );

    if (!rows[0]) {
      return NextResponse.json({ error: "Akun guru tidak ditemukan." }, { status: 404 });
    }

    const updated = setTeacherAssignedKelasNames(teacherId, kelasNames);

    return NextResponse.json({
      success: true,
      teacherId,
      assigned_kelas: updated,
      message: `Kelas pengampuan untuk ${rows[0].nama_lengkap} berhasil diperbarui.`,
    });
  } catch (err: any) {
    console.error("[ADMIN GURU POST ERROR]", err);
    return NextResponse.json({ error: err.message || "Server error" }, { status: 500 });
  }
}
