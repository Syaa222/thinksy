import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import { ensureUjianWorkflowSchema } from "@/lib/ujian-workflow-schema";
import {
  parseTingkatFromNamaKelas,
  sortKelasItems,
} from "@/lib/jurusan-kelas-utils";
import {
  getDefaultAcademicPeriod,
  KBM_DAYS,
  normalizeKbmDay,
} from "@/lib/jadwal-projection";

function normalizeTimeHm(raw?: string | null, fallback = "07:30"): string {
  const clean = String(raw || "").trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function isValidIsoDate(val?: string | null): boolean {
  return Boolean(val && /^\d{4}-\d{2}-\d{2}$/.test(String(val).trim()));
}

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await Promise.all([
      ensureJadwalAndPresensiSchema(),
      ensureJurusanAndKelasSchema(),
      ensureUjianWorkflowSchema(),
    ]);

    const url = new URL(req.url);
    const kelasId = url.searchParams.get("kelasId");
    const guruId = url.searchParams.get("guruId");
    const tahunAjaran = url.searchParams.get("tahunAjaran");
    const pool = getDbPool();

    const [
      { rows: kelasListRows },
      { rows: anggotaCountRows },
      { rows: teachers },
      { rows: mapels },
      { rows: periodRows },
      { rows: roomRows },
      { rows: penugasanMapelRows },
    ] = await Promise.all([
      pool.query(
        `SELECT k.id, k.nama_kelas, k.sekolah_id, k.wali_kelas_id,
                k.jurusan_id, k.tingkat, k.kode_paralel,
                j.kode AS jurusan_kode, j.nama_lengkap AS jurusan_nama, j.urutan AS jurusan_urutan,
                p.nama_lengkap AS wali_kelas_nama
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         LEFT JOIN public.profil p ON p.id = k.wali_kelas_id`
      ),
      pool.query(
        `SELECT ak.kelas_id, COUNT(*)::int AS total_siswa
         FROM public.anggota_kelas ak
         JOIN public.profil p ON p.id = ak.siswa_id AND p.peran = 'siswa'
         GROUP BY ak.kelas_id`
      ),
      pool.query(
        `SELECT p.id, p.nama_lengkap, COALESCE(u.email, '') AS email
         FROM public.profil p
         LEFT JOIN auth.users u ON u.id = p.id
         WHERE p.peran = 'guru'
         ORDER BY p.nama_lengkap ASC`
      ),
      pool.query(
        `SELECT id, nama_mapel, nama_tampilan, guru_id, guru_pengampu
         FROM public.kelas_aktif_mapel
         WHERE COALESCE(is_active, true) = true AND COALESCE(is_archived, false) = false
         ORDER BY nama_mapel ASC`
      ),
      pool.query(
        `SELECT DISTINCT tahun_ajaran,
                MIN(periode_mulai)::text AS periode_mulai,
                MAX(periode_selesai)::text AS periode_selesai
         FROM public.jadwal_kelas
         WHERE tahun_ajaran IS NOT NULL AND TRIM(tahun_ajaran) <> ''
         GROUP BY tahun_ajaran
         ORDER BY tahun_ajaran DESC`
      ),
      pool.query(
        `SELECT id, nama_ruangan, kode_ruangan, gedung, kapasitas, status
         FROM public.ruangan
         WHERE status = 'aktif'
         ORDER BY nama_ruangan ASC`
      ),
      pool.query(
        `SELECT DISTINCT ON (guru_id, LOWER(TRIM(mapel)))
                id, guru_id, TRIM(mapel) AS mapel
         FROM public.guru_penugasan_ajar
         WHERE TRIM(COALESCE(mapel, '')) <> ''
         ORDER BY guru_id, LOWER(TRIM(mapel)), id ASC`
      ),
    ]);

    const studentCountMap = new Map<string, number>();
    anggotaCountRows.forEach((r: any) => {
      if (r.kelas_id) studentCountMap.set(String(r.kelas_id), Number(r.total_siswa || 0));
    });

    const classes = sortKelasItems(
      kelasListRows.map((k: any) => ({
        id: String(k.id),
        nama_kelas: String(k.nama_kelas),
        jurusan_id: k.jurusan_id ? String(k.jurusan_id) : null,
        jurusan_kode: k.jurusan_kode ? String(k.jurusan_kode) : "",
        jurusan_nama: k.jurusan_nama ? String(k.jurusan_nama) : "",
        jurusan_urutan: k.jurusan_urutan != null ? Number(k.jurusan_urutan) : 999,
        tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
        kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
        wali_kelas_id: k.wali_kelas_id ? String(k.wali_kelas_id) : null,
        wali_kelas_nama: k.wali_kelas_nama ? String(k.wali_kelas_nama) : null,
        total_siswa: studentCountMap.get(String(k.id)) || 0,
      }))
    );

    const conditions: string[] = ["COALESCE(jk.is_active, true) = true"];
    const values: any[] = [];

    if (kelasId && kelasId !== "all") {
      values.push(kelasId);
      conditions.push(`jk.kelas_id = $${values.length}::uuid`);
    }
    if (guruId && guruId !== "all") {
      values.push(guruId);
      conditions.push(`jk.guru_id = $${values.length}::uuid`);
    }
    if (tahunAjaran && tahunAjaran !== "all") {
      values.push(tahunAjaran.trim());
      conditions.push(`TRIM(jk.tahun_ajaran) = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const { rows: jadwalRows } = await pool.query(
      `SELECT
         jk.id,
         jk.kelas_id,
         k.nama_kelas,
         jk.guru_id,
         jk.mapel_id,
         jk.mata_pelajaran,
         COALESCE(NULLIF(TRIM(p.nama_lengkap), ''), jk.nama_guru) AS nama_guru,
         jk.hari,
         to_char(jk.jam_mulai, 'HH24:MI') AS jam_mulai,
         to_char(jk.jam_selesai, 'HH24:MI') AS jam_selesai,
         jk.ruangan,
         COALESCE(jk.tahun_ajaran, '2026/2027') AS tahun_ajaran,
         COALESCE(jk.periode_mulai::text, '2026-07-01') AS periode_mulai,
         COALESCE(jk.periode_selesai::text, '2027-06-30') AS periode_selesai,
         COALESCE(jk.is_active, true) AS is_active
       FROM public.jadwal_kelas jk
       LEFT JOIN public.kelas k ON k.id = jk.kelas_id
       LEFT JOIN public.profil p ON p.id = jk.guru_id
       ${whereClause}
       ORDER BY
         array_position(ARRAY['senin','selasa','rabu','kamis','jumat'], LOWER(TRIM(jk.hari))),
         jk.jam_mulai ASC`,
      values
    );

    const schedules = jadwalRows
      .filter((r: any) => Boolean(normalizeKbmDay(r.hari)))
      .map((r: any) => ({
        id: String(r.id),
        kelas_id: String(r.kelas_id),
        nama_kelas: String(r.nama_kelas || "Kelas"),
        guru_id: r.guru_id ? String(r.guru_id) : null,
        mapel_id: r.mapel_id ? String(r.mapel_id) : null,
        mata_pelajaran: String(r.mata_pelajaran),
        nama_guru: String(r.nama_guru || "Guru"),
        hari: normalizeKbmDay(r.hari) || "Senin",
        jam_mulai: String(r.jam_mulai || "07:30"),
        jam_selesai: String(r.jam_selesai || "09:00"),
        ruangan: String(r.ruangan || "Ruang Kelas"),
        tahun_ajaran: String(r.tahun_ajaran || "2026/2027"),
        periode_mulai: String(r.periode_mulai || "2026-07-01").slice(0, 10),
        periode_selesai: String(r.periode_selesai || "2027-06-30").slice(0, 10),
        is_active: Boolean(r.is_active),
      }));

    const selectedClass = kelasId
      ? classes.find((c) => c.id === kelasId)
      : null;

    const defaultPeriod = getDefaultAcademicPeriod();
    const periodMap = new Map<
      string,
      { tahun_ajaran: string; periode_mulai: string; periode_selesai: string }
    >();

    [
      {
        tahun_ajaran: "2025/2026",
        periode_mulai: "2025-07-01",
        periode_selesai: "2026-06-30",
      },
      {
        tahun_ajaran: defaultPeriod.tahunAjaran,
        periode_mulai: defaultPeriod.periodeMulai,
        periode_selesai: defaultPeriod.periodeSelesai,
      },
      {
        tahun_ajaran: "2027/2028",
        periode_mulai: "2027-07-01",
        periode_selesai: "2028-06-30",
      },
    ].forEach((p) => periodMap.set(p.tahun_ajaran, p));

    periodRows.forEach((p: any) => {
      const ta = String(p.tahun_ajaran || "").trim();
      if (ta) {
        periodMap.set(ta, {
          tahun_ajaran: ta,
          periode_mulai: String(p.periode_mulai || defaultPeriod.periodeMulai).slice(0, 10),
          periode_selesai: String(p.periode_selesai || defaultPeriod.periodeSelesai).slice(0, 10),
        });
      }
    });

    return NextResponse.json({
      success: true,
      waliKelasId: selectedClass?.wali_kelas_id || null,
      classes,
      schedules,
      periods: Array.from(periodMap.values()).sort((a, b) =>
        b.tahun_ajaran.localeCompare(a.tahun_ajaran)
      ),
      teachers: teachers.map((t: any) => ({
        id: String(t.id),
        nama_lengkap: String(t.nama_lengkap || "Guru"),
        email: String(t.email || ""),
      })),
      mapels: (() => {
        const merged: Array<{ id: string; nama_mapel: string; guru_id: string | null }> = [];
        const seen = new Set<string>();
        mapels.forEach((m: any) => {
          const nama = String(m.nama_tampilan || m.nama_mapel || "").trim();
          const gid = m.guru_id ? String(m.guru_id) : null;
          if (!nama) return;
          const k = `${gid || ""}|${nama.toLowerCase()}`;
          if (seen.has(k)) return;
          seen.add(k);
          merged.push({ id: String(m.id), nama_mapel: nama, guru_id: gid });
        });
        penugasanMapelRows.forEach((pm: any) => {
          const nama = String(pm.mapel || "").trim();
          const gid = pm.guru_id ? String(pm.guru_id) : null;
          if (!nama) return;
          const k = `${gid || ""}|${nama.toLowerCase()}`;
          if (seen.has(k)) return;
          seen.add(k);
          merged.push({ id: `assign-${pm.id}`, nama_mapel: nama, guru_id: gid });
        });
        return merged.sort((a, b) => a.nama_mapel.localeCompare(b.nama_mapel));
      })(),
      rooms: roomRows.map((r: any) => ({
        id: String(r.id),
        nama_ruangan: String(r.nama_ruangan),
        kode_ruangan: r.kode_ruangan ? String(r.kode_ruangan) : "",
        gedung: r.gedung ? String(r.gedung) : "Gedung Utama",
        kapasitas: Number(r.kapasitas || 36),
        status: String(r.status || "aktif"),
      })),
    });
  } catch (err: any) {
    console.error("[ADMIN JADWAL GET ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Server error" },
      { status: 500 }
    );
  }
}

async function checkScheduleConflict(
  pool: ReturnType<typeof getDbPool>,
  params: {
    excludeId?: string | null;
    kelasId: string;
    guruId: string;
    hari: string;
    jamMulai: string;
    jamSelesai: string;
    ruangan?: string;
    periodeMulai: string;
    periodeSelesai: string;
  }
): Promise<string | null> {
  const values: any[] = [
    params.hari.toLowerCase(),
    `${params.jamMulai}:00`,
    `${params.jamSelesai}:00`,
    params.periodeMulai,
    params.periodeSelesai,
  ];
  let excludeSql = "";
  if (params.excludeId) {
    values.push(params.excludeId);
    excludeSql = `AND jk.id <> $${values.length}::uuid`;
  }

  const { rows: conflicts } = await pool.query(
    `SELECT
       jk.id,
       jk.kelas_id,
       k.nama_kelas,
       jk.guru_id,
       COALESCE(NULLIF(TRIM(p.nama_lengkap), ''), jk.nama_guru) AS nama_guru,
       jk.mata_pelajaran,
       jk.ruangan,
       to_char(jk.jam_mulai, 'HH24:MI') AS jam_mulai,
       to_char(jk.jam_selesai, 'HH24:MI') AS jam_selesai,
       jk.tahun_ajaran
     FROM public.jadwal_kelas jk
     LEFT JOIN public.kelas k ON k.id = jk.kelas_id
     LEFT JOIN public.profil p ON p.id = jk.guru_id
     WHERE COALESCE(jk.is_active, true) = true
       AND LOWER(TRIM(jk.hari)) = $1
       AND jk.jam_mulai < $3::time
       AND jk.jam_selesai > $2::time
       AND COALESCE(jk.periode_mulai, '2000-01-01'::date) <= $5::date
       AND COALESCE(jk.periode_selesai, '2099-12-31'::date) >= $4::date
       ${excludeSql}`,
    values
  );

  const reqRoomNorm = String(params.ruangan || "").trim().toLowerCase();

  for (const row of conflicts) {
    if (String(row.guru_id || "") === params.guruId) {
      return `Bentrok Jadwal Guru: ${row.nama_guru} sudah terjadwal mengajar ${row.mata_pelajaran} di Kelas ${row.nama_kelas || "-"} pada hari ${params.hari} pukul ${row.jam_mulai}–${row.jam_selesai}.`;
    }
    if (String(row.kelas_id || "") === params.kelasId) {
      return `Bentrok Jam Kelas: Kelas ${row.nama_kelas || "-"} sudah memiliki jadwal ${row.mata_pelajaran} (${row.nama_guru}) pada hari ${params.hari} pukul ${row.jam_mulai}–${row.jam_selesai}.`;
    }
    if (
      reqRoomNorm &&
      String(row.ruangan || "").trim().toLowerCase() === reqRoomNorm
    ) {
      return `Bentrok Ruangan: ${row.ruangan} sudah ditempati oleh Kelas ${row.nama_kelas || "-"} (${row.mata_pelajaran} • ${row.nama_guru}) pada hari ${params.hari} pukul ${row.jam_mulai}–${row.jam_selesai}.`;
    }
  }

  return null;
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await Promise.all([
      ensureJadwalAndPresensiSchema(),
      ensureJurusanAndKelasSchema(),
      ensureUjianWorkflowSchema(),
    ]);

    const body = await req.json().catch(() => ({}));
    const defaultPeriod = getDefaultAcademicPeriod();

    const kelasId = String(body.kelasId || "").trim();
    const validHari = normalizeKbmDay(body.hari);
    const tahunAjaran = String(
      body.tahunAjaran || defaultPeriod.tahunAjaran
    ).trim();
    const periodeMulai = isValidIsoDate(body.periodeMulai)
      ? String(body.periodeMulai).trim()
      : defaultPeriod.periodeMulai;
    const periodeSelesai = isValidIsoDate(body.periodeSelesai)
      ? String(body.periodeSelesai).trim()
      : defaultPeriod.periodeSelesai;

    if (!kelasId) {
      return NextResponse.json(
        { error: "Kelas / Jurusan wajib dipilih." },
        { status: 400 }
      );
    }

    if (!validHari) {
      return NextResponse.json(
        {
          error: `Jadwal mapel (Tatap Muka / KBM) hanya dapat diisi pada hari ${KBM_DAYS.join(
            ", "
          )}. Untuk hari Sabtu/Minggu gunakan menu Event di Luar Mapel.`,
        },
        { status: 400 }
      );
    }

    if (periodeMulai > periodeSelesai) {
      return NextResponse.json(
        {
          error:
            "Tanggal mulai periode tahun ajaran tidak boleh melebihi tanggal selesai.",
        },
        { status: 400 }
      );
    }

    const rawEntries: Array<{
      guruId: string;
      mapelId?: string | null;
      mataPelajaran: string;
      jamMulai?: string;
      jamSelesai?: string;
      ruangan?: string;
    }> =
      Array.isArray(body.entries) && body.entries.length > 0
        ? body.entries
        : [
            {
              guruId: body.guruId,
              mapelId: body.mapelId,
              mataPelajaran: body.mataPelajaran,
              jamMulai: body.jamMulai,
              jamSelesai: body.jamSelesai,
              ruangan: body.ruangan,
            },
          ];

    const pool = getDbPool();
    const { rows: kelasRows } = await pool.query(
      `SELECT id, sekolah_id, nama_kelas FROM public.kelas WHERE id = $1::uuid LIMIT 1`,
      [kelasId]
    );
    if (!kelasRows[0]) {
      return NextResponse.json(
        { error: "Kelas tidak ditemukan." },
        { status: 404 }
      );
    }
    const kelasObj = kelasRows[0];

    const preparedEntries: Array<{
      guruId: string;
      namaGuru: string;
      mapelId: string | null;
      mataPelajaran: string;
      jamMulai: string;
      jamSelesai: string;
      ruangan: string;
    }> = [];

    for (let i = 0; i < rawEntries.length; i++) {
      const entry = rawEntries[i];
      const gId = String(entry?.guruId || "").trim();
      const mapelText = String(entry?.mataPelajaran || "").trim();
      const jMulai = normalizeTimeHm(entry?.jamMulai, "07:30");
      const jSelesai = normalizeTimeHm(entry?.jamSelesai, "09:00");
      const ruangText = String(
        entry?.ruangan || `Ruang ${kelasObj.nama_kelas}`
      ).trim();

      if (!gId || !mapelText) {
        return NextResponse.json(
          {
            error: `Baris jadwal ke-${i + 1}: Guru Pengajar dan Mata Pelajaran wajib diisi.`,
          },
          { status: 400 }
        );
      }

      if (jMulai >= jSelesai) {
        return NextResponse.json(
          {
            error: `Baris jadwal ke-${i + 1} (${mapelText}): Jam selesai (${jSelesai}) harus lebih besar dari jam mulai (${jMulai}).`,
          },
          { status: 400 }
        );
      }

      const { rows: guruRows } = await pool.query(
        `SELECT id, nama_lengkap FROM public.profil WHERE id = $1::uuid AND peran = 'guru' LIMIT 1`,
        [gId]
      );
      if (!guruRows[0]) {
        return NextResponse.json(
          { error: `Baris jadwal ke-${i + 1}: Akun guru tidak ditemukan.` },
          { status: 404 }
        );
      }

      // Cek bentrok antar-baris dalam batch yang sama
      for (const prev of preparedEntries) {
        const overlaps = jMulai < prev.jamSelesai && jSelesai > prev.jamMulai;
        if (overlaps) {
          return NextResponse.json(
            {
              error: `Bentrok di input baris ke-${i + 1}: Jam ${jMulai}–${jSelesai} (${mapelText}) bertumpuk dengan ${prev.mataPelajaran} (${prev.jamMulai}–${prev.jamSelesai}).`,
            },
            { status: 409 }
          );
        }
      }

      // Cek bentrok terhadap database (guru, kelas, dan ruangan)
      const conflictMsg = await checkScheduleConflict(pool, {
        kelasId,
        guruId: gId,
        hari: validHari,
        jamMulai: jMulai,
        jamSelesai: jSelesai,
        ruangan: ruangText,
        periodeMulai,
        periodeSelesai,
      });
      if (conflictMsg) {
        return NextResponse.json({ error: conflictMsg }, { status: 409 });
      }

      preparedEntries.push({
        guruId: gId,
        namaGuru: String(guruRows[0].nama_lengkap || "Guru"),
        mapelId: entry?.mapelId ? String(entry.mapelId) : null,
        mataPelajaran: mapelText,
        jamMulai: jMulai,
        jamSelesai: jSelesai,
        ruangan: ruangText,
      });
    }

    const insertedSchedules: any[] = [];
    for (const item of preparedEntries) {
      const { rows: inserted } = await pool.query(
        `INSERT INTO public.jadwal_kelas (
           sekolah_id, kelas_id, guru_id, mapel_id, mata_pelajaran, nama_guru,
           hari, jam_mulai, jam_selesai, ruangan,
           tahun_ajaran, periode_mulai, periode_selesai, is_active
         ) VALUES (
           $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6,
           $7, $8::time, $9::time, $10,
           $11, $12::date, $13::date, true
         )
         RETURNING
           id, kelas_id, guru_id, mapel_id, mata_pelajaran, nama_guru, hari,
           to_char(jam_mulai, 'HH24:MI') AS jam_mulai,
           to_char(jam_selesai, 'HH24:MI') AS jam_selesai,
           ruangan, tahun_ajaran,
           periode_mulai::text AS periode_mulai,
           periode_selesai::text AS periode_selesai,
           is_active`,
        [
          kelasObj.sekolah_id || null,
          kelasId,
          item.guruId,
          item.mapelId,
          item.mataPelajaran,
          item.namaGuru,
          validHari,
          `${item.jamMulai}:00`,
          `${item.jamSelesai}:00`,
          item.ruangan,
          tahunAjaran,
          periodeMulai,
          periodeSelesai,
        ]
      );
      if (inserted[0]) {
        insertedSchedules.push({
          ...inserted[0],
          nama_kelas: String(kelasObj.nama_kelas),
        });
      }
    }

    return NextResponse.json({
      success: true,
      schedule: insertedSchedules[0] || null,
      schedules: insertedSchedules,
      message:
        insertedSchedules.length > 1
          ? `${insertedSchedules.length} jadwal mapel hari ${validHari} berhasil disimpan untuk Kelas ${kelasObj.nama_kelas} (T.A. ${tahunAjaran}).`
          : `Jadwal ${preparedEntries[0].mataPelajaran} (${validHari}) berhasil ditambahkan ke Kelas ${kelasObj.nama_kelas} (T.A. ${tahunAjaran}).`,
    });
  } catch (err: any) {
    console.error("[ADMIN JADWAL POST ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menambah jadwal." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await Promise.all([
      ensureJadwalAndPresensiSchema(),
      ensureJurusanAndKelasSchema(),
      ensureUjianWorkflowSchema(),
    ]);

    const body = await req.json().catch(() => ({}));
    const defaultPeriod = getDefaultAcademicPeriod();

    // Mode update massal periode tahun ajaran
    if (body.action === "update_period_dates") {
      const targetTa = String(body.tahunAjaran || "").trim();
      const pMulai = String(body.periodeMulai || "").trim();
      const pSelesai = String(body.periodeSelesai || "").trim();
      if (!targetTa || !isValidIsoDate(pMulai) || !isValidIsoDate(pSelesai)) {
        return NextResponse.json(
          { error: "Tahun ajaran dan tanggal periode wajib valid." },
          { status: 400 }
        );
      }
      if (pMulai > pSelesai) {
        return NextResponse.json(
          { error: "Tanggal mulai periode tidak boleh melebihi tanggal selesai." },
          { status: 400 }
        );
      }
      const pool = getDbPool();
      const { rowCount } = await pool.query(
        `UPDATE public.jadwal_kelas
         SET periode_mulai = $2::date, periode_selesai = $3::date
         WHERE TRIM(tahun_ajaran) = $1`,
        [targetTa, pMulai, pSelesai]
      );
      return NextResponse.json({
        success: true,
        updatedCount: rowCount || 0,
        message: `Periode Tahun Ajaran ${targetTa} diperbarui (${pMulai} s/d ${pSelesai}).`,
      });
    }

    const id = String(body.id || "").trim();
    const kelasId = String(body.kelasId || "").trim();
    const guruId = String(body.guruId || "").trim();
    const mapelId = body.mapelId ? String(body.mapelId).trim() : null;
    const mataPelajaran = String(body.mataPelajaran || "").trim();
    const validHari = normalizeKbmDay(body.hari);
    const jamMulai = normalizeTimeHm(body.jamMulai, "07:30");
    const jamSelesai = normalizeTimeHm(body.jamSelesai, "09:00");
    const ruangan = String(body.ruangan || "Ruang Kelas").trim();
    const tahunAjaran = String(
      body.tahunAjaran || defaultPeriod.tahunAjaran
    ).trim();
    const periodeMulai = isValidIsoDate(body.periodeMulai)
      ? String(body.periodeMulai).trim()
      : defaultPeriod.periodeMulai;
    const periodeSelesai = isValidIsoDate(body.periodeSelesai)
      ? String(body.periodeSelesai).trim()
      : defaultPeriod.periodeSelesai;

    if (!id || !kelasId || !guruId || !mataPelajaran) {
      return NextResponse.json(
        { error: "ID jadwal, Kelas, Guru Pengajar, dan Mata Pelajaran wajib diisi." },
        { status: 400 }
      );
    }
    if (!validHari) {
      return NextResponse.json(
        {
          error: `Jadwal mapel (Tatap Muka / KBM) hanya dapat diisi pada hari ${KBM_DAYS.join(
            ", "
          )}.`,
        },
        { status: 400 }
      );
    }
    if (jamMulai >= jamSelesai) {
      return NextResponse.json(
        { error: "Jam selesai harus lebih besar dari jam mulai." },
        { status: 400 }
      );
    }
    if (periodeMulai > periodeSelesai) {
      return NextResponse.json(
        { error: "Tanggal mulai periode tidak boleh melebihi tanggal selesai." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const [{ rows: kelasRows }, { rows: guruRows }] = await Promise.all([
      pool.query(
        `SELECT id, nama_kelas FROM public.kelas WHERE id = $1::uuid LIMIT 1`,
        [kelasId]
      ),
      pool.query(
        `SELECT id, nama_lengkap FROM public.profil WHERE id = $1::uuid AND peran = 'guru' LIMIT 1`,
        [guruId]
      ),
    ]);

    if (!kelasRows[0]) {
      return NextResponse.json({ error: "Kelas tidak ditemukan." }, { status: 404 });
    }
    if (!guruRows[0]) {
      return NextResponse.json({ error: "Akun guru tidak ditemukan." }, { status: 404 });
    }

    const conflictMsg = await checkScheduleConflict(pool, {
      excludeId: id,
      kelasId,
      guruId,
      hari: validHari,
      jamMulai,
      jamSelesai,
      ruangan,
      periodeMulai,
      periodeSelesai,
    });
    if (conflictMsg) {
      return NextResponse.json({ error: conflictMsg }, { status: 409 });
    }

    const { rows: updated } = await pool.query(
      `UPDATE public.jadwal_kelas
       SET kelas_id = $2::uuid,
           guru_id = $3::uuid,
           mapel_id = $4::uuid,
           mata_pelajaran = $5,
           nama_guru = $6,
           hari = $7,
           jam_mulai = $8::time,
           jam_selesai = $9::time,
           ruangan = $10,
           tahun_ajaran = $11,
           periode_mulai = $12::date,
           periode_selesai = $13::date
       WHERE id = $1::uuid
       RETURNING
         id, kelas_id, guru_id, mapel_id, mata_pelajaran, nama_guru, hari,
         to_char(jam_mulai, 'HH24:MI') AS jam_mulai,
         to_char(jam_selesai, 'HH24:MI') AS jam_selesai,
         ruangan, tahun_ajaran,
         periode_mulai::text AS periode_mulai,
         periode_selesai::text AS periode_selesai,
         is_active`,
      [
        id,
        kelasId,
        guruId,
        mapelId,
        mataPelajaran,
        String(guruRows[0].nama_lengkap || "Guru"),
        validHari,
        `${jamMulai}:00`,
        `${jamSelesai}:00`,
        ruangan,
        tahunAjaran,
        periodeMulai,
        periodeSelesai,
      ]
    );

    if (!updated[0]) {
      return NextResponse.json({ error: "Jadwal tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      schedule: {
        ...updated[0],
        nama_kelas: String(kelasRows[0].nama_kelas),
      },
      message: `Jadwal ${mataPelajaran} (${validHari}) berhasil diperbarui.`,
    });
  } catch (err: any) {
    console.error("[ADMIN JADWAL PUT ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memperbarui jadwal." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json().catch(() => ({}));
    const { kelasId, waliKelasId } = body;

    if (!kelasId) {
      return NextResponse.json(
        { error: "kelasId wajib disertakan." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const { rows } = await pool.query(
      `UPDATE public.kelas
       SET wali_kelas_id = $2::uuid
       WHERE id = $1::uuid
       RETURNING id, nama_kelas, wali_kelas_id`,
      [kelasId, waliKelasId || null]
    );

    if (!rows[0]) {
      return NextResponse.json(
        { error: "Kelas tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      kelas: rows[0],
      message: `Wali Kelas untuk Kelas ${rows[0].nama_kelas} berhasil diperbarui.`,
    });
  } catch (err: any) {
    console.error("[ADMIN WALI KELAS PATCH ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memperbarui Wali Kelas." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "ID jadwal wajib disertakan." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    await pool.query(`DELETE FROM public.jadwal_kelas WHERE id = $1::uuid`, [
      id,
    ]);

    return NextResponse.json({
      success: true,
      message: "Jadwal mapel berhasil dihapus.",
    });
  } catch (err: any) {
    console.error("[ADMIN JADWAL DELETE ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menghapus jadwal." },
      { status: 500 }
    );
  }
}
