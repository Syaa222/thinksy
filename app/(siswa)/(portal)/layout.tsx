import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDbPool } from "@/lib/db";
import { parseTingkatFromNamaKelas } from "@/lib/jurusan-kelas-utils";
import { getDashboardPathForRole, isStaffRole } from "@/lib/auth/server-guard";
import { getStudentJoinedClassesFromDb } from "@/lib/guru-mapel-db";
import {
  SekolahData,
  ClassroomCardItem,
  deduplicateClasses,
} from "@/app/(siswa)/dashboard/types";
import StudentAppShell, {
  StudentShellUserProfile,
} from "@/components/siswa/StudentAppShell";

export default async function SiswaPortalPersistentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/masuk");
  }

  const { data: authProfil } = await adminSupabase
    .from("profil")
    .select("id, peran")
    .eq("id", user.id)
    .maybeSingle();

  if (!authProfil) {
    redirect("/masuk?error=belum_terdaftar");
  }

  if (isStaffRole(authProfil.peran)) {
    redirect(getDashboardPathForRole(authProfil.peran));
  }

  const { data: profil } = await supabase
    .from("profil")
    .select(
      "id, nama_lengkap, peran, poin, streak, sekolah_id, nisn, nis, jurusan, tahun_ajaran, foto_url, jenis_kelamin, tempat_lahir, tanggal_lahir"
    )
    .eq("id", user.id)
    .maybeSingle();

  let sekolahData: SekolahData | null = null;
  if (profil?.sekolah_id) {
    const { data: sek } = await supabase
      .from("sekolah")
      .select(
        "id, nama, motto, deskripsi, bg_image_url, links, alamat, npsn, jam_masuk, jam_terlambat, jam_tutup"
      )
      .eq("id", profil.sekolah_id)
      .maybeSingle();

    if (sek) {
      let parsedLinks = [];
      if (typeof sek.links === "string") {
        try {
          parsedLinks = JSON.parse(sek.links);
        } catch {}
      } else if (Array.isArray(sek.links)) {
        parsedLinks = sek.links;
      }

      sekolahData = {
        id: sek.id,
        nama: sek.nama,
        motto: sek.motto,
        deskripsi: sek.deskripsi,
        bg_image_url: sek.bg_image_url,
        links: parsedLinks,
        alamat: sek.alamat,
        npsn: sek.npsn,
        jam_masuk: sek.jam_masuk || "07:00:00",
        jam_terlambat: sek.jam_terlambat || "07:15:00",
        jam_tutup: sek.jam_tutup || "08:00:00",
      };
    }
  }

  if (!sekolahData) {
    sekolahData = {
      id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      nama: "SMK Muhammadiyah 1",
      npsn: "20401318",
      alamat:
        "Jl. Pakem - Turi No.23, Area Sawah, Pakembinangun, Kec. Pakem, Kab. Sleman, D.I. Yogyakarta 55582",
      motto: "Pusat Keunggulan & Pesantren Vokasi • Bahagia Bersama",
      deskripsi:
        "SMK Muhammadiyah 1 merupakan Sekolah Pusat Keunggulan dan Pesantren Vokasi yang berkomitmen mencetak generasi muda berakhlak mulia, terampil, mandiri, dan menguasai keahlian industri masa depan.",
      bg_image_url: "/images/smk-muh-pakem-gedung.jpg",
      links: [
        {
          label: "Website Resmi",
          url: "https://smkmuhpakem.sch.id",
          icon: "Globe",
        },
        {
          label: "Portal PPDB",
          url: "https://smkmuhpakem.sch.id/ppdb/",
          icon: "ExternalLink",
        },
        {
          label: "Instagram",
          url: "https://www.instagram.com/smkmuhpakem/?hl=id",
          icon: "Instagram",
        },
      ],
      jam_masuk: "07:00:00",
      jam_terlambat: "07:15:00",
      jam_tutup: "08:00:00",
    };
  }

  // Presensi hari ini (Asia/Jakarta)
  const todayWIB = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const { data: presensiToday } = await supabase
    .from("presensi")
    .select("waktu_masuk, status")
    .eq("siswa_id", user.id)
    .eq("tanggal", todayWIB)
    .maybeSingle();

  let isCheckedIn = false;
  let checkInTime: string | null = null;
  let checkInStatus: string | null = null;

  if (presensiToday) {
    isCheckedIn = true;
    checkInTime = new Date(presensiToday.waktu_masuk).toLocaleTimeString(
      "id-ID",
      {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      }
    );
    checkInStatus = presensiToday.status || "Hadir (Tepat Waktu)";
  }

  // Ambil jurusan siswa & wali kelas yang diatur oleh Admin dari tabel anggota_kelas -> kelas -> profil
  let userTingkatKelas = 10;
  let userKelasId: string | null = null;
  let userNamaKelas = "";
  let waliKelasNama: string | null = null;

  try {
    const pool = getDbPool();
    const { rows: kelasRows } = await pool.query(
      `SELECT k.id AS kelas_id, k.nama_kelas, wali.nama_lengkap AS wali_kelas_nama
       FROM public.anggota_kelas ak
       JOIN public.kelas k ON k.id = ak.kelas_id
       LEFT JOIN public.profil wali ON wali.id = k.wali_kelas_id
       WHERE ak.siswa_id = $1::uuid
       ORDER BY ak.dibuat_pada DESC
       LIMIT 1`,
      [user.id]
    );
    if (kelasRows[0]) {
      userKelasId = kelasRows[0].kelas_id ? String(kelasRows[0].kelas_id) : null;
      userNamaKelas = kelasRows[0].nama_kelas ? String(kelasRows[0].nama_kelas) : "";
      waliKelasNama = kelasRows[0].wali_kelas_nama ? String(kelasRows[0].wali_kelas_nama) : null;
    }
  } catch {
    const { data: memberKelas } = await adminSupabase
      .from("anggota_kelas")
      .select("kelas ( id, nama_kelas, wali_kelas_id )")
      .eq("siswa_id", user.id)
      .maybeSingle();

    if (memberKelas?.kelas) {
      const kObj = Array.isArray(memberKelas.kelas)
        ? memberKelas.kelas[0]
        : memberKelas.kelas;
      userKelasId = (kObj as any)?.id || null;
      userNamaKelas = (kObj as any)?.nama_kelas || "";
      const waliId = (kObj as any)?.wali_kelas_id;
      if (waliId) {
        const { data: waliProfil } = await adminSupabase
          .from("profil")
          .select("nama_lengkap")
          .eq("id", waliId)
          .maybeSingle();
        if (waliProfil?.nama_lengkap) {
          waliKelasNama = String(waliProfil.nama_lengkap);
        }
      }
    }
  }

  if (userNamaKelas) {
    userTingkatKelas = parseTingkatFromNamaKelas(userNamaKelas);
  }

  const userJenisKelamin =
    profil?.jenis_kelamin ||
    (user.user_metadata?.jenis_kelamin as string) ||
    "Laki-laki";
  const tempatLahir =
    profil?.tempat_lahir ||
    (user.user_metadata?.tempat_lahir as string) ||
    "Gunungkidul";
  const tglLahir =
    profil?.tanggal_lahir ||
    (user.user_metadata?.tanggal_lahir as string) ||
    "12 Agustus 2010";
  const defaultFotoByGender =
    userJenisKelamin === "Perempuan"
      ? "/images/pasfoto-siswi-1.jpg"
      : "/images/pasfoto-siswa-1.jpg";

  const shellUserProfile: StudentShellUserProfile = {
    id: user.id,
    nama_lengkap:
      profil?.nama_lengkap ||
      (user.user_metadata?.nama_lengkap as string) ||
      user.email?.split("@")[0] ||
      "Siswa Thinksy",
    email: user.email || "siswa@sekolah.sch.id",
    peran: profil?.peran || "siswa",
    poin: profil?.poin ?? 0,
    streak: profil?.streak ?? 0,
    isCheckedIn,
    checkInTime,
    checkInStatus,
    tingkat_kelas: userTingkatKelas,
    kelas_id: userKelasId,
    nama_kelas: userNamaKelas,
    wali_kelas_nama: waliKelasNama,
    nisn: profil?.nisn || (user.user_metadata?.nisn as string) || "0089247182",
    nis: profil?.nis || (user.user_metadata?.nis as string) || "260481",
    jurusan: userNamaKelas || profil?.jurusan || "",
    tahun_ajaran: profil?.tahun_ajaran || "2026/2027",
    foto_url:
      profil?.foto_url ||
      (user.user_metadata?.foto_url as string) ||
      defaultFotoByGender,
    jenis_kelamin: userJenisKelamin,
    tempat_tgl_lahir: `${tempatLahir}, ${tglLahir}`,
  };

  let classesData: ClassroomCardItem[] = [];
  try {
    const dbJoinedClasses = await getStudentJoinedClassesFromDb(user.id);
    classesData = deduplicateClasses(dbJoinedClasses as ClassroomCardItem[]);
  } catch (err) {
    console.warn("[STUDENT SHELL SSR CLASSES ERROR]", err);
  }

  return (
    <StudentAppShell
      userProfile={shellUserProfile}
      sekolahData={sekolahData}
      initialClasses={classesData}
    >
      {children}
    </StudentAppShell>
  );
}
