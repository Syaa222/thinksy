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
    } catch (pgErr: any) {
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
      notifyStudents = true,
      teacherName,
    } = body;

    if (!judul || !String(judul).trim()) {
      return NextResponse.json(
        { error: "Judul Bab wajib diisi." },
        { status: 400 }
      );
    }

    const adminDb = createAdminClient();
    const cleanJudul = String(judul).trim();
    const cleanDeskripsi =
      deskripsi !== undefined ? String(deskripsi || "").trim() : "";
    const cleanUrutan = Number(urutan) || 1;
    const cleanMapel = String(mapel || "Matematika Umum").trim();
    const cleanKelas = parseTingkatToNumber(kelas);
    const cleanSemester = Number(semester) || 1;

    const candidateUuid = [supabaseId, id].find(
      (v) => typeof v === "string" && UUID_REGEX.test(v)
    );

    let savedBab: any = null;
    let isNewBab = false;

    // 1. Update jika UUID sudah ada di DB
    if (candidateUuid) {
      const { data: updated, error: updErr } = await adminDb
        .from("bab")
        .update({
          judul: cleanJudul,
          deskripsi: cleanDeskripsi,
          urutan: cleanUrutan,
          mapel: cleanMapel,
          kelas: cleanKelas,
          semester: cleanSemester,
        })
        .eq("id", candidateUuid)
        .select("id, judul, deskripsi, urutan, mapel, kelas, semester")
        .maybeSingle();

      if (!updErr && updated) {
        savedBab = updated;
      }
    }

    // 2. Jika belum ada di DB (atau bab baru), cek apakah sudah ada bab dengan mapel+kelas+urutan sama, kalau belum INSERT baru
    if (!savedBab) {
      const { data: existingMatch } = await adminDb
        .from("bab")
        .select("id, judul, deskripsi, urutan, mapel, kelas, semester")
        .ilike("mapel", cleanMapel)
        .eq("kelas", cleanKelas)
        .eq("urutan", cleanUrutan)
        .limit(1)
        .maybeSingle();

      if (existingMatch && !isNewBab && candidateUuid) {
        const { data: upd2 } = await adminDb
          .from("bab")
          .update({
            judul: cleanJudul,
            deskripsi: cleanDeskripsi,
          })
          .eq("id", existingMatch.id)
          .select("id, judul, deskripsi, urutan, mapel, kelas, semester")
          .maybeSingle();
        savedBab = upd2 || existingMatch;
      } else {
        const { data: inserted, error: insErr } = await adminDb
          .from("bab")
          .insert({
            judul: cleanJudul,
            deskripsi: cleanDeskripsi,
            urutan: cleanUrutan,
            mapel: cleanMapel,
            kelas: cleanKelas,
            semester: cleanSemester,
          })
          .select("id, judul, deskripsi, urutan, mapel, kelas, semester")
          .single();

        if (insErr || !inserted) {
          console.error("[INSERT BAB ERROR]", insErr);
          return NextResponse.json(
            { error: insErr?.message || "Gagal menyimpan bab ke database." },
            { status: 500 }
          );
        }
        savedBab = inserted;
        isNewBab = true;
      }
    }

    // 3. Sinkronkan sub-materi (tabel `materi`) jika dikirim
    const validModules = Array.isArray(modules)
      ? modules.filter((m: any) => m && String(m.judul || "").trim())
      : [];

    if (savedBab?.id && validModules.length > 0) {
      try {
        await adminDb.from("materi").delete().eq("bab_id", savedBab.id);
        const materiRows = validModules.map((m: any, idx: number) => ({
          bab_id: savedBab.id,
          judul: String(m.judul).trim(),
          konten_markdown: String(
            m.konten_markdown || m.kontenMarkdown || ""
          ).trim(),
          urutan: Number(m.urutan) || idx + 1,
        }));
        const { error: matErr } = await adminDb
          .from("materi")
          .insert(materiRows);
        if (matErr) {
          console.warn("[SYNC MATERI WARNING]", matErr.message);
        }
      } catch (matEx) {
        console.warn("[SYNC MATERI EXCEPTION]", matEx);
      }
    }

    // 4. Kirim notifikasi ke seluruh akun siswa (tabel `notifikasi`)
    let notifiedCount = 0;
    if (notifyStudents && savedBab?.id) {
      try {
        const { data: teacherProfil } = await adminDb
          .from("profil")
          .select("nama_lengkap, sekolah_id")
          .eq("id", auth.user.id)
          .maybeSingle();

        const senderName =
          teacherName || teacherProfil?.nama_lengkap || "Guru Pengajar";

        let studentQuery = adminDb
          .from("profil")
          .select("id")
          .eq("peran", "siswa");
        if (teacherProfil?.sekolah_id) {
          studentQuery = studentQuery.eq(
            "sekolah_id",
            teacherProfil.sekolah_id
          );
        }
        const { data: students } = await studentQuery;

        if (students && students.length > 0) {
          const notifTitle = isNewBab
            ? `Materi Baru (${cleanMapel}): ${cleanJudul}`
            : `Pembaruan Materi (${cleanMapel}): ${cleanJudul}`;
          const notifDesc = `${senderName} telah mempublikasikan materi "${cleanJudul}" (${
            validModules.length > 0 ? `${validModules.length} bagian` : "siap dipelajari"
          }). Klik untuk membuka bacaan.`;

          const notifRows = students.map((st: any) => ({
            user_id: st.id,
            judul: notifTitle,
            pesan: notifDesc,
            tipe: "info",
            dibaca: false,
            link_url: `/bab/${savedBab.id}`,
          }));

          const { error: notifErr } = await adminDb
            .from("notifikasi")
            .insert(notifRows);
          if (!notifErr) {
            notifiedCount = notifRows.length;
          } else {
            console.warn("[BAB NOTIF INSERT WARNING]", notifErr.message);
          }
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
