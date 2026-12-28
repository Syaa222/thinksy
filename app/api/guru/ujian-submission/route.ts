import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDbPool } from "@/lib/db";
import { ensureUjianWorkflowSchema } from "@/lib/ujian-workflow-schema";
import {
  getRollingTokenState,
  parseExamLiveConfig,
} from "@/lib/exam-rolling-token";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUjianWorkflowSchema();
    const pool = getDbPool();

    const { rows: profRows } = await pool.query(
      `SELECT id, nama_lengkap, peran, sekolah_id FROM public.profil WHERE id = $1::uuid LIMIT 1`,
      [user.id]
    );
    const profil = profRows[0];
    if (!profil || (profil.peran !== "guru" && profil.peran !== "admin_sekolah" && profil.peran !== "super_admin")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [
      { rows: explicitAssignRows },
      { rows: jadwalAssignRows },
      { rows: mapelRows },
      { rows: jurusanRows },
      { rows: babRows },
      { rows: submissionRows },
      { rows: proctorRows },
      { rows: kelasRows },
    ] = await Promise.all([
      pool.query(
        `SELECT gp.id, gp.mapel, gp.tingkat, gp.jurusan_id,
                COALESCE(NULLIF(gp.jurusan_kode, ''), j.kode, '') AS jurusan_kode,
                COALESCE(j.nama_lengkap, '') AS jurusan_nama
         FROM public.guru_penugasan_ajar gp
         LEFT JOIN public.jurusan j ON j.id = gp.jurusan_id
         WHERE gp.guru_id = $1::uuid
         ORDER BY gp.tingkat ASC, gp.mapel ASC`,
        [user.id]
      ),
      pool.query(
        `SELECT DISTINCT jk.mata_pelajaran AS mapel, k.tingkat,
                k.jurusan_id, COALESCE(j.kode, '') AS jurusan_kode,
                COALESCE(j.nama_lengkap, '') AS jurusan_nama
         FROM public.jadwal_kelas jk
         JOIN public.kelas k ON k.id = jk.kelas_id
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         WHERE jk.guru_id = $1::uuid AND COALESCE(jk.is_active, true) = true`,
        [user.id]
      ),
      pool.query(
        `SELECT id, nama_mapel, nama_tampilan, deskripsi
         FROM public.kelas_aktif_mapel
         WHERE guru_id = $1::uuid
           AND COALESCE(is_active, true) = true
           AND COALESCE(is_archived, false) = false
         ORDER BY nama_mapel ASC`,
        [user.id]
      ),
      pool.query(
        `SELECT id, kode, nama_lengkap, urutan
         FROM public.jurusan
         WHERE aktif = true
         ORDER BY urutan ASC, kode ASC`
      ),
      pool.query(
        `SELECT id, judul, deskripsi, mapel, kelas
         FROM public.bab
         ORDER BY urutan ASC
         LIMIT 50`
      ),
      pool.query(
        `SELECT ks.*, u.status AS ujian_status, u.token AS ujian_token,
                u.acak_soal AS ujian_acak_soal, u.acak_opsi AS ujian_acak_opsi
         FROM public.kiriman_soal_ujian ks
         LEFT JOIN public.ujian u ON u.id = ks.ujian_id
         WHERE ks.guru_id = $1::uuid
         ORDER BY ks.dibuat_pada DESC`,
        [user.id]
      ),
      pool.query(
        `SELECT pu.id, pu.ujian_id, pu.ruangan_id, pu.ruangan_nama,
                pu.tanggal::text AS tanggal, pu.jam_mulai, pu.jam_selesai,
                pu.catatan,
                COALESCE(pu.tingkat, 10) AS tingkat,
                COALESCE(pu.jurusan_kode, 'SEMUA') AS jurusan_kode,
                COALESCE(pu.siswa_ids, '[]'::jsonb) AS siswa_ids,
                u.judul AS ujian_judul, u.mapel AS ujian_mapel,
                u.deskripsi AS ujian_deskripsi,
                u.status AS ujian_status, u.token AS ujian_token,
                u.durasi_menit AS ujian_durasi_menit,
                u.acak_soal AS ujian_acak_soal, u.acak_opsi AS ujian_acak_opsi,
                r.gedung AS ruangan_gedung, r.kapasitas AS ruangan_kapasitas
         FROM public.pengawas_ujian pu
         JOIN public.ujian u ON u.id = pu.ujian_id
         LEFT JOIN public.ruangan r ON r.id = pu.ruangan_id
         WHERE pu.guru_id = $1::uuid
         ORDER BY pu.tanggal DESC NULLS LAST, pu.jam_mulai ASC`,
        [user.id]
      ),
      pool.query(
        `SELECT id, nama_kelas, tingkat
         FROM public.kelas
         WHERE ($1::uuid IS NULL OR sekolah_id = $1::uuid)
         ORDER BY tingkat ASC, nama_kelas ASC`,
        [profil.sekolah_id || null]
      ),
    ]);

    // Gabungkan penugasan eksplisit dari Admin + penugasan dari Jadwal KBM
    const seenAssign = new Set<string>();
    const assignments: Array<{
      mapel: string;
      tingkat: number;
      jurusan_id: string | null;
      jurusan_kode: string;
      jurusan_nama: string;
      source: "admin" | "jadwal" | "mapel";
    }> = [];

    const pushAssign = (
      a: {
        mapel: string;
        tingkat: number;
        jurusan_id: string | null;
        jurusan_kode: string;
        jurusan_nama: string;
      },
      source: "admin" | "jadwal" | "mapel"
    ) => {
      const m = String(a.mapel || "").trim();
      if (!m) return;
      const key = `${m.toLowerCase()}|${a.tingkat}|${a.jurusan_kode.toLowerCase()}`;
      if (seenAssign.has(key)) return;
      seenAssign.add(key);
      assignments.push({ ...a, mapel: m, source });
    };

    explicitAssignRows.forEach((r: any) =>
      pushAssign(
        {
          mapel: String(r.mapel),
          tingkat: Number(r.tingkat || 10),
          jurusan_id: r.jurusan_id ? String(r.jurusan_id) : null,
          jurusan_kode: String(r.jurusan_kode || ""),
          jurusan_nama: String(r.jurusan_nama || ""),
        },
        "admin"
      )
    );
    jadwalAssignRows.forEach((r: any) =>
      pushAssign(
        {
          mapel: String(r.mapel),
          tingkat: Number(r.tingkat || 10),
          jurusan_id: r.jurusan_id ? String(r.jurusan_id) : null,
          jurusan_kode: String(r.jurusan_kode || ""),
          jurusan_nama: String(r.jurusan_nama || ""),
        },
        "jadwal"
      )
    );

    const teacherMapels = Array.from(
      new Set([
        ...assignments.map((a) => a.mapel),
        ...mapelRows.map((m: any) =>
          String(m.nama_tampilan || m.nama_mapel || "").trim()
        ),
      ].filter(Boolean))
    );

    const materials = [
      ...mapelRows.map((m: any) => ({
        id: `cls-${m.id}`,
        judul: String(m.nama_tampilan || m.nama_mapel),
        mapel: String(m.nama_mapel || m.nama_tampilan || "Umum"),
        deskripsi: String(m.deskripsi || `Materi pembelajaran kelas ${m.nama_tampilan || m.nama_mapel}`),
        source: "kelas_aktif",
      })),
      ...babRows.map((b: any) => ({
        id: `bab-${b.id}`,
        judul: String(b.judul),
        mapel: String(b.mapel || "Matematika"),
        deskripsi: String(b.deskripsi || ""),
        source: "kurikulum",
      })),
    ];

    const assignedTingkats = Array.from(
      new Set(
        assignments
          .map((a) => Number(a.tingkat))
          .filter((t) => [10, 11, 12].includes(t))
      )
    ).sort((a, b) => a - b);

    return NextResponse.json({
      success: true,
      teacherName: String(profil.nama_lengkap || "Guru"),
      assignments,
      assignedTingkats,
      hasExplicitAssignments: assignedTingkats.length > 0,
      teacherMapels,
      jurusanList: jurusanRows.map((j: any) => ({
        id: String(j.id),
        kode: String(j.kode),
        nama_lengkap: String(j.nama_lengkap || j.kode),
      })),
      kelasList: kelasRows.map((k: any) => ({
        id: String(k.id),
        nama_kelas: String(k.nama_kelas || ""),
        tingkat: Number(k.tingkat || 10),
      })),
      materials,
      submissions: submissionRows.map((s: any) => ({
        id: String(s.id),
        judul: String(s.judul),
        deskripsi: String(s.deskripsi || ""),
        mapel: String(s.mapel),
        kategori: String(s.kategori || "PTS"),
        tingkat: Number(s.tingkat || 10),
        jurusan_ids: Array.isArray(s.jurusan_ids) ? s.jurusan_ids : [],
        jurusan_labels: Array.isArray(s.jurusan_labels) ? s.jurusan_labels : [],
        sumber_materi: String(s.sumber_materi || ""),
        soal_json: Array.isArray(s.soal_json) ? s.soal_json : [],
        jumlah_soal: Number(s.jumlah_soal || 0),
        status: String(s.status || "menunggu_admin"),
        catatan_admin: String(s.catatan_admin || ""),
        ujian_id: s.ujian_id ? String(s.ujian_id) : null,
        ujian_status: s.ujian_status ? String(s.ujian_status) : null,
        ujian_token: s.ujian_token ? String(s.ujian_token) : null,
        ujian_acak_soal: Boolean(s.ujian_acak_soal),
        ujian_acak_opsi: Boolean(s.ujian_acak_opsi),
        dibuat_pada: s.dibuat_pada,
      })),
      proctorDuties: await Promise.all(
        proctorRows.map(async (p: any) => {
          const liveCfg = parseExamLiveConfig(p.ujian_deskripsi);
          const isRolling = liveCfg.rolling_token !== false;
          const tokenState = getRollingTokenState(
            String(p.ujian_id),
            liveCfg.token_salt || "v1"
          );
          const sIds: string[] = Array.isArray(p.siswa_ids)
            ? p.siswa_ids.map(String).filter(Boolean)
            : [];

          let pesertaList: Array<{
            id: string;
            nama_lengkap: string;
            nisn: string;
            nama_kelas: string;
            tingkat: number;
            jurusan_kode: string;
            status_ujian: string;
            nilai_akhir: number | null;
          }> = [];

          if (sIds.length > 0) {
            try {
              const { rows: pRows } = await pool.query(
                `SELECT DISTINCT ON (p.id) p.id, p.nama_lengkap, COALESCE(p.nisn, '-') AS nisn,
                        COALESCE(k.nama_kelas, 'X UMUM') AS nama_kelas,
                        COALESCE(k.tingkat, 10) AS tingkat,
                        COALESCE(j.kode, '') AS jurusan_kode,
                        su.status AS status_ujian,
                        su.nilai_akhir
                 FROM public.profil p
                 LEFT JOIN public.anggota_kelas ak ON ak.siswa_id = p.id
                 LEFT JOIN public.kelas k ON k.id = ak.kelas_id
                 LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
                 LEFT JOIN public.sesi_ujian su ON su.siswa_id = p.id AND su.ujian_id = $2::uuid
                 WHERE p.id = ANY($1::uuid[])
                 ORDER BY p.id, k.nama_kelas ASC NULLS LAST`,
                [sIds, p.ujian_id]
              );
              const knownJur = ["TKR", "TSM", "RPL", "DKV", "ANIMASI", "PBS"];
              pesertaList = pRows.map((r: any) => {
                const nk = String(r.nama_kelas || "X UMUM");
                const up = nk.toUpperCase();
                return {
                  id: String(r.id),
                  nama_lengkap: String(r.nama_lengkap || "Siswa"),
                  nisn: String(r.nisn || "-"),
                  nama_kelas: nk,
                  tingkat: [10, 11, 12].includes(Number(r.tingkat)) ? Number(r.tingkat) : 10,
                  jurusan_kode:
                    String(r.jurusan_kode || "").toUpperCase() ||
                    knownJur.find((kj) => up.includes(kj)) ||
                    "UMUM",
                  status_ujian: String(r.status_ujian || "belum_masuk"),
                  nilai_akhir: r.nilai_akhir !== null && r.nilai_akhir !== undefined ? Number(r.nilai_akhir) : null,
                };
              });
            } catch {}
          }

          return {
            id: String(p.id),
            ujian_id: String(p.ujian_id),
            ujian_judul: String(p.ujian_judul),
            ujian_mapel: String(p.ujian_mapel || ""),
            ujian_status: String(p.ujian_status || "dipublikasi"),
            ujian_token: isRolling
              ? tokenState.token
              : String(p.ujian_token || tokenState.token),
            ujian_durasi_menit: Number(p.ujian_durasi_menit || 90),
            ujian_acak_soal: Boolean(p.ujian_acak_soal),
            ujian_acak_opsi: Boolean(p.ujian_acak_opsi),
            ruangan_id: p.ruangan_id ? String(p.ruangan_id) : null,
            ruangan_nama: String(p.ruangan_nama || ""),
            ruangan_gedung: String(p.ruangan_gedung || ""),
            ruangan_kapasitas: Number(p.ruangan_kapasitas || 36),
            tanggal: p.tanggal || null,
            jam_mulai: String(p.jam_mulai || "07:30"),
            jam_selesai: String(p.jam_selesai || "09:00"),
            catatan: String(p.catatan || ""),
            tingkat: Number(p.tingkat || 10),
            jurusan_kode: String(p.jurusan_kode || "SEMUA"),
            siswa_ids: sIds,
            peserta_list: pesertaList,
          };
        })
      ),
    });
  } catch (err: any) {
    console.error("[GURU UJIAN SUBMISSION GET ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memuat data kiriman soal & pengawas." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUjianWorkflowSchema();
    const pool = getDbPool();

    const { rows: profRows } = await pool.query(
      `SELECT id, nama_lengkap, peran, sekolah_id FROM public.profil WHERE id = $1::uuid LIMIT 1`,
      [user.id]
    );
    const profil = profRows[0];
    if (!profil || (profil.peran !== "guru" && profil.peran !== "admin_sekolah" && profil.peran !== "super_admin")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const judul = String(body.judul || "").trim();
    const deskripsi = String(body.deskripsi || "").trim();
    const mapel = String(body.mapel || "").trim();
    const kategori = String(body.kategori || "PTS").trim().toUpperCase();
    const tingkat = [10, 11, 12].includes(Number(body.tingkat))
      ? Number(body.tingkat)
      : 10;
    const jurusanIds = Array.isArray(body.jurusan_ids) ? body.jurusan_ids : [];
    const jurusanLabels = Array.isArray(body.jurusan_labels)
      ? body.jurusan_labels
      : [];
    const sumberMateri = String(body.sumber_materi || "").trim();
    const soalList = Array.isArray(body.soal_json) ? body.soal_json : [];

    if (!judul || !mapel) {
      return NextResponse.json(
        { error: "Judul paket soal dan mata pelajaran wajib diisi." },
        { status: 400 }
      );
    }

    if (soalList.length === 0) {
      return NextResponse.json(
        { error: "Minimal harus ada 1 butir soal sebelum dikirim ke Admin Sekolah." },
        { status: 400 }
      );
    }

    // Validasi server-side: jika Admin sudah menetapkan penugasan tingkat guru,
    // tolak upload ke tingkat yang tidak diampu oleh guru tersebut.
    if (profil.peran === "guru") {
      const [{ rows: expRows }, { rows: jdwRows }] = await Promise.all([
        pool.query(
          `SELECT DISTINCT tingkat FROM public.guru_penugasan_ajar WHERE guru_id = $1::uuid`,
          [user.id]
        ),
        pool.query(
          `SELECT DISTINCT k.tingkat
           FROM public.jadwal_kelas jk
           JOIN public.kelas k ON k.id = jk.kelas_id
           WHERE jk.guru_id = $1::uuid AND COALESCE(jk.is_active, true) = true`,
          [user.id]
        ),
      ]);
      const allowedTingkats = Array.from(
        new Set(
          [...expRows, ...jdwRows]
            .map((r: any) => Number(r.tingkat))
            .filter((t) => [10, 11, 12].includes(t))
        )
      );
      if (allowedTingkats.length > 0 && !allowedTingkats.includes(tingkat)) {
        return NextResponse.json(
          { error: `Anda tidak memiliki penugasan mengajar pada Room Tingkat ${tingkat === 12 ? "XII" : tingkat === 11 ? "XI" : "X"}.` },
          { status: 403 }
        );
      }
    }

    let sekolahId = profil.sekolah_id ? String(profil.sekolah_id) : null;
    if (!sekolahId) {
      const { rows: sRows } = await pool.query(
        `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1`
      );
      sekolahId = sRows[0]?.id ? String(sRows[0].id) : null;
    }

    const { rows: inserted } = await pool.query(
      `INSERT INTO public.kiriman_soal_ujian
         (sekolah_id, guru_id, guru_nama, judul, deskripsi, mapel, kategori, tingkat,
          jurusan_ids, jurusan_labels, sumber_materi, soal_json, jumlah_soal, status)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12::jsonb, $13, 'menunggu_admin')
       RETURNING id`,
      [
        sekolahId,
        user.id,
        String(profil.nama_lengkap || "Guru"),
        judul,
        deskripsi,
        mapel,
        kategori,
        tingkat,
        JSON.stringify(jurusanIds),
        JSON.stringify(jurusanLabels),
        sumberMateri,
        JSON.stringify(soalList),
        soalList.length,
      ]
    );

    return NextResponse.json({
      success: true,
      id: inserted[0]?.id,
      message: `Paket soal "${judul}" (${soalList.length} soal) berhasil dikirim ke Admin Sekolah untuk diacak dan dipublikasi.`,
    });
  } catch (err: any) {
    console.error("[GURU UJIAN SUBMISSION POST ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal mengirim soal ujian ke Admin Sekolah." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUjianWorkflowSchema();
    const pool = getDbPool();
    const body = await req.json();
    const id = String(body.id || "").trim();
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "ID kiriman soal tidak valid." }, { status: 400 });
    }

    const judul = String(body.judul || "").trim();
    const deskripsi = String(body.deskripsi || "").trim();
    const mapel = String(body.mapel || "").trim();
    const kategori = String(body.kategori || "PTS").trim().toUpperCase();
    const tingkat = [10, 11, 12].includes(Number(body.tingkat))
      ? Number(body.tingkat)
      : 10;
    const jurusanIds = Array.isArray(body.jurusan_ids) ? body.jurusan_ids : [];
    const jurusanLabels = Array.isArray(body.jurusan_labels)
      ? body.jurusan_labels
      : [];
    const sumberMateri = String(body.sumber_materi || "").trim();
    const soalList = Array.isArray(body.soal_json) ? body.soal_json : [];

    if (!judul || !mapel || soalList.length === 0) {
      return NextResponse.json(
        { error: "Judul, mata pelajaran, dan minimal 1 butir soal wajib diisi." },
        { status: 400 }
      );
    }

    const { rows: updated } = await pool.query(
      `UPDATE public.kiriman_soal_ujian
       SET judul = $1,
           deskripsi = $2,
           mapel = $3,
           kategori = $4,
           tingkat = $5,
           jurusan_ids = $6::jsonb,
           jurusan_labels = $7::jsonb,
           sumber_materi = $8,
           soal_json = $9::jsonb,
           jumlah_soal = $10,
           status = 'menunggu_admin',
           catatan_admin = '',
           diperbarui_pada = now()
       WHERE id = $11::uuid AND guru_id = $12::uuid AND status <> 'dipublikasi'
       RETURNING id`,
      [
        judul,
        deskripsi,
        mapel,
        kategori,
        tingkat,
        JSON.stringify(jurusanIds),
        JSON.stringify(jurusanLabels),
        sumberMateri,
        JSON.stringify(soalList),
        soalList.length,
        id,
        user.id,
      ]
    );

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "Kiriman soal tidak ditemukan atau sudah dipublikasi Admin." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      id: updated[0].id,
      message: `Revisi paket soal "${judul}" (${soalList.length} soal) berhasil dikirim ulang ke Admin Sekolah.`,
    });
  } catch (err: any) {
    console.error("[GURU UJIAN SUBMISSION PATCH ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memperbarui kiriman soal." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUjianWorkflowSchema();
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
    }

    const pool = getDbPool();
    await pool.query(
      `DELETE FROM public.kiriman_soal_ujian
       WHERE id = $1::uuid AND guru_id = $2::uuid AND status <> 'dipublikasi'`,
      [id, user.id]
    );

    return NextResponse.json({
      success: true,
      message: "Kiriman soal berhasil dibatalkan.",
    });
  } catch (err: any) {
    console.error("[GURU UJIAN SUBMISSION DELETE ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menghapus kiriman soal." },
      { status: 500 }
    );
  }
}
