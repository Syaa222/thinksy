"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getDashboardPathForRole,
  isPathAllowedForRole,
  isSafeInternalRedirect,
} from "@/lib/auth/server-guard";

// Helper: tentukan path dashboard berdasarkan peran
function getDashboardPath(peran: string): string {
  return getDashboardPathForRole(peran);
}

export async function loginAction(prevState: any, formData: FormData) {
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  const password = formData.get("password") as string;
  const redirectTarget = (formData.get("redirect") as string)?.trim() || "";

  if (!email || !password) {
    return { error: "Email dan kata sandi wajib diisi." };
  }

  const supabase = await createClient();

  // 1. Periksa status akun di database sebelum login
  const { data: statusData } = await supabase.rpc("check_user_account_status", {
    p_email: email,
  });

  const accountStatus = statusData as {
    exists: boolean;
    has_profile: boolean;
    user_id: string | null;
    nama_lengkap: string | null;
    peran: string | null;
    foto_url: string | null;
  } | null;

  // Jika user dideteksi belum memiliki akun di sistem
  if (!accountStatus?.exists) {
    return {
      error: "Akun belum terdaftar. Anda belum memiliki akun, silakan mendaftar terlebih dahulu untuk melengkapi profil data diri Anda.",
      notRegistered: true,
      email,
    };
  }

  // Jika akun auth ada namun profil belum terbentuk
  if (accountStatus.exists && !accountStatus.has_profile) {
    return {
      error: "Data profil akun Anda belum lengkap. Silakan lakukan pendaftaran untuk melengkapi data profil resmi Anda.",
      incompleteProfile: true,
      email,
    };
  }

  // 2. Lakukan login dengan kata sandi
  const { data: authData, error: authError } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (authError) {
    return {
      error: "Kata sandi yang Anda masukkan salah. Silakan periksa kembali.",
      email,
    };
  }

  if (!authData.user) {
    return { error: "Gagal mendapatkan data akun. Silakan coba lagi." };
  }

  const userId = authData.user.id;
  const resolvedPeran = accountStatus.peran || "siswa";

  // Set cookie peran terisolasi dengan user ID
  const cookieStore = await cookies();
  cookieStore.set("user_role", `${userId}:${resolvedPeran}`, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24, // 24 jam
    path: "/",
  });

  const finalTarget =
    isSafeInternalRedirect(redirectTarget) &&
    isPathAllowedForRole(redirectTarget.split("?")[0], resolvedPeran)
      ? redirectTarget
      : getDashboardPath(resolvedPeran);

  redirect(finalTarget);
}

export async function registerAction(prevState: any, formData: FormData) {
  const namaLengkap = (formData.get("nama_lengkap") as string)?.trim() || "";
  const email = (formData.get("email") as string)?.trim().toLowerCase() || "";
  const password = (formData.get("password") as string) || "";
  const jenisKelamin = (formData.get("jenis_kelamin") as string)?.trim() || "Laki-laki";
  const noWa = (formData.get("no_wa") as string)?.trim() || "";
  const tempatLahir = (formData.get("tempat_lahir") as string)?.trim() || "";
  const tanggalLahir = (formData.get("tanggal_lahir") as string)?.trim() || "";
  const inputKelasId = (formData.get("kelas_id") as string)?.trim() || "";
  const inputNamaKelas = (formData.get("nama_kelas") as string)?.trim() || "";
  const nisn = (formData.get("nisn") as string)?.trim() || "";
  const nis = nisn ? nisn.slice(-6) : "260481";
  
  // Tentukan foto profil default berdasarkan jenis kelamin jika foto belum disetel khusus
  const defaultFotoByGender =
    jenisKelamin === "Perempuan"
      ? "/images/pasfoto-siswi-1.jpg"
      : "/images/pasfoto-siswa-1.jpg";
  const fotoUrl = (formData.get("foto_url") as string)?.trim() || defaultFotoByGender;
  const inputSekolahId = (formData.get("sekolah_id") as string)?.trim() || "";
  const inputAsalSekolah = (formData.get("asal_sekolah") as string)?.trim() || "";

  if (!namaLengkap || !email || !password) {
    return { error: "Nama lengkap, email, dan kata sandi wajib diisi." };
  }

  if (namaLengkap.length < 3) {
    return { error: "Nama lengkap minimal 3 karakter." };
  }

  if (password.length < 8) {
    return { error: "Kata sandi minimal 8 karakter." };
  }

  // Validasi dan resolusi Asal Sekolah & Kelas terhadap tabel `sekolah` & `kelas`
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let resolvedSekolah: { id: string; nama: string } | null = null;
  let resolvedKelas: { id: string; nama_kelas: string; sekolah_id: string } | null = null;

  try {
    const pool = getDbPool();
    if (uuidRegex.test(inputSekolahId)) {
      const sRes = await pool.query(
        "SELECT id, nama FROM sekolah WHERE id = $1 LIMIT 1",
        [inputSekolahId]
      );
      if (sRes.rows[0]) resolvedSekolah = sRes.rows[0];
    } else if (inputAsalSekolah) {
      const sRes = await pool.query(
        "SELECT id, nama FROM sekolah WHERE lower(nama) = lower($1) LIMIT 1",
        [inputAsalSekolah]
      );
      if (sRes.rows[0]) resolvedSekolah = sRes.rows[0];
    }

    if (resolvedSekolah) {
      if (uuidRegex.test(inputKelasId)) {
        const kRes = await pool.query(
          "SELECT id, nama_kelas, sekolah_id FROM kelas WHERE id = $1 AND sekolah_id = $2 LIMIT 1",
          [inputKelasId, resolvedSekolah.id]
        );
        if (kRes.rows[0]) resolvedKelas = kRes.rows[0];
      } else if (inputNamaKelas) {
        const kRes = await pool.query(
          "SELECT id, nama_kelas, sekolah_id FROM kelas WHERE sekolah_id = $1 AND lower(nama_kelas) = lower($2) LIMIT 1",
          [resolvedSekolah.id, inputNamaKelas]
        );
        if (kRes.rows[0]) resolvedKelas = kRes.rows[0];
      }
    }
  } catch {
    const adminDb = createAdminClient();
    if (uuidRegex.test(inputSekolahId)) {
      const { data } = await adminDb
        .from("sekolah")
        .select("id, nama")
        .eq("id", inputSekolahId)
        .maybeSingle();
      if (data) resolvedSekolah = data;
    } else if (inputAsalSekolah) {
      const { data } = await adminDb
        .from("sekolah")
        .select("id, nama")
        .ilike("nama", inputAsalSekolah)
        .limit(1)
        .maybeSingle();
      if (data) resolvedSekolah = data;
    }

    if (resolvedSekolah) {
      if (uuidRegex.test(inputKelasId)) {
        const { data } = await adminDb
          .from("kelas")
          .select("id, nama_kelas, sekolah_id")
          .eq("id", inputKelasId)
          .eq("sekolah_id", resolvedSekolah.id)
          .maybeSingle();
        if (data) resolvedKelas = data;
      } else if (inputNamaKelas) {
        const { data } = await adminDb
          .from("kelas")
          .select("id, nama_kelas, sekolah_id")
          .eq("sekolah_id", resolvedSekolah.id)
          .ilike("nama_kelas", inputNamaKelas)
          .limit(1)
          .maybeSingle();
        if (data) resolvedKelas = data;
      }
    }
  }

  if (!resolvedSekolah) {
    return {
      error: "Asal Sekolah belum dipilih atau tidak ditemukan di database. Silakan pilih dari rekomendasi yang tersedia.",
    };
  }

  if (!resolvedKelas) {
    return {
      error: "Kelas / Jurusan belum dipilih atau tidak sesuai dengan sekolah tersebut. Silakan pilih tingkat dan jurusan yang tersedia.",
    };
  }

  const asalSekolah = resolvedSekolah.nama;
  const namaKelas = resolvedKelas.nama_kelas;

  const supabase = await createClient();

  // 1. Cek apakah user dideteksi sudah memiliki akun dan profil (1 akun hanya untuk 1 pengguna)
  const { data: statusData } = await supabase.rpc("check_user_account_status", {
    p_email: email,
  });

  const accountStatus = statusData as {
    exists: boolean;
    has_profile: boolean;
    user_id: string | null;
  } | null;

  if (accountStatus?.exists && accountStatus?.has_profile) {
    return {
      error: "Email ini sudah terdaftar dan sudah memiliki profil. 1 akun hanya dapat digunakan oleh 1 pengguna. Silakan masuk melalui jalur login.",
      alreadyRegistered: true,
      email,
    };
  }

  // Jika akun auth pernah terbentuk sementara (misal saat mencoba login Google/GitHub) tapi belum punya profil,
  // bersihkan user auth tersebut terlebih dahulu agar pendaftaran resmi dengan sandi berjalan mulus.
  if (accountStatus?.exists && !accountStatus?.has_profile) {
    try {
      await supabase.rpc("delete_orphan_auth_user", { p_email: email });
      console.log(`[REGISTER] Berhasil membersihkan user auth sementara (${email}) via RPC sebelum signUp.`);
    } catch (cleanErr: any) {
      console.warn("[REGISTER] Peringatan saat membersihkan user auth sementara:", cleanErr?.message);
    }
  }

  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        nama_lengkap: namaLengkap,
        peran: "siswa",
        asal_sekolah: asalSekolah,
        jenis_kelamin: jenisKelamin,
        no_wa: noWa,
        tempat_lahir: tempatLahir,
        tanggal_lahir: tanggalLahir,
        nama_kelas: namaKelas,
        nisn: nisn,
        nis: nis,
        foto_url: fotoUrl.startsWith("data:") ? defaultFotoByGender : fotoUrl,
      },
    },
  });

  if (authError) {
    console.error("[REGISTER ERROR]", {
      message: authError.message,
      status: authError.status,
    });

    const msg = authError.message.toLowerCase();

    if (msg.includes("already registered") || msg.includes("user already registered")) {
      return {
        error: "Email ini sudah terdaftar dan sudah memiliki profil. 1 akun hanya dapat digunakan oleh 1 pengguna. Silakan masuk melalui jalur login.",
        alreadyRegistered: true,
        email,
      };
    }
    if (msg.includes("email") && (msg.includes("invalid") || msg.includes("not valid"))) {
      return { error: "Format email tidak valid. Gunakan email yang benar (contoh: nama@gmail.com)." };
    }
    if (msg.includes("password") && msg.includes("weak")) {
      return { error: "Kata sandi terlalu lemah. Gunakan kombinasi huruf, angka, dan simbol." };
    }
    if (msg.includes("signup") && msg.includes("disabled")) {
      return { error: "Pendaftaran akun saat ini dinonaktifkan. Hubungi administrator." };
    }
    if (msg.includes("rate limit") || msg.includes("too many")) {
      return { error: "Terlalu banyak percobaan. Silakan tunggu beberapa menit lalu coba lagi." };
    }
    if (msg.includes("database") || msg.includes("relation") || msg.includes("does not exist")) {
      return { error: "Database belum siap. Pastikan schema.sql sudah dijalankan di Supabase SQL Editor." };
    }

    return { error: `Gagal mendaftar: ${authError.message}` };
  }

  if (!authData.user) {
    return { error: "Gagal membuat akun. Silakan coba lagi." };
  }

  // Cek apakah email sudah terdaftar sebelumnya
  if (authData.user.identities && authData.user.identities.length === 0) {
    const { data: checkAgain } = await supabase.rpc("check_user_account_status", {
      p_email: email,
    });
    const doubleCheck = checkAgain as { exists: boolean; has_profile: boolean } | null;

    if (doubleCheck?.exists && !doubleCheck?.has_profile) {
      console.log(`[REGISTER] User ${email} terdeteksi di auth.users tanpa profil, menghapus dan mencoba mendaftar ulang...`);
      await supabase.rpc("delete_orphan_auth_user", { p_email: email });
      const retrySignUp = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nama_lengkap: namaLengkap,
            peran: "siswa",
            asal_sekolah: asalSekolah,
            jenis_kelamin: jenisKelamin,
            no_wa: noWa,
            tempat_lahir: tempatLahir,
            tanggal_lahir: tanggalLahir,
            nama_kelas: namaKelas,
            nisn: nisn,
            nis: nis,
            foto_url: fotoUrl.startsWith("data:") ? defaultFotoByGender : fotoUrl,
          },
        },
      });

      if (retrySignUp.data?.user && (!retrySignUp.data.user.identities || retrySignUp.data.user.identities.length > 0)) {
        authData.user = retrySignUp.data.user;
        authData.session = retrySignUp.data.session;
      } else {
        return {
          error: "Terjadi sinkronisasi data akun. Silakan klik tombol 'Selesaikan & Masuk Dashboard' sekali lagi.",
          email,
        };
      }
    } else {
      return {
        error: "Email ini sudah terdaftar dan sudah memiliki profil. 1 akun hanya dapat digunakan oleh 1 pengguna. Silakan masuk melalui jalur login.",
        alreadyRegistered: true,
        email,
      };
    }
  }

  const emailNormalized = email.toLowerCase().trim();
  let peranBaru = "siswa";
  let sekolahId: string | null = resolvedSekolah.id;

  // Cek apakah ada undangan untuk email pendaftar ini
  const { data: undangan } = await supabase
    .from("undangan")
    .select("id, peran, sekolah_id")
    .eq("email", emailNormalized)
    .eq("digunakan", false)
    .gt("kadaluarsa_pada", new Date().toISOString())
    .order("dibuat_pada", { ascending: false })
    .limit(1)
    .single();

  if (undangan) {
    peranBaru = undangan.peran;
    if (undangan.sekolah_id) {
      sekolahId = undangan.sekolah_id;
    }
    await supabase
      .from("undangan")
      .update({ digunakan: true })
      .eq("id", undangan.id);
  }

  // Lengkapi profil pengguna dan koneksi kelas menggunakan RPC dengan SECURITY DEFINER
  try {
    const { data: rpcResult, error: rpcError } = await supabase.rpc(
      "complete_student_registration",
      {
        p_user_id: authData.user.id,
        p_nama_lengkap: namaLengkap,
        p_peran: peranBaru,
        p_sekolah_id: sekolahId,
        p_nisn: nisn || null,
        p_nis: nis || null,
        p_foto_url: fotoUrl || null,
        p_jenis_kelamin: jenisKelamin,
        p_tempat_lahir: tempatLahir || null,
        p_tanggal_lahir: tanggalLahir || null,
        p_no_wa: noWa || null,
        p_nama_kelas: namaKelas || null,
      }
    );

    if (rpcError || (rpcResult && rpcResult.success === false)) {
      console.warn("[REGISTER] RPC complete_student_registration notice:", rpcError?.message || rpcResult?.error);
      // Fallback langsung ke upsert profil
      await supabase.from("profil").upsert({
        id: authData.user.id,
        nama_lengkap: namaLengkap,
        peran: peranBaru,
        sekolah_id: sekolahId,
        nisn: nisn || null,
        nis: nis || null,
        foto_url: fotoUrl || null,
        jenis_kelamin: jenisKelamin,
        tempat_lahir: tempatLahir || null,
        tanggal_lahir: tanggalLahir || null,
        no_wa: noWa || null,
        jurusan: "Fase D (Kurikulum Merdeka)",
        tahun_ajaran: "2026/2027",
      });
    }

    // Pastikan siswa tertaut persis ke kelas_id terpilih pada tabel anggota_kelas
    try {
      const pool = getDbPool();
      await pool.query(
        `INSERT INTO anggota_kelas (kelas_id, siswa_id)
         VALUES ($1, $2)
         ON CONFLICT (kelas_id, siswa_id) DO NOTHING`,
        [resolvedKelas.id, authData.user.id]
      );
    } catch {
      const adminDb = createAdminClient();
      await adminDb
        .from("anggota_kelas")
        .upsert(
          { kelas_id: resolvedKelas.id, siswa_id: authData.user.id },
          { onConflict: "kelas_id,siswa_id" }
        );
    }
  } catch (err) {
    console.error("[REGISTER] Exception saat menyimpan profil:", err);
  }

  // Jika session langsung aktif atau auto sign-in, simpan cookie peran dan arahkan ke dashboard sesuai role
  const targetDashboard = getDashboardPath(peranBaru);
  let hasActiveSession = Boolean(authData.session);

  if (authData.session) {
    const cookieStore = await cookies();
    cookieStore.set("user_role", `${authData.user.id}:${peranBaru}`, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // 24 jam
      path: "/",
    });
  } else {
    // Coba auto sign-in jika session belum langsung terbentuk
    try {
      const { data: signInData } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInData?.session) {
        hasActiveSession = true;
        const cookieStore = await cookies();
        cookieStore.set("user_role", `${signInData.user.id}:${peranBaru}`, {
          httpOnly: true,
          sameSite: "lax",
          maxAge: 60 * 60 * 24,
          path: "/",
        });
      }
    } catch {
      // Abaikan jika signInWithPassword gagal karena email confirmation
    }
  }

  const resolvedRedirectUrl = hasActiveSession
    ? targetDashboard
    : `/masuk?registered=1&email=${encodeURIComponent(emailNormalized)}`;

  return {
    success: true,
    hasActiveSession,
    peran: peranBaru,
    redirectUrl: resolvedRedirectUrl,
    user: {
      id: authData.user.id,
      nama_lengkap: namaLengkap,
      nama_kelas: namaKelas,
      nisn: nisn,
      foto_url: fotoUrl,
    },
    message: hasActiveSession
      ? "Pendaftaran berhasil! Akun Anda telah aktif. Mengalihkan ke dashboard..."
      : "Pendaftaran berhasil! Silakan masuk dengan akun yang baru Anda daftarkan.",
  };
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  // Hapus cookie peran saat logout
  const cookieStore = await cookies();
  cookieStore.delete("user_role");

  redirect("/masuk");
}
