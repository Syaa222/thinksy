import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiAuth, STAFF_ROLES } from "@/lib/auth/server-guard";

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(STAFF_ROLES);
    if (auth.response) return auth.response;
    const user = auth.user;
    const adminDb = createAdminClient();

    const body = await req.json();
    const {
      babId,
      materiId,
      pertanyaan,
      tipeSoal,
      tingkatSoal,
      sumberKonten = "manual",
      statusSoal = "dipublikasi",
      kunciJawaban,
      pembahasan,
      opsiSoal = [],
      daftarSoal,
      soalList,
    } = body;

    const batch = (daftarSoal || soalList) as any[];

    // 2. Batch Mode: Menyimpan seluruh paket (misal 15 butir soal standar per bab)
    if (Array.isArray(batch) && batch.length > 0) {
      if (!babId) {
        return NextResponse.json(
          { error: "Bab ID wajib diisi untuk penyimpanan paket soal." },
          { status: 400 }
        );
      }

      let savedCount = 0;
      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        const itemTipe = item.tipeSoal || item.tipe_soal || (i < 10 ? "pilihan_ganda" : i < 13 ? "isian_singkat" : "esai");
        const itemTingkat = item.tingkatSoal || item.tingkat_soal || (i < 6 ? "mudah" : i < 12 ? "sedang" : "sulit");
        const itemTanya = item.pertanyaan || "";
        const itemKunci = item.kunciJawaban || item.kunci_jawaban || "";
        const itemBahas = item.pembahasan || "";
        const itemOpsi = item.opsiSoal || item.opsi || [];

        if (!itemTanya) continue;

        const soalPayload: Record<string, any> = {
          bab_id: babId,
          pertanyaan: itemTanya,
          tipe_soal: itemTipe,
          tingkat_soal: itemTingkat,
          sumber_konten: sumberKonten,
          status_soal: statusSoal || "dipublikasi",
          kunci_jawaban: itemKunci,
          pembahasan: itemBahas,
          pembuat_id: user.id,
        };

        if (materiId) {
          soalPayload.materi_id = materiId;
        }

        const { data: inserted, error: insErr } = await adminDb
          .from("soal")
          .insert(soalPayload)
          .select("id")
          .single();

        if (inserted && !insErr) {
          savedCount++;
          if (itemTipe === "pilihan_ganda" && Array.isArray(itemOpsi) && itemOpsi.length > 0) {
            const opsiPayload = itemOpsi.map((o: any, idx: number) => ({
              soal_id: inserted.id,
              teks_opsi: o.teksOpsi || o.teks || "",
              benar: Boolean(o.benar),
              urutan: idx + 1,
            }));
            await adminDb.from("opsi_soal").insert(opsiPayload);
          }
        }
      }

      return NextResponse.json({
        success: true,
        savedCount,
        message: `Berhasil menyimpan ${savedCount} butir soal ke Bank Soal!`,
      });
    }

    if (!babId || !pertanyaan) {
      return NextResponse.json(
        { error: "Bab dan pertanyaan wajib diisi." },
        { status: 400 }
      );
    }

    // Insert to `soal` table via adminDb
    const soalPayload: Record<string, any> = {
      bab_id: babId,
      pertanyaan,
      tipe_soal: tipeSoal || "pilihan_ganda",
      tingkat_soal: tingkatSoal || "sedang",
      sumber_konten: sumberKonten,
      status_soal: statusSoal || (sumberKonten === "ai_generated" ? "draft" : "dipublikasi"),
      kunci_jawaban: kunciJawaban || "",
      pembahasan: pembahasan || "",
      pembuat_id: user.id,
    };

    if (materiId) {
      soalPayload.materi_id = materiId;
    }

    const { data: insertedSoal, error: insertError } = await adminDb
      .from("soal")
      .insert(soalPayload)
      .select("id")
      .single();

    if (insertError || !insertedSoal) {
      return NextResponse.json(
        { error: "Gagal menyimpan soal: " + insertError?.message },
        { status: 500 }
      );
    }

    // Insert options if Pilihan Ganda
    if ((tipeSoal === "pilihan_ganda" || !tipeSoal) && opsiSoal.length > 0) {
      const opsiPayload = opsiSoal.map((o: any, idx: number) => ({
        soal_id: insertedSoal.id,
        teks_opsi: o.teksOpsi || o.teks || "",
        benar: Boolean(o.benar),
        urutan: idx + 1,
      }));

      const { error: opsiError } = await adminDb
        .from("opsi_soal")
        .insert(opsiPayload);

      if (opsiError) {
        console.error("Error inserting options:", opsiError);
      }
    }

    // Ambil info bab untuk notifikasi
    const { data: babData } = await adminDb
      .from("bab")
      .select("judul, sekolah_id")
      .eq("id", babId)
      .single();

    // Jika soal langsung dipublikasikan, kirim notifikasi ke siswa sekolah tersebut
    if (statusSoal === "dipublikasi") {
      try {
        let studentsQuery = adminDb
          .from("profil")
          .select("id")
          .eq("peran", "siswa");

        if (babData?.sekolah_id) {
          studentsQuery = studentsQuery.eq("sekolah_id", babData.sekolah_id);
        }

        const { data: students } = await studentsQuery;

        if (students && students.length > 0) {
          const notifs = students.map((s: any) => ({
            user_id: s.id,
            judul: "Soal Latihan Baru Tersedia! 📝",
            pesan: `Guru telah menerbitkan soal latihan baru pada "${babData?.judul || "Materi Matematika"}". Coba kerjakan sekarang!`,
            tipe: "info",
            dibaca: false,
          }));
          await adminDb.from("notifikasi").insert(notifs);
        }
      } catch (notifErr) {
        console.warn("[SOAL NOTIF ERROR]", notifErr);
      }
    }

    return NextResponse.json({
      success: true,
      soalId: insertedSoal.id,
      statusSoal: soalPayload.status_soal,
      message: "Soal berhasil disimpan dan dipublikasikan ke siswa!",
    });
  } catch (error: any) {
    console.error("Error saving question:", error);
    return NextResponse.json(
      { error: error.message || "Gagal menyimpan soal." },
      { status: 500 }
    );
  }
}
