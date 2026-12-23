import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { ADMIN_ROLES, requireApiAuth } from "@/lib/auth/server-guard";
import { ensureJurusanAndKelasSchema } from "@/lib/jurusan-kelas-schema";
import {
  formatNamaKelas,
  generateParalelLabels,
  parseTingkatFromNamaKelas,
  sortKelasItems,
} from "@/lib/jurusan-kelas-utils";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveAdminSekolahId(userId: string): Promise<string | null> {
  const pool = getDbPool();
  const { rows: profRows } = await pool.query<{ sekolah_id: string | null }>(
    `SELECT sekolah_id FROM public.profil WHERE id = $1::uuid LIMIT 1`,
    [userId]
  );
  if (profRows[0]?.sekolah_id) {
    return String(profRows[0].sekolah_id);
  }
  const { rows: sekRows } = await pool.query<{ id: string }>(
    `SELECT id FROM public.sekolah ORDER BY dibuat_pada ASC LIMIT 1`
  );
  return sekRows[0]?.id ? String(sekRows[0].id) : null;
}

export async function GET() {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();

    const [
      { rows: jurusanRows },
      { rows: kelasRows },
      { rows: anggotaRows },
    ] = await Promise.all([
      pool.query(
        `SELECT id, sekolah_id, kode, nama_lengkap, urutan, aktif, dibuat_pada
         FROM public.jurusan
         ORDER BY urutan ASC, kode ASC`
      ),
      pool.query(
        `SELECT
           k.id,
           k.sekolah_id,
           k.nama_kelas,
           k.jurusan_id,
           k.tingkat,
           k.kode_paralel,
           k.wali_kelas_id,
           p.nama_lengkap AS wali_kelas_nama,
           j.kode AS jurusan_kode,
           j.nama_lengkap AS jurusan_nama,
           j.urutan AS jurusan_urutan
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
    ]);

    const countMap = new Map<string, number>();
    anggotaRows.forEach((r: any) => {
      if (r.kelas_id) countMap.set(String(r.kelas_id), Number(r.total_siswa || 0));
    });

    const classes = sortKelasItems(
      kelasRows.map((k: any) => ({
        id: String(k.id),
        sekolah_id: String(k.sekolah_id),
        nama_kelas: String(k.nama_kelas),
        jurusan_id: k.jurusan_id ? String(k.jurusan_id) : null,
        jurusan_kode: k.jurusan_kode ? String(k.jurusan_kode) : "",
        jurusan_nama: k.jurusan_nama ? String(k.jurusan_nama) : "",
        jurusan_urutan: k.jurusan_urutan != null ? Number(k.jurusan_urutan) : 999,
        tingkat: Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)),
        kode_paralel: k.kode_paralel ? String(k.kode_paralel) : "",
        wali_kelas_id: k.wali_kelas_id ? String(k.wali_kelas_id) : null,
        wali_kelas_nama: k.wali_kelas_nama ? String(k.wali_kelas_nama) : null,
        total_siswa: countMap.get(String(k.id)) || 0,
      }))
    );

    const jurusan = jurusanRows.map((j: any) => {
      const jId = String(j.id);
      const jClasses = classes.filter((c) => c.jurusan_id === jId);
      return {
        id: jId,
        sekolah_id: String(j.sekolah_id),
        kode: String(j.kode),
        nama_lengkap: String(j.nama_lengkap || ""),
        urutan: Number(j.urutan ?? 100),
        aktif: Boolean(j.aktif ?? true),
        total_kelas: jClasses.length,
        total_siswa: jClasses.reduce((sum, c) => sum + c.total_siswa, 0),
        classes: jClasses,
      };
    });

    return NextResponse.json({
      success: true,
      jurusan,
      classes,
    });
  } catch (err: any) {
    console.error("[ADMIN JURUSAN GET ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memuat data jurusan & kelas." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();
    const body = await req.json();
    const action = String(body.action || "create_jurusan");

    // A. Tambah Jurusan Baru (otomatis buat kelas untuk tingkat X/XI/XII + jumlah paralel)
    if (action === "create_jurusan") {
      const rawKode = String(body.kode || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");
      const namaLengkap = String(body.nama_lengkap || "").trim();
      const rawTingkatList: number[] =
        Array.isArray(body.tingkat_list) && body.tingkat_list.length > 0
          ? body.tingkat_list
              .map((t: unknown) => Number(t))
              .filter((t: number) => [10, 11, 12].includes(t))
          : [10, 11, 12];
      const jumlahParalel = Math.max(
        1,
        Math.min(12, Number(body.jumlah_paralel || 1))
      );
      const gayaParalel: "alpha" | "numeric" =
        body.gaya_paralel === "numeric" ? "numeric" : "alpha";

      if (!rawKode || rawKode.length < 2 || rawKode.length > 20) {
        return NextResponse.json(
          { error: "Kode jurusan wajib diisi (2–20 karakter, mis. DKV, TKJ, AKL)." },
          { status: 400 }
        );
      }

      const sekolahId = await resolveAdminSekolahId(auth.user.id);
      if (!sekolahId) {
        return NextResponse.json(
          { error: "Data sekolah belum tersedia di database." },
          { status: 400 }
        );
      }

      const { rows: dupJ } = await pool.query(
        `SELECT id FROM public.jurusan
         WHERE sekolah_id = $1::uuid AND upper(trim(kode)) = upper($2)
         LIMIT 1`,
        [sekolahId, rawKode]
      );
      if (dupJ.length > 0) {
        return NextResponse.json(
          { error: `Jurusan "${rawKode}" sudah terdaftar di sekolah ini.` },
          { status: 409 }
        );
      }

      const { rows: maxUrutanRows } = await pool.query<{ max_u: number }>(
        `SELECT COALESCE(MAX(urutan), 0)::int AS max_u FROM public.jurusan WHERE sekolah_id = $1::uuid`,
        [sekolahId]
      );
      const nextUrutan = Number(maxUrutanRows[0]?.max_u || 0) + 1;

      const { rows: insertedJurusan } = await pool.query(
        `INSERT INTO public.jurusan (sekolah_id, kode, nama_lengkap, urutan, aktif)
         VALUES ($1::uuid, $2, $3, $4, true)
         RETURNING id, kode, nama_lengkap, urutan, aktif`,
        [sekolahId, rawKode, namaLengkap || rawKode, nextUrutan]
      );

      const newJurusan = insertedJurusan[0];
      const paralelLabels = generateParalelLabels(jumlahParalel, gayaParalel);
      const createdClasses: any[] = [];

      for (const tingkat of rawTingkatList) {
        for (const paralel of paralelLabels) {
          const namaKelas = formatNamaKelas(tingkat, rawKode, paralel);
          const { rows: kRows } = await pool.query(
            `INSERT INTO public.kelas (sekolah_id, nama_kelas, jurusan_id, tingkat, kode_paralel)
             VALUES ($1::uuid, $2, $3::uuid, $4, $5)
             RETURNING id, nama_kelas, tingkat, kode_paralel`,
            [sekolahId, namaKelas, newJurusan.id, tingkat, paralel]
          );
          if (kRows[0]) createdClasses.push(kRows[0]);
        }
      }

      return NextResponse.json({
        success: true,
        jurusan: newJurusan,
        createdClasses,
        message: `Jurusan ${rawKode} beserta ${createdClasses.length} kelas berhasil ditambahkan.`,
      });
    }

    // B. Tambah Kelas / Paralel pada Jurusan & Tingkat tertentu
    if (action === "add_kelas") {
      const jurusanId = String(body.jurusan_id || "").trim();
      const tingkat = Number(body.tingkat || 10);
      const gayaParalel: "alpha" | "numeric" =
        body.gaya_paralel === "numeric" ? "numeric" : "alpha";
      const customParalel = String(body.kode_paralel || "")
        .trim()
        .toUpperCase();
      const jumlahTambah = Math.max(
        1,
        Math.min(10, Number(body.jumlah_tambah || 1))
      );

      if (!UUID_REGEX.test(jurusanId) || ![10, 11, 12].includes(tingkat)) {
        return NextResponse.json(
          { error: "Jurusan dan tingkat kelas (X/XI/XII) wajib valid." },
          { status: 400 }
        );
      }

      const { rows: jRows } = await pool.query<{
        id: string;
        sekolah_id: string;
        kode: string;
      }>(
        `SELECT id, sekolah_id, kode FROM public.jurusan WHERE id = $1::uuid LIMIT 1`,
        [jurusanId]
      );
      if (!jRows[0]) {
        return NextResponse.json(
          { error: "Jurusan tidak ditemukan." },
          { status: 404 }
        );
      }

      const { sekolah_id: sekolahId, kode } = jRows[0];

      const { rows: existingRows } = await pool.query<{
        id: string;
        nama_kelas: string;
        kode_paralel: string;
      }>(
        `SELECT id, nama_kelas, COALESCE(kode_paralel, '') AS kode_paralel
         FROM public.kelas
         WHERE jurusan_id = $1::uuid AND tingkat = $2
         ORDER BY kode_paralel ASC, nama_kelas ASC`,
        [jurusanId, tingkat]
      );

      const usedParalels = new Set(
        existingRows
          .map((r) => String(r.kode_paralel || "").trim().toUpperCase())
          .filter(Boolean)
      );

      // Jika sebelumnya hanya ada 1 kelas tunggal (tanpa kode_paralel, mis. "X TKR"),
      // otomatis konversi menjadi kelas paralel pertama ("X TKR A" atau "X TKR 1") agar rapi
      // tanpa menghapus data siswa / wali kelas / jadwal yang sudah ada!
      if (existingRows.length === 1 && !existingRows[0].kode_paralel.trim()) {
        const firstLabel = gayaParalel === "numeric" ? "1" : "A";
        const renamed = formatNamaKelas(tingkat, kode, firstLabel);
        await pool.query(
          `UPDATE public.kelas
           SET nama_kelas = $1, kode_paralel = $2
           WHERE id = $3::uuid`,
          [renamed, firstLabel, existingRows[0].id]
        );
        usedParalels.add(firstLabel);
      }

      const created: any[] = [];

      if (customParalel) {
        if (usedParalels.has(customParalel)) {
          return NextResponse.json(
            {
              error: `Kelas ${formatNamaKelas(tingkat, kode, customParalel)} sudah ada.`,
            },
            { status: 409 }
          );
        }
        const namaKelas = formatNamaKelas(tingkat, kode, customParalel);
        const { rows: ins } = await pool.query(
          `INSERT INTO public.kelas (sekolah_id, nama_kelas, jurusan_id, tingkat, kode_paralel)
           VALUES ($1::uuid, $2, $3::uuid, $4, $5)
           RETURNING id, nama_kelas, tingkat, kode_paralel`,
          [sekolahId, namaKelas, jurusanId, tingkat, customParalel]
        );
        if (ins[0]) created.push(ins[0]);
      } else if (existingRows.length === 0 && jumlahTambah === 1) {
        // Jika tingkat ini belum punya kelas sama sekali dan hanya tambah 1 -> buat kelas tunggal
        const namaKelas = formatNamaKelas(tingkat, kode, "");
        const { rows: ins } = await pool.query(
          `INSERT INTO public.kelas (sekolah_id, nama_kelas, jurusan_id, tingkat, kode_paralel)
           VALUES ($1::uuid, $2, $3::uuid, $4, '')
           RETURNING id, nama_kelas, tingkat, kode_paralel`,
          [sekolahId, namaKelas, jurusanId, tingkat]
        );
        if (ins[0]) created.push(ins[0]);
      } else {
        // Auto-generate label paralel berikutnya (A, B, C... atau 1, 2, 3...)
        const candidates =
          gayaParalel === "numeric"
            ? Array.from({ length: 20 }, (_, i) => String(i + 1))
            : Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

        let added = 0;
        for (const label of candidates) {
          if (added >= jumlahTambah) break;
          if (usedParalels.has(label)) continue;
          const namaKelas = formatNamaKelas(tingkat, kode, label);
          const { rows: ins } = await pool.query(
            `INSERT INTO public.kelas (sekolah_id, nama_kelas, jurusan_id, tingkat, kode_paralel)
             VALUES ($1::uuid, $2, $3::uuid, $4, $5)
             RETURNING id, nama_kelas, tingkat, kode_paralel`,
            [sekolahId, namaKelas, jurusanId, tingkat, label]
          );
          if (ins[0]) {
            created.push(ins[0]);
            usedParalels.add(label);
            added++;
          }
        }
      }

      return NextResponse.json({
        success: true,
        created,
        message: `${created.length} kelas baru berhasil ditambahkan (${created
          .map((c) => c.nama_kelas)
          .join(", ")}).`,
      });
    }

    return NextResponse.json(
      { error: "Aksi tidak dikenali." },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[ADMIN JURUSAN POST ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menambahkan jurusan atau kelas." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();
    const body = await req.json();
    const action = String(body.action || "update_jurusan");

    if (action === "update_jurusan") {
      const id = String(body.id || "").trim();
      const rawKode = String(body.kode || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");
      const namaLengkap = String(body.nama_lengkap || "").trim();

      if (!UUID_REGEX.test(id) || !rawKode) {
        return NextResponse.json(
          { error: "ID dan kode jurusan wajib diisi." },
          { status: 400 }
        );
      }

      const { rows: updated } = await pool.query(
        `UPDATE public.jurusan
         SET kode = $1, nama_lengkap = $2
         WHERE id = $3::uuid
         RETURNING id, kode, nama_lengkap`,
        [rawKode, namaLengkap || rawKode, id]
      );

      if (updated.length === 0) {
        return NextResponse.json(
          { error: "Jurusan tidak ditemukan." },
          { status: 404 }
        );
      }

      // Sinkronkan nama_kelas semua rombel di bawah jurusan ini
      const { rows: childKelas } = await pool.query<{
        id: string;
        tingkat: number;
        kode_paralel: string;
      }>(
        `SELECT id, tingkat, COALESCE(kode_paralel, '') AS kode_paralel
         FROM public.kelas
         WHERE jurusan_id = $1::uuid`,
        [id]
      );

      for (const k of childKelas) {
        const nextName = formatNamaKelas(k.tingkat, rawKode, k.kode_paralel);
        await pool.query(
          `UPDATE public.kelas SET nama_kelas = $1 WHERE id = $2::uuid`,
          [nextName, k.id]
        );
      }

      return NextResponse.json({
        success: true,
        message: `Jurusan ${rawKode} berhasil diperbarui.`,
      });
    }

    if (action === "update_kelas") {
      const kelasId = String(body.kelasId || "").trim();
      if (!UUID_REGEX.test(kelasId)) {
        return NextResponse.json(
          { error: "ID kelas tidak valid." },
          { status: 400 }
        );
      }

      const { rows: kRows } = await pool.query<{
        id: string;
        tingkat: number;
        kode_paralel: string;
        jurusan_kode: string | null;
      }>(
        `SELECT k.id, k.tingkat, COALESCE(k.kode_paralel, '') AS kode_paralel, j.kode AS jurusan_kode
         FROM public.kelas k
         LEFT JOIN public.jurusan j ON j.id = k.jurusan_id
         WHERE k.id = $1::uuid
         LIMIT 1`,
        [kelasId]
      );

      if (!kRows[0]) {
        return NextResponse.json(
          { error: "Kelas tidak ditemukan." },
          { status: 404 }
        );
      }

      const nextParalel =
        body.kode_paralel !== undefined
          ? String(body.kode_paralel || "")
              .trim()
              .toUpperCase()
          : kRows[0].kode_paralel;
      const nextTingkat =
        body.tingkat !== undefined && [10, 11, 12].includes(Number(body.tingkat))
          ? Number(body.tingkat)
          : kRows[0].tingkat;

      const nextName = kRows[0].jurusan_kode
        ? formatNamaKelas(nextTingkat, kRows[0].jurusan_kode, nextParalel)
        : String(body.nama_kelas || "").trim();

      await pool.query(
        `UPDATE public.kelas
         SET tingkat = $1, kode_paralel = $2, nama_kelas = COALESCE(NULLIF($3, ''), nama_kelas)
         WHERE id = $4::uuid`,
        [nextTingkat, nextParalel, nextName, kelasId]
      );

      return NextResponse.json({
        success: true,
        message: `Kelas berhasil diperbarui menjadi ${nextName}.`,
      });
    }

    return NextResponse.json(
      { error: "Aksi PATCH tidak dikenali." },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[ADMIN JURUSAN PATCH ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal memperbarui jurusan atau kelas." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireApiAuth(ADMIN_ROLES);
    if (auth.response) return auth.response;

    await ensureJurusanAndKelasSchema();
    const pool = getDbPool();
    const url = new URL(req.url);
    const jurusanId = url.searchParams.get("jurusanId");
    const kelasId = url.searchParams.get("kelasId");

    if (kelasId && UUID_REGEX.test(kelasId)) {
      const { rows: studentCnt } = await pool.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM public.anggota_kelas WHERE kelas_id = $1::uuid`,
        [kelasId]
      );
      const total = Number(studentCnt[0]?.total || 0);
      if (total > 0) {
        return NextResponse.json(
          {
            error: `Kelas tidak dapat dihapus karena masih memiliki ${total} siswa aktif. Pindahkan siswa terlebih dahulu di menu Data Siswa.`,
          },
          { status: 409 }
        );
      }

      // Bersihkan relasi opsional agar tidak terkena FK constraint saat menghapus kelas kosong
      try {
        await pool.query(`DELETE FROM public.jadwal_kbm WHERE kelas_id = $1::uuid`, [kelasId]);
      } catch {}
      try {
        await pool.query(`UPDATE public.ujian SET kelas_id = NULL WHERE kelas_id = $1::uuid`, [kelasId]);
      } catch {}

      const { rows: deleted } = await pool.query<{
        id: string;
        nama_kelas: string;
        jurusan_id: string | null;
        tingkat: number | null;
      }>(
        `DELETE FROM public.kelas WHERE id = $1::uuid RETURNING id, nama_kelas, jurusan_id, tingkat`,
        [kelasId]
      );
      if (deleted.length === 0) {
        return NextResponse.json(
          { error: "Kelas tidak ditemukan." },
          { status: 404 }
        );
      }

      // Jika tersisa tepat 1 kelas di jurusan & tingkat yang sama dengan label paralel (mis. "A"),
      // rapikan kembali menjadi nama kelas tunggal (mis. "X TKR")
      const del = deleted[0];
      if (del.jurusan_id && del.tingkat) {
        try {
          const { rows: remaining } = await pool.query<{
            id: string;
            kode_paralel: string | null;
            jurusan_kode: string;
          }>(
            `SELECT k.id, k.kode_paralel, j.kode AS jurusan_kode
             FROM public.kelas k
             JOIN public.jurusan j ON j.id = k.jurusan_id
             WHERE k.jurusan_id = $1::uuid AND k.tingkat = $2`,
            [del.jurusan_id, del.tingkat]
          );
          if (remaining.length === 1 && remaining[0].kode_paralel) {
            const singleName = formatNamaKelas(del.tingkat, remaining[0].jurusan_kode, "");
            await pool.query(
              `UPDATE public.kelas SET kode_paralel = '', nama_kelas = $1 WHERE id = $2::uuid`,
              [singleName, remaining[0].id]
            );
          }
        } catch {}
      }

      return NextResponse.json({
        success: true,
        message: `Kelas ${deleted[0].nama_kelas} berhasil dihapus.`,
      });
    }

    if (jurusanId && UUID_REGEX.test(jurusanId)) {
      const { rows: studentCnt } = await pool.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM public.anggota_kelas ak
         JOIN public.kelas k ON k.id = ak.kelas_id
         WHERE k.jurusan_id = $1::uuid`,
        [jurusanId]
      );
      const total = Number(studentCnt[0]?.total || 0);
      if (total > 0) {
        return NextResponse.json(
          {
            error: `Jurusan tidak dapat dihapus karena masih memiliki ${total} siswa terdaftar. Pindahkan siswa terlebih dahulu di menu Data Siswa.`,
          },
          { status: 409 }
        );
      }

      try {
        await pool.query(
          `DELETE FROM public.jadwal_kbm WHERE kelas_id IN (SELECT id FROM public.kelas WHERE jurusan_id = $1::uuid)`,
          [jurusanId]
        );
      } catch {}
      try {
        await pool.query(
          `UPDATE public.ujian SET kelas_id = NULL WHERE kelas_id IN (SELECT id FROM public.kelas WHERE jurusan_id = $1::uuid)`,
          [jurusanId]
        );
      } catch {}

      await pool.query(
        `DELETE FROM public.kelas WHERE jurusan_id = $1::uuid`,
        [jurusanId]
      );
      const { rows: deleted } = await pool.query<{ kode: string }>(
        `DELETE FROM public.jurusan WHERE id = $1::uuid RETURNING kode`,
        [jurusanId]
      );
      if (deleted.length === 0) {
        return NextResponse.json(
          { error: "Jurusan tidak ditemukan." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `Jurusan ${deleted[0].kode} beserta seluruh kelas kosongnya berhasil dihapus.`,
      });
    }

    return NextResponse.json(
      { error: "Parameter jurusanId atau kelasId wajib diisi." },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[ADMIN JURUSAN DELETE ERROR]", err);
    return NextResponse.json(
      { error: err.message || "Gagal menghapus jurusan atau kelas." },
      { status: 500 }
    );
  }
}
