import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import { ensureUjianWorkflowSchema } from "@/lib/ujian-workflow-schema";
import {
  ensureExamCardSchema,
  isExamCardEligible,
  normalizePaymentStatus,
} from "@/lib/exam-card-password";
import { getExamPackage, saveExamPackage, ExamQuestion } from "@/lib/exam-questions-store";
import {
  parseTingkatFromNamaKelas,
  sortKelasItems,
  tingkatToRoman,
} from "@/lib/jurusan-kelas-utils";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateRandomToken(prefix = "UJN"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${code}`;
}

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureUjianWorkflowSchema();
    const pool = getDbPool();
    await ensureExamCardSchema(pool);

    await pool.query(`
      ALTER TABLE public.ruangan
        ADD COLUMN IF NOT EXISTS siswa_ids JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS tingkat_ujian INT DEFAULT 10,
        ADD COLUMN IF NOT EXISTS jurusan_ujian TEXT DEFAULT 'SEMUA';
    `);

    const [
      { rows: submissionRows },
      { rows: ujianRows },
      { rows: sesiRows },
      { rows: proctorRows },
      { rows: roomRows },
      { rows: teacherRows },
      { rows: jurusanRows },
      { rows: kelasRows },
      { rows: studentRows },
    ] = await Promise.all([
      pool.query(
        `SELECT ks.*, u.status AS ujian_status, u.token AS ujian_token,
                u.acak_soal AS ujian_acak_soal, u.acak_opsi AS ujian_acak_opsi,
                u.durasi_menit AS ujian_durasi_menit
         FROM public.kiriman_soal_ujian ks
         LEFT JOIN public.ujian u ON u.id = ks.ujian_id
         ORDER BY
           CASE ks.status
             WHEN 'menunggu_admin' THEN 1
             WHEN 'revisi' THEN 2
             ELSE 3
           END,
           ks.dibuat_pada DESC`
      ),
      pool.query(
        `SELECT u.id, u.judul, u.deskripsi, u.mapel, u.tipe, u.durasi_menit,
                u.passing_grade, u.waktu_mulai, u.waktu_berakhir, u.status,
                u.token, u.acak_soal, u.acak_opsi, u.dibuat_pada, u.guru_id,
                u.kelas_id, k.nama_kelas, p.nama_lengkap AS guru_nama
         FROM public.ujian u
         LEFT JOIN public.kelas k ON k.id = u.kelas_id
         LEFT JOIN public.profil p ON p.id = u.guru_id
         ORDER BY u.dibuat_pada DESC`
      ),
      pool.query(
        `SELECT ujian_id, status, nilai_akhir FROM public.sesi_ujian`
      ),
      pool.query(
        `SELECT pu.id, pu.ujian_id, pu.ruangan_id, pu.ruangan_nama,
                pu.guru_id, pu.guru_nama, pu.tanggal::text AS tanggal,
                pu.jam_mulai, pu.jam_selesai, pu.catatan, pu.dibuat_pada,
                COALESCE(pu.tingkat, 10) AS tingkat,
                COALESCE(pu.jurusan_kode, 'SEMUA') AS jurusan_kode,
                COALESCE(pu.siswa_ids, '[]'::jsonb) AS siswa_ids,
                u.judul AS ujian_judul, u.mapel AS ujian_mapel,
                u.status AS ujian_status, u.token AS ujian_token,
                r.gedung AS ruangan_gedung, r.kapasitas AS ruangan_kapasitas
         FROM public.pengawas_ujian pu
         LEFT JOIN public.ujian u ON u.id = pu.ujian_id
         LEFT JOIN public.ruangan r ON r.id = pu.ruangan_id
         ORDER BY pu.tanggal DESC NULLS LAST, pu.jam_mulai ASC, pu.dibuat_pada DESC`
      ),
      pool.query(
        `SELECT id, nama_ruangan, kode_ruangan, gedung, kapasitas, status,
                COALESCE(siswa_ids, '[]'::jsonb) AS siswa_ids,
                COALESCE(tingkat_ujian, 10) AS tingkat_ujian,
                COALESCE(jurusan_ujian, 'SEMUA') AS jurusan_ujian
         FROM public.ruangan
         WHERE status = 'aktif'
         ORDER BY nama_ruangan ASC`
      ),
      pool.query(
        `SELECT p.id, p.nama_lengkap, COALESCE(u.email, '') AS email
         FROM public.profil p
         LEFT JOIN auth.users u ON u.id = p.id
         WHERE p.peran = 'guru'
         ORDER BY p.nama_lengkap ASC`
      ),
      pool.query(
        `SELECT id, kode, nama_lengkap, urutan
         FROM public.jurusan
         WHERE aktif = true
         ORDER BY urutan ASC, kode ASC`
      ),
      pool.query(
        `SELECT k.id, k.nama_kelas, k.tingkat, k.kode_paralel,
                j.kode AS jurusan_kode, j.urutan AS jurusan_urutan
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id`
      ),
      pool.query(
        `SELECT DISTINCT ON (p.id) p.id, p.nama_lengkap, COALESCE(p.nisn, '-') AS nisn,
                p.foto_url,
                COALESCE(p.status_pembayaran_ujian, 'belum_lunas') AS status_pembayaran_ujian,
                COALESCE(k.nama_kelas, 'X UMUM') AS nama_kelas,
                COALESCE(k.tingkat, 10) AS tingkat,
                COALESCE(j.kode, '') AS jurusan_kode
         FROM public.profil p
         LEFT JOIN public.anggota_kelas ak ON ak.siswa_id = p.id
         LEFT JOIN public.kelas k ON k.id = ak.kelas_id
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         WHERE p.peran = 'siswa'
         ORDER BY p.id, k.tingkat ASC NULLS LAST, k.nama_kelas ASC NULLS LAST`
      ),
    ]);

    const normalizedStudents = (studentRows || []).map((st: any) => {
      const namaKelas = String(st.nama_kelas || "X UMUM");
      const up = namaKelas.toUpperCase();
      const derivedTingkat = [10, 11, 12].includes(Number(st.tingkat))
        ? Number(st.tingkat)
        : /^XII\b|\b12\b/.test(up)
        ? 12
        : /^XI\b|\b11\b/.test(up)
        ? 11
        : 10;
      const knownJur = ["TKR", "TSM", "RPL", "DKV", "ANIMASI", "PBS"];
      const derivedJur =
        String(st.jurusan_kode || "").trim().toUpperCase() ||
        knownJur.find((k) => up.includes(k)) ||
        "UMUM";
      const payStatus = normalizePaymentStatus(st.status_pembayaran_ujian);
      return {
        id: String(st.id),
        nama_lengkap: String(st.nama_lengkap || "Siswa"),
        nisn: String(st.nisn || "-"),
        foto_url: st.foto_url ? String(st.foto_url) : null,
        nama_kelas: namaKelas,
        tingkat: derivedTingkat as 10 | 11 | 12,
        jurusan_kode: derivedJur,
        status_pembayaran_ujian: payStatus,
        kartu_ujian_aktif: isExamCardEligible(payStatus),
      };
    });
    const studentById = new Map(normalizedStudents.map((s) => [s.id, s]));

    const statsMap = new Map<
      string,
      { total: number; sedang: number; selesai: number; terkunci: number; sumScore: number }
    >();
    sesiRows.forEach((s: any) => {
      const uId = String(s.ujian_id);
      const cur = statsMap.get(uId) || {
        total: 0,
        sedang: 0,
        selesai: 0,
        terkunci: 0,
        sumScore: 0,
      };
      cur.total++;
      if (s.status === "selesai") {
        cur.selesai++;
        cur.sumScore += Number(s.nilai_akhir || 0);
      } else if (s.status === "sedang_mengerjakan") {
        cur.sedang++;
      } else if (s.status === "terkunci") {
        cur.terkunci++;
      }
      statsMap.set(uId, cur);
    });

    const proctorsByUjian = new Map<string, number>();
    proctorRows.forEach((p: any) => {
      const uId = String(p.ujian_id);
      proctorsByUjian.set(uId, (proctorsByUjian.get(uId) || 0) + 1);
    });

    const mapExamRow = (u: any) => {
      const uId = String(u.id);
      const st = statsMap.get(uId) || {
        total: 0,
        sedang: 0,
        selesai: 0,
        terkunci: 0,
        sumScore: 0,
      };
      let derivedTingkat = parseTingkatFromNamaKelas(
        u.nama_kelas || u.judul || ""
      );
      if (u.deskripsi) {
        const tm = String(u.deskripsi).match(/<!-- EXAM_TARGET:(.*?) -->/);
        if (tm) {
          try {
            const parsed = JSON.parse(tm[1]);
            if ([10, 11, 12].includes(Number(parsed.tingkat))) {
              derivedTingkat = Number(parsed.tingkat);
            }
          } catch {}
        }
      }
      return {
        id: uId,
        judul: String(u.judul || "Ujian"),
        deskripsi: String(u.deskripsi || ""),
        mapel: String(u.mapel || "Umum"),
        tipe: String(u.tipe || "ulangan"),
        tingkat: derivedTingkat,
        durasi_menit: Number(u.durasi_menit || 60),
        passing_grade: Number(u.passing_grade || 75),
        waktu_mulai: u.waktu_mulai ? String(u.waktu_mulai) : null,
        waktu_berakhir: u.waktu_berakhir ? String(u.waktu_berakhir) : null,
        status: String(u.status || "dipublikasi"),
        token: u.token ? String(u.token) : "",
        acak_soal: Boolean(u.acak_soal),
        acak_opsi: Boolean(u.acak_opsi),
        kelas_id: u.kelas_id ? String(u.kelas_id) : null,
        nama_kelas: u.nama_kelas ? String(u.nama_kelas) : "Semua Kelas",
        guru_id: u.guru_id ? String(u.guru_id) : null,
        guru_nama: u.guru_nama ? String(u.guru_nama) : "Guru Pengampu",
        peserta_total: st.total,
        peserta_sedang: st.sedang,
        peserta_selesai: st.selesai,
        peserta_terkunci: st.terkunci,
        rata_rata_nilai: st.selesai > 0 ? Math.round(st.sumScore / st.selesai) : 0,
        jumlah_pengawas: proctorsByUjian.get(uId) || 0,
        dibuat_pada: u.dibuat_pada,
      };
    };

    const allExams = ujianRows.map(mapExamRow);
    const publishedExams = allExams.filter((e) => e.tipe === "ujian");
    const teacherUlangan = allExams.filter((e) => e.tipe !== "ujian");

    const submissions = submissionRows.map((s: any) => ({
      id: String(s.id),
      guru_id: String(s.guru_id),
      guru_nama: String(s.guru_nama || "Guru"),
      judul: String(s.judul),
      deskripsi: String(s.deskripsi || ""),
      mapel: String(s.mapel),
      kategori: String(s.kategori || "PTS"),
      tingkat: Number(s.tingkat || 10),
      jurusan_ids: Array.isArray(s.jurusan_ids) ? s.jurusan_ids : [],
      jurusan_labels: Array.isArray(s.jurusan_labels) ? s.jurusan_labels : [],
      sumber_materi: String(s.sumber_materi || ""),
      soal_json: Array.isArray(s.soal_json) ? s.soal_json : [],
      jumlah_soal: Number(s.jumlah_soal || (Array.isArray(s.soal_json) ? s.soal_json.length : 0)),
      status: String(s.status || "menunggu_admin"),
      catatan_admin: String(s.catatan_admin || ""),
      ujian_id: s.ujian_id ? String(s.ujian_id) : null,
      ujian_status: s.ujian_status ? String(s.ujian_status) : null,
      ujian_token: s.ujian_token ? String(s.ujian_token) : null,
      ujian_acak_soal: Boolean(s.ujian_acak_soal),
      ujian_acak_opsi: Boolean(s.ujian_acak_opsi),
      dibuat_pada: s.dibuat_pada,
    }));

    const classes = sortKelasItems(
      kelasRows.map((k: any) => ({
        id: String(k.id),
        nama_kelas: String(k.nama_kelas),
        tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
        jurusan_kode: k.jurusan_kode ? String(k.jurusan_kode) : "",
        jurusan_urutan: k.jurusan_urutan != null ? Number(k.jurusan_urutan) : 999,
        kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
      }))
    );

    return NextResponse.json({
      success: true,
      submissions,
      publishedExams,
      teacherUlangan,
      proctors: proctorRows.map((p: any) => {
        const sIds: string[] = Array.isArray(p.siswa_ids)
          ? p.siswa_ids.map(String)
          : [];
        const pesertaList = sIds
          .map((sid) => studentById.get(sid))
          .filter(Boolean);
        return {
          id: String(p.id),
          ujian_id: String(p.ujian_id),
          ujian_judul: String(p.ujian_judul || "Ujian"),
          ujian_mapel: String(p.ujian_mapel || ""),
          ujian_status: String(p.ujian_status || "dipublikasi"),
          ujian_token: String(p.ujian_token || ""),
          ruangan_id: p.ruangan_id ? String(p.ruangan_id) : null,
          ruangan_nama: String(p.ruangan_nama || ""),
          ruangan_gedung: String(p.ruangan_gedung || ""),
          ruangan_kapasitas: Number(p.ruangan_kapasitas || 36),
          guru_id: String(p.guru_id),
          guru_nama: String(p.guru_nama || ""),
          tanggal: p.tanggal || null,
          jam_mulai: String(p.jam_mulai || "07:30"),
          jam_selesai: String(p.jam_selesai || "09:00"),
          catatan: String(p.catatan || ""),
          tingkat: Number(p.tingkat || 10),
          jurusan_kode: String(p.jurusan_kode || "SEMUA"),
          siswa_ids: sIds,
          peserta_list: pesertaList,
        };
      }),
      students: normalizedStudents,
      rooms: roomRows.map((r: any) => {
        let sIds: string[] = Array.isArray(r.siswa_ids)
          ? r.siswa_ids.map(String)
          : [];
        // Fallback ke proctor yang sudah ada bila ruangan.siswa_ids masih kosong
        if (sIds.length === 0) {
          const matchedProc = proctorRows.find(
            (pr: any) =>
              pr.ruangan_id &&
              String(pr.ruangan_id) === String(r.id) &&
              Array.isArray(pr.siswa_ids) &&
              pr.siswa_ids.length > 0
          );
          if (matchedProc) {
            sIds = matchedProc.siswa_ids.map(String);
          }
        }
        const pesertaList = sIds
          .map((sid) => studentById.get(sid))
          .filter(Boolean);
        return {
          id: String(r.id),
          nama_ruangan: String(r.nama_ruangan),
          kode_ruangan: String(r.kode_ruangan || ""),
          gedung: String(r.gedung || ""),
          kapasitas: Number(r.kapasitas || 36),
          tingkat_ujian: Number(r.tingkat_ujian || 10),
          jurusan_ujian: String(r.jurusan_ujian || "SEMUA"),
          siswa_ids: sIds,
          peserta_list: pesertaList,
        };
      }),
      teachers: teacherRows.map((t: any) => ({
        id: String(t.id),
        nama_lengkap: String(t.nama_lengkap || "Guru"),
        email: String(t.email || ""),
      })),
      jurusan: jurusanRows.map((j: any) => ({
        id: String(j.id),
        kode: String(j.kode),
        nama_lengkap: String(j.nama_lengkap || j.kode),
      })),
      classes,
    });
  } catch (err: any) {
    console.error("[ADMIN UJIAN GET ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memuat manajemen ujian & soal." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureUjianWorkflowSchema();
    const pool = getDbPool();
    await ensureExamCardSchema(pool);

    await pool.query(`
      ALTER TABLE public.ruangan
        ADD COLUMN IF NOT EXISTS siswa_ids JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS tingkat_ujian INT DEFAULT 10,
        ADD COLUMN IF NOT EXISTS jurusan_ujian TEXT DEFAULT 'SEMUA';
    `);
    const adminSupabase = createAdminClient();
    const body = await req.json();
    const action = String(body.action || "");

    // 1. Admin mem-publish kiriman soal guru menjadi Room Ujian Resmi (dengan Acak Soal & Opsi)
    if (action === "publish_submission") {
      const submissionId = String(body.submissionId || "").trim();
      if (!UUID_REGEX.test(submissionId)) {
        return NextResponse.json(
          { error: "ID kiriman soal tidak valid." },
          { status: 400 }
        );
      }

      const { rows: subRows } = await pool.query(
        `SELECT * FROM public.kiriman_soal_ujian WHERE id = $1::uuid LIMIT 1`,
        [submissionId]
      );
      const sub = subRows[0];
      if (!sub) {
        return NextResponse.json(
          { error: "Kiriman soal tidak ditemukan." },
          { status: 404 }
        );
      }

      const soalListRaw: any[] = Array.isArray(sub.soal_json) ? sub.soal_json : [];
      if (soalListRaw.length === 0) {
        return NextResponse.json(
          { error: "Kiriman soal ini belum memiliki butir soal." },
          { status: 400 }
        );
      }

      const judul =
        String(body.judul || "").trim() ||
        `${sub.kategori || "PTS"} ${sub.mapel} Kelas ${tingkatToRoman(sub.tingkat)}`;
      const deskripsi =
        String(body.deskripsi || "").trim() ||
        sub.deskripsi ||
        `Ujian Resmi ${sub.mapel} Tingkat ${tingkatToRoman(sub.tingkat)} — Soal & Pilihan Ganda Teracak per Siswa.`;
      const durasiMenit = Math.max(15, Math.min(240, Number(body.durasi_menit || 90)));
      const passingGrade = Math.max(0, Math.min(100, Number(body.passing_grade || 75)));
      const acakSoal = body.acak_soal !== false;
      const acakOpsi = body.acak_opsi !== false;
      const tampilkanNilai = body.tampilkan_nilai !== false;
      const token =
        String(body.token || "")
          .trim()
          .toUpperCase() || generateRandomToken(String(sub.kategori || "UJN").slice(0, 3).toUpperCase());
      const kelasId =
        body.kelas_id && UUID_REGEX.test(String(body.kelas_id))
          ? String(body.kelas_id)
          : null;

      const waktuMulai = body.waktu_mulai
        ? new Date(body.waktu_mulai).toISOString()
        : new Date().toISOString();
      const waktuBerakhir = body.waktu_berakhir
        ? new Date(body.waktu_berakhir).toISOString()
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      let sekolahId = sub.sekolah_id ? String(sub.sekolah_id) : null;
      if (!sekolahId) {
        const { rows: sRows } = await pool.query(
          `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1`
        );
        sekolahId = sRows[0]?.id ? String(sRows[0].id) : null;
      }

      // Metadata target tingkat & jurusan disimpan pada tag HTML komentar agar kompatibel dengan schema ujian
      const targetMeta = {
        tingkat: Number(sub.tingkat || 10),
        jurusan: Array.isArray(sub.jurusan_labels) ? sub.jurusan_labels : [],
        acak_soal: acakSoal,
        acak_opsi: acakOpsi,
        rolling_token: true,
        tampilkan_nilai: tampilkanNilai,
        submissionId,
        publishedByAdmin: auth.user.id,
      };
      const fullDeskripsi = `${deskripsi}\n<!-- EXAM_TARGET:${JSON.stringify(targetMeta)} -->`;

      const insUjian = await pool.query(
        `INSERT INTO public.ujian
           (sekolah_id, kelas_id, guru_id, judul, deskripsi, mapel, tipe,
            durasi_menit, passing_grade, waktu_mulai, waktu_berakhir,
            status, token, acak_soal, acak_opsi)
         VALUES ($1,$2,$3,$4,$5,$6,'ujian',$7,$8,$9,$10,'dipublikasi',$11,$12,$13)
         RETURNING id`,
        [
          sekolahId,
          kelasId,
          sub.guru_id,
          judul,
          fullDeskripsi,
          sub.mapel,
          durasiMenit,
          passingGrade,
          waktuMulai,
          waktuBerakhir,
          token,
          acakSoal,
          acakOpsi,
        ]
      );
      const createdUjian = insUjian.rows[0];

      if (!createdUjian) {
        return NextResponse.json(
          { error: "Gagal membuat room ujian resmi." },
          { status: 500 }
        );
      }

      const newUjianId = String(createdUjian.id);

      // Normalisasi & simpan ke exam-questions-store agar langsung terbaca oleh Ruang Ujian Siswa
      const normalizedQuestions: ExamQuestion[] = soalListRaw.map((q, idx) => {
        const qId = String(q.id || `q-${newUjianId.slice(0, 8)}-${idx + 1}`);
        const rawOpsi: any[] = Array.isArray(q.opsi) ? q.opsi : [];
        return {
          id: qId,
          pertanyaan: String(q.pertanyaan || ""),
          tipeSoal:
            q.tipeSoal === "esai" || q.tipeSoal === "isian_singkat"
              ? q.tipeSoal
              : "pilihan_ganda",
          kunciJawaban: String(q.kunciJawaban || ""),
          pembahasan: String(q.pembahasan || ""),
          poin: Number(q.poin || 10),
          opsi: rawOpsi.map((o, oIdx) => ({
            id: String(o.id || `${qId}-opt-${oIdx + 1}`),
            teks: String(o.teks || o.teksOpsi || ""),
            benar: Boolean(o.benar),
            alasanSalah: String(o.alasanSalah || ""),
          })),
        };
      });

      saveExamPackage({
        id: newUjianId,
        judul,
        deskripsi: fullDeskripsi,
        mapel: String(sub.mapel),
        tipe: "ujian",
        durasi_menit: durasiMenit,
        passing_grade: passingGrade,
        status: "dipublikasi",
        token,
        soalList: normalizedQuestions,
      });

      await pool.query(
        `UPDATE public.kiriman_soal_ujian
         SET status = 'dipublikasi',
             ujian_id = $1::uuid,
             catatan_admin = $2,
             diperbarui_pada = now()
         WHERE id = $3::uuid`,
        [newUjianId, String(body.catatan_admin || ""), submissionId]
      );

      return NextResponse.json({
        success: true,
        ujianId: newUjianId,
        token,
        message: `Ujian "${judul}" berhasil dipublikasi (Acak Soal: ${acakSoal ? "Aktif" : "Nonaktif"}, Acak Opsi: ${acakOpsi ? "Aktif" : "Nonaktif"}, Token: ${token}).`,
      });
    }

    // 1b. Admin menginput / memperbarui daftar siswa di suatu Ruangan Ujian
    if (action === "save_room_students") {
      const ruanganId = String(body.ruangan_id || "").trim();
      if (!UUID_REGEX.test(ruanganId)) {
        return NextResponse.json(
          { error: "ID ruangan tidak valid." },
          { status: 400 }
        );
      }

      await pool.query(`
        ALTER TABLE public.ruangan
          ADD COLUMN IF NOT EXISTS siswa_ids JSONB DEFAULT '[]'::jsonb,
          ADD COLUMN IF NOT EXISTS tingkat_ujian INT DEFAULT 10,
          ADD COLUMN IF NOT EXISTS jurusan_ujian TEXT DEFAULT 'SEMUA';
      `);

      const siswaIds: string[] = Array.isArray(body.siswa_ids)
        ? Array.from(new Set(body.siswa_ids.map((x: any) => String(x).trim()).filter(Boolean)))
        : [];
      const tingkatUjian = [10, 11, 12].includes(Number(body.tingkat_ujian))
        ? Number(body.tingkat_ujian)
        : 10;
      const jurusanUjian =
        String(body.jurusan_ujian || "SEMUA").trim().toUpperCase() || "SEMUA";

      const { rows: updatedRoom } = await pool.query(
        `UPDATE public.ruangan
         SET siswa_ids = $1::jsonb,
             tingkat_ujian = $2,
             jurusan_ujian = $3
         WHERE id = $4::uuid
         RETURNING id, nama_ruangan`,
        [JSON.stringify(siswaIds), tingkatUjian, jurusanUjian, ruanganId]
      );

      if (!updatedRoom[0]) {
        return NextResponse.json(
          { error: "Ruangan tidak ditemukan." },
          { status: 404 }
        );
      }

      // Sinkronkan juga ke seluruh jadwal pengawas yang menggunakan ruangan ini
      await pool.query(
        `UPDATE public.pengawas_ujian
         SET siswa_ids = $1::jsonb,
             tingkat = $2,
             jurusan_kode = $3
         WHERE ruangan_id = $4::uuid`,
        [JSON.stringify(siswaIds), tingkatUjian, jurusanUjian, ruanganId]
      );

      return NextResponse.json({
        success: true,
        ruanganId,
        totalSiswa: siswaIds.length,
        message: `${siswaIds.length} siswa berhasil disimpan ke ${updatedRoom[0].nama_ruangan} dan tersinkron ke Kartu Ujian & Pengawas.`,
      });
    }

    // 2. Admin menugaskan Guru Pengawas ke Ruangan untuk suatu Room Ujian
    if (action === "assign_proctor") {
      const ujianId = String(body.ujian_id || "").trim();
      const guruId = String(body.guru_id || "").trim();
      const ruanganId = body.ruangan_id ? String(body.ruangan_id).trim() : null;
      const tanggal = body.tanggal ? String(body.tanggal).trim() : null;
      const jamMulai = String(body.jam_mulai || "07:30").trim();
      const jamSelesai = String(body.jam_selesai || "09:00").trim();
      const catatan = String(body.catatan || "").trim();

      if (!UUID_REGEX.test(ujianId) || !UUID_REGEX.test(guruId)) {
        return NextResponse.json(
          { error: "Room ujian dan guru pengawas wajib dipilih." },
          { status: 400 }
        );
      }

      const [{ rows: gRows }, { rows: rRows }, { rows: uRows }] =
        await Promise.all([
          pool.query(
            `SELECT nama_lengkap, sekolah_id FROM public.profil WHERE id = $1::uuid LIMIT 1`,
            [guruId]
          ),
          ruanganId && UUID_REGEX.test(ruanganId)
            ? pool.query(
                `SELECT id, nama_ruangan,
                        COALESCE(siswa_ids, '[]'::jsonb) AS siswa_ids,
                        COALESCE(tingkat_ujian, 10) AS tingkat_ujian,
                        COALESCE(jurusan_ujian, 'SEMUA') AS jurusan_ujian
                 FROM public.ruangan WHERE id = $1::uuid LIMIT 1`,
                [ruanganId]
              )
            : Promise.resolve({ rows: [] as any[] }),
          pool.query(
            `SELECT id, sekolah_id, judul FROM public.ujian WHERE id = $1::uuid LIMIT 1`,
            [ujianId]
          ),
        ]);

      if (!gRows[0] || !uRows[0]) {
        return NextResponse.json(
          { error: "Guru atau room ujian tidak ditemukan." },
          { status: 404 }
        );
      }

      const guruNama = String(gRows[0].nama_lengkap || "Guru");
      const ruanganNama =
        rRows[0]?.nama_ruangan ||
        String(body.ruangan_nama || "").trim() ||
        "Ruang Ujian Utama";
      const sekolahId = uRows[0].sekolah_id || gRows[0].sekolah_id || null;

      // Validasi bentrok waktu untuk ruangan & guru pengawas pada tanggal yang sama
      if (tanggal) {
        const { rows: conflicts } = await pool.query(
          `SELECT id, guru_id, guru_nama, ruangan_id, ruangan_nama, jam_mulai, jam_selesai
           FROM public.pengawas_ujian
           WHERE tanggal = $1::date
             AND jam_mulai < $3
             AND jam_selesai > $2
             AND (
               guru_id = $4::uuid
               OR ($5::uuid IS NOT NULL AND ruangan_id = $5::uuid)
               OR LOWER(TRIM(ruangan_nama)) = LOWER(TRIM($6))
             )
           LIMIT 1`,
          [tanggal, jamMulai, jamSelesai, guruId, rRows[0]?.id || null, ruanganNama]
        );
        if (conflicts[0]) {
          const c = conflicts[0];
          const isSameGuru = String(c.guru_id) === guruId;
          return NextResponse.json(
            {
              error: isSameGuru
                ? `Bentrok jadwal: ${guruNama} sudah bertugas mengawas di ${c.ruangan_nama} (${c.jam_mulai}–${c.jam_selesai}) pada tanggal ${tanggal}.`
                : `Bentrok ruangan: ${c.ruangan_nama} sudah dipakai oleh pengawas ${c.guru_nama} (${c.jam_mulai}–${c.jam_selesai}) pada tanggal ${tanggal}.`,
            },
            { status: 409 }
          );
        }
      }

      const roomSiswaIds: string[] = Array.isArray(rRows[0]?.siswa_ids)
        ? rRows[0].siswa_ids.map((x: any) => String(x)).filter(Boolean)
        : [];
      const bodySiswaIds: string[] = Array.isArray(body.siswa_ids)
        ? body.siswa_ids.map((x: any) => String(x)).filter(Boolean)
        : [];
      const siswaIds = bodySiswaIds.length > 0 ? bodySiswaIds : roomSiswaIds;

      const tingkatVal = [10, 11, 12].includes(Number(body.tingkat))
        ? Number(body.tingkat)
        : [10, 11, 12].includes(Number(rRows[0]?.tingkat_ujian))
        ? Number(rRows[0].tingkat_ujian)
        : 10;
      const jurusanVal =
        String(body.jurusan_kode || rRows[0]?.jurusan_ujian || "SEMUA")
          .trim()
          .toUpperCase() || "SEMUA";

      const { rows: inserted } = await pool.query(
        `INSERT INTO public.pengawas_ujian
           (sekolah_id, ujian_id, ruangan_id, ruangan_nama, guru_id, guru_nama, tanggal, jam_mulai, jam_selesai, catatan, tingkat, jurusan_kode, siswa_ids)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, $6, $7::date, $8, $9, $10, $11, $12, $13::jsonb)
         RETURNING id`,
        [
          sekolahId,
          ujianId,
          rRows[0]?.id || null,
          ruanganNama,
          guruId,
          guruNama,
          tanggal || null,
          jamMulai,
          jamSelesai,
          catatan,
          tingkatVal,
          jurusanVal,
          JSON.stringify(siswaIds),
        ]
      );

      // Kirim notifikasi ke guru yang ditunjuk sebagai pengawas ruangan
      try {
        await pool.query(
          `INSERT INTO public.notifikasi (user_id, judul, pesan, tipe, dibaca, link_url)
           VALUES ($1, $2, $3, 'info', false, '/guru/ujian?tab=pengawas')`,
          [
            guruId,
            `Tugas Pengawas Ujian: ${ruanganNama}`,
            `Admin Sekolah menugaskan Anda mengawas "${uRows[0].judul}" di ${ruanganNama} (${siswaIds.length} siswa peserta, ${jamMulai}–${jamSelesai} WIB).`,
          ]
        );
      } catch {}

      return NextResponse.json({
        success: true,
        id: inserted[0]?.id,
        message: `${guruNama} berhasil ditugaskan mengawas "${uRows[0].judul}" di ${ruanganNama} (${siswaIds.length} siswa).`,
      });
    }

    return NextResponse.json(
      { error: "Aksi POST tidak dikenali." },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[ADMIN UJIAN POST ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memproses permintaan ujian." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureUjianWorkflowSchema();
    const pool = getDbPool();
    await ensureExamCardSchema(pool);

    await pool.query(`
      ALTER TABLE public.ruangan
        ADD COLUMN IF NOT EXISTS siswa_ids JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS tingkat_ujian INT DEFAULT 10,
        ADD COLUMN IF NOT EXISTS jurusan_ujian TEXT DEFAULT 'SEMUA';
    `);
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "request_revision") {
      const submissionId = String(body.submissionId || "").trim();
      const catatan = String(body.catatan_admin || "").trim();
      if (!UUID_REGEX.test(submissionId)) {
        return NextResponse.json({ error: "ID kiriman soal tidak valid." }, { status: 400 });
      }
      await pool.query(
        `UPDATE public.kiriman_soal_ujian
         SET status = 'revisi', catatan_admin = $1, diperbarui_pada = now()
         WHERE id = $2::uuid`,
        [catatan || "Mohon periksa kembali butir soal sebelum dipublikasi.", submissionId]
      );
      return NextResponse.json({
        success: true,
        message: "Status kiriman soal diubah menjadi Perlu Revisi.",
      });
    }

    if (action === "update_exam") {
      const ujianId = String(body.ujianId || "").trim();
      if (!UUID_REGEX.test(ujianId)) {
        return NextResponse.json({ error: "ID ujian tidak valid." }, { status: 400 });
      }
      const sets: string[] = [];
      const vals: any[] = [];
      if (typeof body.acak_soal === "boolean") {
        vals.push(body.acak_soal);
        sets.push(`acak_soal = $${vals.length}`);
      }
      if (typeof body.acak_opsi === "boolean") {
        vals.push(body.acak_opsi);
        sets.push(`acak_opsi = $${vals.length}`);
      }
      if (body.status && ["dipublikasi", "ditutup", "draft"].includes(body.status)) {
        vals.push(body.status);
        sets.push(`status = $${vals.length}`);
      }
      if (sets.length === 0) {
        return NextResponse.json({ error: "Tidak ada perubahan yang dikirim." }, { status: 400 });
      }
      vals.push(ujianId);
      await pool.query(
        `UPDATE public.ujian SET ${sets.join(", ")} WHERE id = $${vals.length}::uuid`,
        vals
      );

      // Sinkronkan status terbaru ke Central Exam Store (data/ujian_store.json) bila ada
      try {
        const localPkg = getExamPackage(ujianId);
        if (localPkg && body.status && ["dipublikasi", "ditutup", "draft"].includes(body.status)) {
          localPkg.status = body.status;
          saveExamPackage(localPkg);
        }
      } catch {}

      return NextResponse.json({
        success: true,
        message: "Pengaturan room ujian berhasil diperbarui.",
      });
    }

    return NextResponse.json({ error: "Aksi PATCH tidak dikenali." }, { status: 400 });
  } catch (err: any) {
    console.error("[ADMIN UJIAN PATCH ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memperbarui data ujian." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureUjianWorkflowSchema();
    const pool = getDbPool();
    await ensureExamCardSchema(pool);

    await pool.query(`
      ALTER TABLE public.ruangan
        ADD COLUMN IF NOT EXISTS siswa_ids JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS tingkat_ujian INT DEFAULT 10,
        ADD COLUMN IF NOT EXISTS jurusan_ujian TEXT DEFAULT 'SEMUA';
    `);
    const url = new URL(req.url);
    const proctorId = url.searchParams.get("proctorId");
    const submissionId = url.searchParams.get("submissionId");

    if (proctorId && UUID_REGEX.test(proctorId)) {
      await pool.query(`DELETE FROM public.pengawas_ujian WHERE id = $1::uuid`, [
        proctorId,
      ]);
      return NextResponse.json({
        success: true,
        message: "Penugasan pengawas ujian berhasil dihapus.",
      });
    }

    if (submissionId && UUID_REGEX.test(submissionId)) {
      await pool.query(
        `DELETE FROM public.kiriman_soal_ujian WHERE id = $1::uuid AND status <> 'dipublikasi'`,
        [submissionId]
      );
      return NextResponse.json({
        success: true,
        message: "Kiriman soal berhasil dihapus.",
      });
    }

    return NextResponse.json(
      { error: "Parameter proctorId atau submissionId wajib diisi." },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[ADMIN UJIAN DELETE ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menghapus data." },
      { status: 500 }
    );
  }
}
