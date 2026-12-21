import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import {
  ADMIN_ROLES,
  requireApiAuth,
  STAFF_ROLES,
} from "@/lib/auth/server-guard";
import { ensureJadwalAndPresensiSchema } from "@/lib/jadwal-schema";
import { getWIBDateString } from "@/lib/streak";
import { getIndoDayFromIsoDate, normalizeKbmDay } from "@/lib/jadwal-projection";
import { mergeDbAndStoredAgendas } from "@/lib/academic-agendas";

export const dynamic = "force-dynamic";

const READ_ROLES = [...ADMIN_ROLES, ...STAFF_ROLES] as const;

function parseTimeRange(rawJam?: string | null): { start: string; end: string } | null {
  if (!rawJam) return null;
  const matches = String(rawJam).match(/(\d{1,2})[:.](\d{2})/g);
  if (!matches || matches.length === 0) return null;
  const norm = (s: string) => {
    const [h, m] = s.replace(".", ":").split(":").map(Number);
    return `${String(Math.min(23, Math.max(0, h || 0))).padStart(2, "0")}:${String(
      Math.min(59, Math.max(0, m || 0))
    ).padStart(2, "0")}`;
  };
  const start = norm(matches[0]);
  if (matches.length >= 2) {
    return { start, end: norm(matches[1]) };
  }
  const [h, m] = start.split(":").map(Number);
  const endMin = Math.min(23 * 60 + 59, h * 60 + m + 90);
  return {
    start,
    end: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(
      endMin % 60
    ).padStart(2, "0")}`,
  };
}

function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(READ_ROLES);
    if (auth.response) return auth.response;

    await ensureJadwalAndPresensiSchema();

    const url = new URL(req.url);
    const tanggal = url.searchParams.get("tanggal") || getWIBDateString();
    const filterJamMulai = (url.searchParams.get("jamMulai") || "").slice(0, 5);
    const filterJamSelesai = (url.searchParams.get("jamSelesai") || "").slice(0, 5);
    const dayParam = url.searchParams.get("hari");
    const dayName = dayParam ? normalizeKbmDay(dayParam) : normalizeKbmDay(getIndoDayFromIsoDate(tanggal));

    const pool = getDbPool();

    const [{ rows: roomRows }, { rows: kbmRows }, { rows: agendaDbRows }] =
      await Promise.all([
        pool.query(
          `SELECT id, sekolah_id, nama_ruangan, kode_ruangan, gedung, kapasitas, fasilitas, status
           FROM public.ruangan
           ORDER BY status ASC, nama_ruangan ASC`
        ),
        dayName
          ? pool.query(
              `SELECT
                 jk.id,
                 jk.mata_pelajaran,
                 COALESCE(NULLIF(TRIM(p.nama_lengkap), ''), jk.nama_guru) AS nama_guru,
                 k.nama_kelas,
                 jk.hari,
                 to_char(jk.jam_mulai, 'HH24:MI') AS jam_mulai,
                 to_char(jk.jam_selesai, 'HH24:MI') AS jam_selesai,
                 jk.ruangan,
                 jk.tahun_ajaran
               FROM public.jadwal_kelas jk
               LEFT JOIN public.kelas k ON k.id = jk.kelas_id
               LEFT JOIN public.profil p ON p.id = jk.guru_id
               WHERE COALESCE(jk.is_active, true) = true
                 AND LOWER(TRIM(jk.hari)) = LOWER(TRIM($1))
                 AND $2::date BETWEEN COALESCE(jk.periode_mulai, '2000-01-01'::date)
                                  AND COALESCE(jk.periode_selesai, '2099-12-31'::date)
               ORDER BY jk.jam_mulai ASC`,
              [dayName, tanggal]
            )
          : Promise.resolve({ rows: [] as any[] }),
        pool
          .query(
            `SELECT id, judul, deskripsi, kategori, tanggal::text AS tanggal,
                    jam_mulai::text AS jam_mulai, jam_selesai::text AS jam_selesai, lokasi
             FROM public.agenda_akademik
             WHERE tanggal = $1::date`,
            [tanggal]
          )
          .catch(() => ({ rows: [] as any[] })),
      ]);

    const mergedAgendasOnDate = mergeDbAndStoredAgendas(agendaDbRows || []).filter(
      (ag) => String(ag.tanggal || "").slice(0, 10) === tanggal
    );

    const hasTimeFilter = Boolean(
      filterJamMulai &&
        filterJamSelesai &&
        filterJamMulai.length === 5 &&
        filterJamSelesai.length === 5 &&
        filterJamMulai < filterJamSelesai
    );

    const rooms = roomRows.map((r: any) => {
      const roomNameLower = String(r.nama_ruangan || "").trim().toLowerCase();
      const roomCodeLower = String(r.kode_ruangan || "").trim().toLowerCase();

      const matchesRoom = (loc?: string | null) => {
        const clean = String(loc || "").trim().toLowerCase();
        if (!clean) return false;
        return (
          clean === roomNameLower ||
          (roomCodeLower !== "" && clean === roomCodeLower)
        );
      };

      const usages: Array<{
        id: string;
        type: "kbm" | "event";
        judul: string;
        subjudul: string;
        jam_mulai: string;
        jam_selesai: string;
        jam_label: string;
        overlapsFilter: boolean;
      }> = [];

      kbmRows.forEach((k: any) => {
        if (!matchesRoom(k.ruangan)) return;
        const s = String(k.jam_mulai || "07:30").slice(0, 5);
        const e = String(k.jam_selesai || "09:00").slice(0, 5);
        usages.push({
          id: `kbm-${k.id}`,
          type: "kbm",
          judul: `${k.mata_pelajaran} (Kelas ${k.nama_kelas || "-"})`,
          subjudul: `Guru: ${k.nama_guru || "-"}`,
          jam_mulai: s,
          jam_selesai: e,
          jam_label: `${s} - ${e} WIB`,
          overlapsFilter: hasTimeFilter
            ? rangesOverlap(s, e, filterJamMulai, filterJamSelesai)
            : false,
        });
      });

      mergedAgendasOnDate.forEach((ag) => {
        if (!matchesRoom(ag.lokasi)) return;
        const parsed = parseTimeRange(ag.jam || ag.jam_mulai);
        const s = parsed?.start || "08:00";
        const e = parsed?.end || "10:00";
        usages.push({
          id: `ev-${ag.id}`,
          type: "event",
          judul: ag.judul,
          subjudul: `Event (${ag.kategori || "agenda"})`,
          jam_mulai: s,
          jam_selesai: e,
          jam_label: ag.jam || `${s} - ${e} WIB`,
          overlapsFilter: hasTimeFilter
            ? rangesOverlap(s, e, filterJamMulai, filterJamSelesai)
            : false,
        });
      });

      usages.sort((a, b) => a.jam_mulai.localeCompare(b.jam_mulai));

      const isOccupiedAtFilter = hasTimeFilter
        ? usages.some((u) => u.overlapsFilter)
        : usages.length > 0;

      return {
        id: String(r.id),
        nama_ruangan: String(r.nama_ruangan),
        kode_ruangan: r.kode_ruangan ? String(r.kode_ruangan) : "",
        gedung: r.gedung ? String(r.gedung) : "Gedung Utama",
        kapasitas: Number(r.kapasitas || 36),
        fasilitas: r.fasilitas ? String(r.fasilitas) : "",
        status: String(r.status || "aktif"),
        usages,
        isOccupiedAtFilter,
      };
    });

    return NextResponse.json({
      success: true,
      tanggal,
      hari: dayName || getIndoDayFromIsoDate(tanggal),
      rooms,
    });
  } catch (err: any) {
    console.error("[ADMIN RUANGAN GET ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memuat data ruangan." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJadwalAndPresensiSchema();

    const body = await req.json().catch(() => ({}));
    const namaRuangan = String(body.nama_ruangan || "").trim();
    const kodeRuangan = String(body.kode_ruangan || "").trim();
    const gedung = String(body.gedung || "Gedung Utama").trim();
    const kapasitas = Math.max(1, Number(body.kapasitas || 36));
    const fasilitas = String(body.fasilitas || "").trim();
    const status = ["aktif", "perbaikan", "nonaktif"].includes(
      String(body.status || "aktif")
    )
      ? String(body.status || "aktif")
      : "aktif";

    if (!namaRuangan) {
      return NextResponse.json(
        { error: "Nama ruangan wajib diisi." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const { rows: dup } = await pool.query(
      `SELECT id FROM public.ruangan WHERE LOWER(TRIM(nama_ruangan)) = LOWER($1) LIMIT 1`,
      [namaRuangan]
    );
    if (dup[0]) {
      return NextResponse.json(
        { error: `Ruangan "${namaRuangan}" sudah terdaftar.` },
        { status: 409 }
      );
    }

    const { rows: sekRows } = await pool.query(
      `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1`
    );

    const { rows } = await pool.query(
      `INSERT INTO public.ruangan (sekolah_id, nama_ruangan, kode_ruangan, gedung, kapasitas, fasilitas, status)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
       RETURNING id, nama_ruangan, kode_ruangan, gedung, kapasitas, fasilitas, status`,
      [
        auth.profil?.sekolah_id || sekRows[0]?.id || null,
        namaRuangan,
        kodeRuangan || null,
        gedung,
        kapasitas,
        fasilitas,
        status,
      ]
    );

    return NextResponse.json({
      success: true,
      room: { ...rows[0], usages: [], isOccupiedAtFilter: false },
      message: `Ruangan "${namaRuangan}" berhasil ditambahkan.`,
    });
  } catch (err: any) {
    console.error("[ADMIN RUANGAN POST ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menambah ruangan." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJadwalAndPresensiSchema();

    const body = await req.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    const namaRuangan = String(body.nama_ruangan || "").trim();
    const kodeRuangan = String(body.kode_ruangan || "").trim();
    const gedung = String(body.gedung || "Gedung Utama").trim();
    const kapasitas = Math.max(1, Number(body.kapasitas || 36));
    const fasilitas = String(body.fasilitas || "").trim();
    const status = ["aktif", "perbaikan", "nonaktif"].includes(
      String(body.status || "aktif")
    )
      ? String(body.status || "aktif")
      : "aktif";

    if (!id || !namaRuangan) {
      return NextResponse.json(
        { error: "ID dan nama ruangan wajib diisi." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const { rows: dup } = await pool.query(
      `SELECT id FROM public.ruangan WHERE LOWER(TRIM(nama_ruangan)) = LOWER($1) AND id <> $2::uuid LIMIT 1`,
      [namaRuangan, id]
    );
    if (dup[0]) {
      return NextResponse.json(
        { error: `Nama ruangan "${namaRuangan}" sudah digunakan ruangan lain.` },
        { status: 409 }
      );
    }

    const { rows } = await pool.query(
      `UPDATE public.ruangan
       SET nama_ruangan = $2,
           kode_ruangan = $3,
           gedung = $4,
           kapasitas = $5,
           fasilitas = $6,
           status = $7
       WHERE id = $1::uuid
       RETURNING id, nama_ruangan, kode_ruangan, gedung, kapasitas, fasilitas, status`,
      [id, namaRuangan, kodeRuangan || null, gedung, kapasitas, fasilitas, status]
    );

    if (!rows[0]) {
      return NextResponse.json(
        { error: "Ruangan tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      room: rows[0],
      message: `Ruangan "${namaRuangan}" berhasil diperbarui.`,
    });
  } catch (err: any) {
    console.error("[ADMIN RUANGAN PUT ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memperbarui ruangan." },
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
        { error: "ID ruangan wajib disertakan." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    await pool.query(`DELETE FROM public.ruangan WHERE id = $1::uuid`, [id]);

    return NextResponse.json({
      success: true,
      message: "Ruangan berhasil dihapus.",
    });
  } catch (err: any) {
    console.error("[ADMIN RUANGAN DELETE ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menghapus ruangan." },
      { status: 500 }
    );
  }
}
