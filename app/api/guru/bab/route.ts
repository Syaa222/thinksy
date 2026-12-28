import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseTingkatToNumber(raw: unknown): number {
  if (typeof raw === "number" && [10, 11, 12].includes(raw)) return raw;
  const s = String(raw || "").toUpperCase();
  if (s.includes("XII") || s.includes("12")) return 12;
  if (s.includes("XI") || s.includes("11")) return 11;
  return 10;
}

export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth();
    if (auth.response) return auth.response;

    const { searchParams } = new URL(req.url);
    const rawMapel = (searchParams.get("mapel") || "").trim();
    const mapel = rawMapel.replace(/\s*\([^)]*\)\s*/g, "").trim() || rawMapel;
    const kelasParam = searchParams.get("kelas");

    const adminDb = createAdminClient();
    let query = adminDb
      .from("bab")
      .select(
        `
        id,
        judul,
        deskripsi,
        urutan,
        mapel,
        kelas,
        semester,
        materi (
          id,
          judul,
          konten_markdown,
          urutan
        ),
        soal (
          id,
          pertanyaan,
          tipe_soal,
          kunci_jawaban,
          pembahasan,
          poin,
          opsi_soal (
            id,
            teks_opsi,
            benar,
            urutan
          )
        )
      `
      )
      .neq("kelas", 8)
      .order("urutan", { ascending: true });

    if (mapel) {
      query = query.ilike("mapel", `%${mapel}%`);
    }
    if (kelasParam) {
      const k = parseTingkatToNumber(kelasParam);
      query = query.eq("kelas", k);
    }

    const { data: babs, error } = await query;

    if (!error && Array.isArray(babs) && babs.length > 0) {
      const sorted = babs.map((b: any) => ({
        ...b,
        materi: Array.isArray(b.materi)
          ? [...b.materi].sort((a, c) => (a.urutan || 0) - (c.urutan || 0))
          : [],
        soal: Array.isArray(b.soal) ? b.soal : [],
      }));

      return NextResponse.json({
        success: true,
        babs: sorted,
      });
    }

    // Fallback ke direct Postgres jika RLS menyembunyikan baris dari anon client
    try {
      const pool = getDbPool();
      const params: any[] = [];
      let sql = `SELECT id, judul, deskripsi, urutan, mapel, kelas, semester FROM public.bab WHERE COALESCE(kelas, 10) <> 8`;
      if (mapel) {
        params.push(`%${mapel}%`);
        sql += ` AND mapel ILIKE $${params.length}`;
      }
      if (kelasParam) {
        params.push(parseTingkatToNumber(kelasParam));
        sql += ` AND kelas = $${params.length}`;
      }
      sql += ` ORDER BY urutan ASC`;
      const babRes = await pool.query(sql, params);
      const babRows = babRes.rows || [];
      if (babRows.length === 0) {
        return NextResponse.json({ success: true, babs: [] });
      }
      const babIds = babRows.map((r: any) => r.id);
      const matRes = await pool.query(
        `SELECT id, bab_id, judul, konten_markdown, urutan FROM public.materi WHERE bab_id = ANY($1::uuid[]) ORDER BY urutan ASC`,
        [babIds]
      );
      const soalRes = await pool.query(
        `SELECT id, bab_id, pertanyaan, tipe_soal, kunci_jawaban, pembahasan, poin FROM public.soal WHERE bab_id = ANY($1::uuid[])`,
        [babIds]
      );
      const soalIds = (soalRes.rows || []).map((s: any) => s.id);
      const opsiRes =
        soalIds.length > 0
          ? await pool.query(
              `SELECT id, soal_id, teks_opsi, benar, urutan FROM public.opsi_soal WHERE soal_id = ANY($1::uuid[]) ORDER BY urutan ASC`,
              [soalIds]
            )
          : { rows: [] };

      const opsiBySoal = new Map<string, any[]>();
      (opsiRes.rows || []).forEach((o: any) => {
        const arr = opsiBySoal.get(String(o.soal_id)) || [];
        arr.push(o);
        opsiBySoal.set(String(o.soal_id), arr);
      });

      const matByBab = new Map<string, any[]>();
      (matRes.rows || []).forEach((m: any) => {
        const arr = matByBab.get(String(m.bab_id)) || [];
        arr.push(m);
        matByBab.set(String(m.bab_id), arr);
      });

      const soalByBab = new Map<string, any[]>();
      (soalRes.rows || []).forEach((s: any) => {
        const arr = soalByBab.get(String(s.bab_id)) || [];
        arr.push({ ...s, opsi_soal: opsiBySoal.get(String(s.id)) || [] });
        soalByBab.set(String(s.bab_id), arr);
      });

      const enriched = babRows.map((b: any) => ({
        ...b,
        materi: matByBab.get(String(b.id)) || [],
        soal: soalByBab.get(String(b.id)) || [],
      }));

      return NextResponse.json({
        success: true,
        babs: enriched,
      });
    } catch {
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true, babs: [] });
    }
  } catch (error: any) {
    console.error("[GET BAB EXCEPTION]", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengambil data bab dari Supabase." },
      { status: 500 }
    );
  }
}

async function handleUpsertBab(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;

    const body = await req.json();
    const {
      id,
      supabaseId,
      judul,
      deskripsi,
      urutan,
      mapel,
      kelas,
      semester,
      modules,
      quizQuestions,
      notifyStudents = true,
      teacherName,
    } = body;

    if (!judul || !String(judul).trim()) {
      return NextResponse.json(
        { error: "Judul Bab wajib diisi." },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const cleanJudul = String(judul).trim();
    const cleanDeskripsi =
      deskripsi !== undefined ? String(deskripsi || "").trim() : "";
    const cleanUrutan = Number(urutan) || 1;
    const rawMapel = String(mapel || "Matematika Umum").trim();
    const cleanMapel = rawMapel.replace(/\s*\([^)]*\)\s*/g, "").trim() || rawMapel;
    const cleanKelas = parseTingkatToNumber(kelas);
    const cleanSemester = Number(semester) === 2 ? 2 : 1;

    const candidateUuid = [supabaseId, id].find(
      (v) => typeof v === "string" && UUID_REGEX.test(v)
    );

    let savedBab: any = null;
    let isNewBab = false;

    // 1. Update jika UUID sudah ada di DB
    if (candidateUuid) {
      const updRes = await pool.query(
        `UPDATE public.bab
         SET judul = $1, deskripsi = $2, urutan = $3, mapel = $4, kelas = $5, semester = $6
         WHERE id = $7
         RETURNING id, judul, deskripsi, urutan, mapel, kelas, semester`,
        [cleanJudul, cleanDeskripsi, cleanUrutan, cleanMapel, cleanKelas, cleanSemester, candidateUuid]
      );
      if (updRes.rows[0]) {
        savedBab = updRes.rows[0];
      }
    }

    // 2. Jika belum ada di DB, INSERT baru
    if (!savedBab) {
      const insRes = await pool.query(
        `INSERT INTO public.bab (judul, deskripsi, urutan, mapel, kelas, semester)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, judul, deskripsi, urutan, mapel, kelas, semester`,
        [cleanJudul, cleanDeskripsi, cleanUrutan, cleanMapel, cleanKelas, cleanSemester]
      );
      savedBab = insRes.rows[0];
      isNewBab = true;
    }

    // 3. Sinkronkan sub-materi (tabel `materi`)
    const validModules = Array.isArray(modules)
      ? modules.filter((m: any) => m && String(m.judul || "").trim())
      : [];

    if (savedBab?.id && validModules.length > 0) {
      try {
        await pool.query(`DELETE FROM public.materi WHERE bab_id = $1`, [savedBab.id]);
        for (let idx = 0; idx < validModules.length; idx++) {
          const m = validModules[idx];
          await pool.query(
            `INSERT INTO public.materi (bab_id, judul, konten_markdown, urutan)
             VALUES ($1, $2, $3, $4)`,
            [
              savedBab.id,
              String(m.judul).trim(),
              String(m.konten_markdown || m.kontenMarkdown || "").trim(),
              Number(m.urutan) || idx + 1,
            ]
          );
        }
      } catch (matEx) {
        console.warn("[SYNC MATERI EXCEPTION]", matEx);
      }
    }

    // 4. Sinkronkan soal kuis bab (tabel `soal` + `opsi_soal`) jika dikirim
    const validQuestions = Array.isArray(quizQuestions)
      ? quizQuestions.filter((q: any) => q && String(q.pertanyaan || "").trim())
      : [];

    if (savedBab?.id && validQuestions.length > 0) {
      try {
        // Cek apakah ada sesi aktif/jawaban sebelum menghapus soal lama; kalau belum ada jawaban, replace bersih
        const colCheck = await pool.query(
          `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'opsi_soal'`
        );
        const hasLabelCol = colCheck.rows.some((r: any) => r.column_name === "label");

        const existingSoals = await pool.query(
          `SELECT id FROM public.soal WHERE bab_id = $1`,
          [savedBab.id]
        );
        const oldSoalIds = existingSoals.rows.map((r: any) => r.id);
        let canReplaceAll = true;
        if (oldSoalIds.length > 0) {
          const ansCheck = await pool.query(
            `SELECT 1 FROM public.jawaban WHERE soal_id = ANY($1::uuid[]) LIMIT 1`,
            [oldSoalIds]
          );
          if (ansCheck.rows.length > 0) canReplaceAll = false;
        }

        if (canReplaceAll && oldSoalIds.length > 0) {
          await pool.query(`DELETE FROM public.opsi_soal WHERE soal_id = ANY($1::uuid[])`, [oldSoalIds]);
          await pool.query(`DELETE FROM public.soal WHERE id = ANY($1::uuid[])`, [oldSoalIds]);
        }

        if (canReplaceAll || oldSoalIds.length === 0) {
          const letters = ["A", "B", "C", "D", "E"];
          for (const q of validQuestions) {
            const tipe = q.tipe === "esai" ? "esai" : "pilihan_ganda";
            const kunci = String(q.kunciJawaban || "A").trim();
            const bahas = String(q.petunjuk || q.pembahasan || "").trim();
            const soalIns = await pool.query(
              `INSERT INTO public.soal
                 (bab_id, pertanyaan, tipe_soal, tingkat_soal, sumber_konten, status_soal, kunci_jawaban, pembahasan, pembuat_id, poin)
               VALUES ($1, $2, $3, 'sedang', 'manual', 'dipublikasi', $4, $5, $6, $7)
               RETURNING id`,
              [
                savedBab.id,
                String(q.pertanyaan).trim(),
                tipe,
                kunci,
                bahas,
                auth.user.id,
                Number(q.bobot) || 20,
              ]
            );
            const soalId = soalIns.rows[0]?.id;
            if (soalId && tipe === "pilihan_ganda" && Array.isArray(q.opsi)) {
              for (let oIdx = 0; oIdx < q.opsi.length; oIdx++) {
                const teks = String(q.opsi[oIdx] || "").trim();
                if (!teks) continue;
                const lt = letters[oIdx] || String.fromCharCode(65 + oIdx);
                const isRight = kunci.toUpperCase().charAt(0) === lt;
                if (hasLabelCol) {
                  await pool.query(
                    `INSERT INTO public.opsi_soal (soal_id, label, teks_opsi, benar, urutan)
                     VALUES ($1, $2, $3, $4, $5)`,
                    [soalId, lt, teks, isRight, oIdx + 1]
                  );
                } else {
                  await pool.query(
                    `INSERT INTO public.opsi_soal (soal_id, teks_opsi, benar, urutan)
                     VALUES ($1, $2, $3, $4)`,
                    [soalId, teks, isRight, oIdx + 1]
                  );
                }
              }
            }
          }
        }
      } catch (qEx) {
        console.warn("[SYNC QUIZ SOAL WARNING]", qEx);
      }
    }

    // 5. Kirim notifikasi ke seluruh akun siswa (hanya jika notifyStudents = true)
    let notifiedCount = 0;
    if (notifyStudents && savedBab?.id) {
      try {
        const tpRes = await pool.query(
          `SELECT nama_lengkap, sekolah_id FROM public.profil WHERE id = $1 LIMIT 1`,
          [auth.user.id]
        );
        const teacherProfil = tpRes.rows[0];
        const senderName =
          teacherName || teacherProfil?.nama_lengkap || "Guru Pengajar";

        const stuRes = teacherProfil?.sekolah_id
          ? await pool.query(
              `SELECT id FROM public.profil WHERE peran = 'siswa' AND sekolah_id = $1`,
              [teacherProfil.sekolah_id]
            )
          : await pool.query(`SELECT id FROM public.profil WHERE peran = 'siswa'`);

        const students = stuRes.rows || [];
        const notifTitle = isNewBab
          ? `Materi Baru (${cleanMapel}): ${cleanJudul}`
          : `Pembaruan Materi (${cleanMapel}): ${cleanJudul}`;
        const notifDesc = `${senderName} telah mempublikasikan materi "${cleanJudul}" (${
          validModules.length > 0 ? `${validModules.length} bagian` : "siap dipelajari"
        }). Klik untuk membuka bacaan.`;

        for (const st of students) {
          await pool.query(
            `INSERT INTO public.notifikasi (user_id, judul, pesan, tipe, dibaca, link_url)
             VALUES ($1, $2, $3, 'info', false, $4)`,
            [st.id, notifTitle, notifDesc, `/bab/${savedBab.id}`]
          );
          notifiedCount++;
        }
      } catch (notifEx) {
        console.warn("[BAB NOTIF EXCEPTION]", notifEx);
      }
    }

    return NextResponse.json({
      success: true,
      isNew: isNewBab,
      supabaseId: savedBab.id,
      notifiedCount,
      message: `Bab "${cleanJudul}" berhasil disimpan ke database${
        notifiedCount > 0 ? ` dan dikirim notifikasi ke ${notifiedCount} siswa` : ""
      }!`,
      bab: savedBab,
    });
  } catch (error: any) {
    console.error("[UPSERT BAB EXCEPTION]", error);
    return NextResponse.json(
      { error: error.message || "Gagal menyimpan bab ke database." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  return handleUpsertBab(req);
}

export async function POST(req: Request) {
  return handleUpsertBab(req);
}
