"use client";

import { useState, useRef, useTransition, Suspense, useEffect, useCallback } from "react";
import { registerAction } from "../actions";
import RealtimeAutocompleteInput, {
  AutocompleteOption,
} from "@/components/auth/RealtimeAutocompleteInput";
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  School,
  BookOpen,
  MapPin,
  Calendar,
  CreditCard,
  Camera,
  Upload,
  ArrowLeft,
  Check,
  Phone,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  saveStoredStudentProfile,
  saveStoredStudentPhoto,
  DEFAULT_STUDENT_PHOTO,
  FEMALE_STUDENT_PHOTO,
} from "@/lib/student-settings";

// Opsi Preset Foto Siswa
const PRESET_AVATARS = [
  {
    id: "siswa-1",
    label: "Siswa Putra",
    sublabel: "Seragam Resmi",
    gender: "Laki-laki",
    src: DEFAULT_STUDENT_PHOTO,
  },
  {
    id: "siswi-1",
    label: "Siswi Putri",
    sublabel: "Hijab Rapi",
    gender: "Perempuan",
    src: FEMALE_STUDENT_PHOTO,
  },
  {
    id: "avatar-ai",
    label: "Avatar Netral",
    sublabel: "Alternatif",
    gender: "Netral",
    src: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80",
  },
];

const INPUT_BASE_CLASS =
  "w-full pl-10 pr-4 py-2.5 sm:py-3 bg-slate-50/60 hover:bg-slate-50 border border-slate-200 focus:border-[#0B1A2E] focus:bg-white rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none transition-colors";

/**
 * Deteksi gender awal untuk menyesuaikan preset pasfoto default sebelum user memilih manual.
 */
function detectGenderFromName(name: string): "Perempuan" | "Laki-laki" | null {
  const n = name.toLowerCase().trim();
  if (!n || n.length < 2) return null;

  const femaleKeywords = [
    "siti", "putri", "dewi", "ayu", "nur", "nurul", "rahma", "rahmawati", "annisa",
    "nisa", "sarah", "nadela", "rina", "wati", "laras", "aulia", "fitri", "fitria",
    "indah", "dwi", "lestari", "nia", "mega", "nadia", "tasya", "bella", "bunga",
    "zahra", "nayla", "salsa", "salsabila", "kartika", "anggun", "mutia", "intan",
    "rani", "amalia", "widya", "retno", "safitri", "tiara", "cantika", "hanifah",
    "nanoka", "heffa", "agneisca", "alyssa", "khansa", "salma", "syifa", "nabila",
  ];

  const maleKeywords = [
    "ahmad", "muhammad", "budi", "santoso", "fauzi", "zafa", "kuncoro", "dimas",
    "bayu", "pratama", "rizky", "reza", "dani", "adi", "aditya", "agus", "wahyu",
    "fajar", "ilham", "arif", "yoga", "rendi", "hendra", "joko", "anton", "ferdi",
    "alif", "bilal", "daffa", "raka", "bagus", "gilang", "arya", "hafiz", "kevin",
    "aldo", "doni", "eko", "putra", "raditya", "rafli", "zidan", "syahrul",
  ];

  const words = n.split(/\s+/);
  for (const word of words) {
    if (femaleKeywords.includes(word)) return "Perempuan";
    if (maleKeywords.includes(word)) return "Laki-laki";
  }

  for (const kw of femaleKeywords) {
    if (n.includes(kw)) return "Perempuan";
  }
  for (const kw of maleKeywords) {
    if (n.includes(kw)) return "Laki-laki";
  }

  return null;
}

function DaftarFormContent() {
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const isFromOAuthUnregistered = searchParams.get("error") === "unregistered_oauth";

  const queryNama = searchParams.get("nama") || "";
  const queryEmail = searchParams.get("email") || "";
  const initialGender = queryNama ? detectGenderFromName(queryNama) : null;

  // Step state: 1 = Form Pendaftaran, 2 = Pasfoto Profil
  const [step, setStep] = useState<1 | 2>(1);

  // Form Fields State
  const [namaLengkap, setNamaLengkap] = useState(queryNama);
  const [jenisKelamin, setJenisKelamin] = useState<"Laki-laki" | "Perempuan">(
    initialGender || "Laki-laki"
  );
  const [isGenderManual, setIsGenderManual] = useState(false);

  const [tempatLahir, setTempatLahir] = useState("");
  const [tanggalLahir, setTanggalLahir] = useState("");
  const [noWa, setNoWa] = useState("");
  const [asalSekolah, setAsalSekolah] = useState("");
  const [selectedSekolahId, setSelectedSekolahId] = useState("");
  const [sekolahOptions, setSekolahOptions] = useState<AutocompleteOption[]>([]);
  const [isLoadingSekolah, setIsLoadingSekolah] = useState(false);

  const [selectedTingkat, setSelectedTingkat] = useState<10 | 11 | 12>(10);
  const [namaKelas, setNamaKelas] = useState("");
  const [selectedKelasId, setSelectedKelasId] = useState("");
  const [kelasOptions, setKelasOptions] = useState<AutocompleteOption[]>([]);
  const [isLoadingKelas, setIsLoadingKelas] = useState(false);
  const [nisn, setNisn] = useState("");
  const [email, setEmail] = useState(queryEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Foto Profil State
  const [selectedPhoto, setSelectedPhoto] = useState<string>(
    initialGender === "Perempuan" ? FEMALE_STUDENT_PHOTO : DEFAULT_STUDENT_PHOTO
  );
  const [hasCustomPhotoSelected, setHasCustomPhotoSelected] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Status Akun & Validasi Email Unik
  const [isCheckingAccount, setIsCheckingAccount] = useState(false);
  const [alreadyRegisteredUser, setAlreadyRegisteredUser] = useState<string | null>(null);

  // UI helpers
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitPhase, setSubmitPhase] = useState<"idle" | "saving" | "redirecting">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showOAuthToast, setShowOAuthToast] = useState(isFromOAuthUnregistered);

  useEffect(() => {
    if (!showOAuthToast) return;
    const timer = setTimeout(() => {
      setShowOAuthToast(false);
    }, 6000);
    return () => clearTimeout(timer);
  }, [showOAuthToast]);

  // Handler nama lengkap berubah -> penyesuaian diam-diam preset pasfoto sesuai nama
  const handleNameChange = (val: string) => {
    setNamaLengkap(val);
    setErrorMessage(null);

    if (!isGenderManual) {
      const detected = detectGenderFromName(val);
      if (detected) {
        setJenisKelamin(detected);
        if (!hasCustomPhotoSelected) {
          setSelectedPhoto(detected === "Perempuan" ? FEMALE_STUDENT_PHOTO : DEFAULT_STUDENT_PHOTO);
        }
      }
    }
  };

  // Handler pilih jenis kelamin manual
  const handleGenderSelect = (gender: "Laki-laki" | "Perempuan") => {
    setIsGenderManual(true);
    setJenisKelamin(gender);
    setErrorMessage(null);

    if (!hasCustomPhotoSelected) {
      setSelectedPhoto(gender === "Perempuan" ? FEMALE_STUDENT_PHOTO : DEFAULT_STUDENT_PHOTO);
    }
  };

  // Periksa apakah email sudah terdaftar di sistem
  const checkEmailAccountStatus = async (emailToCheck: string): Promise<boolean> => {
    const cleanEmail = emailToCheck.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) return false;

    setIsCheckingAccount(true);
    try {
      const res = await fetch("/api/auth/check-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.exists && data.hasProfile) {
          setAlreadyRegisteredUser(cleanEmail);
          setErrorMessage(
            "Email ini sudah terdaftar dan sudah memiliki profil. Silakan masuk melalui halaman login."
          );
          return true;
        }
      }
      setAlreadyRegisteredUser(null);
      return false;
    } catch {
      return false;
    } finally {
      setIsCheckingAccount(false);
    }
  };

  // Fetch rekomendasi sekolah secara realtime dari tabel `sekolah`
  const fetchSekolahRecommendations = useCallback(async (queryText: string) => {
    setIsLoadingSekolah(true);
    try {
      const params = new URLSearchParams({
        type: "sekolah",
        q: queryText.trim(),
      });
      const res = await fetch(`/api/auth/referensi?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const mapped: AutocompleteOption[] = (data.sekolah || []).map((s: any) => ({
          id: s.id,
          label: s.nama,
          badge: s.npsn ? `NPSN ${s.npsn}` : null,
          sublabel: s.alamat || null,
          meta: s,
        }));
        setSekolahOptions(mapped);

        const qNorm = queryText.trim().toLowerCase();
        if (qNorm) {
          const exact = mapped.find((opt) => opt.label.toLowerCase() === qNorm);
          if (exact) {
            setSelectedSekolahId(exact.id);
          }
        }
      }
    } catch {
      // Abaikan error sementara jaringan
    } finally {
      setIsLoadingSekolah(false);
    }
  }, []);

  // Fetch rekomendasi kelas secara realtime dari tabel `kelas` (terfilter sekolah & tingkat)
  const fetchKelasRecommendations = useCallback(
    async (queryText: string, sekolahIdFilter?: string, tingkatFilter?: number) => {
      setIsLoadingKelas(true);
      try {
        const params = new URLSearchParams({
          type: "kelas",
          q: queryText.trim(),
        });
        if (sekolahIdFilter) {
          params.set("sekolahId", sekolahIdFilter);
        }
        if (tingkatFilter && [10, 11, 12].includes(tingkatFilter)) {
          params.set("tingkat", String(tingkatFilter));
        }
        const res = await fetch(`/api/auth/referensi?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          const mapped: AutocompleteOption[] = (data.kelas || []).map((k: any) => ({
            id: k.id,
            label: k.nama_kelas,
            badge: k.jurusan_kode || null,
            sublabel:
              k.jurusan_nama && k.jurusan_nama !== k.jurusan_kode
                ? k.jurusan_nama
                : !sekolahIdFilter && k.sekolah_nama
                ? k.sekolah_nama
                : null,
            meta: k,
          }));
          setKelasOptions(mapped);

          const qNorm = queryText.trim().toLowerCase();
          if (qNorm) {
            const exact = mapped.find((opt) => opt.label.toLowerCase() === qNorm);
            if (exact) {
              setSelectedKelasId(exact.id);
            }
          }
        }
      } catch {
        // Abaikan error sementara jaringan
      } finally {
        setIsLoadingKelas(false);
      }
    },
    []
  );

  // Debounced realtime query untuk input Asal Sekolah
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSekolahRecommendations(asalSekolah);
    }, 180);
    return () => clearTimeout(timer);
  }, [asalSekolah, fetchSekolahRecommendations]);

  // Debounced realtime query untuk input Kelas (terfilter sekolah & tingkat)
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchKelasRecommendations(namaKelas, selectedSekolahId, selectedTingkat);
    }, 180);
    return () => clearTimeout(timer);
  }, [namaKelas, selectedSekolahId, selectedTingkat, fetchKelasRecommendations]);

  // Handler validasi Step 1 dan lanjut ke Step 2
  const handleProceedToPhotoStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!namaLengkap.trim() || namaLengkap.trim().length < 3) {
      setErrorMessage("Nama lengkap minimal 3 karakter.");
      return;
    }

    const exactSekolah =
      sekolahOptions.find((s) => s.id === selectedSekolahId) ||
      sekolahOptions.find(
        (s) => s.label.toLowerCase() === asalSekolah.trim().toLowerCase()
      );
    if (!exactSekolah) {
      setErrorMessage("Silakan pilih Asal Sekolah dari daftar yang tersedia.");
      return;
    }
    if (selectedSekolahId !== exactSekolah.id) {
      setSelectedSekolahId(exactSekolah.id);
      setAsalSekolah(exactSekolah.label);
    }

    if (!tempatLahir.trim() || !tanggalLahir) {
      setErrorMessage("Tempat dan tanggal lahir wajib dilengkapi.");
      return;
    }

    const exactKelas =
      kelasOptions.find((k) => k.id === selectedKelasId) ||
      kelasOptions.find(
        (k) => k.label.toLowerCase() === namaKelas.trim().toLowerCase()
      );
    if (!exactKelas) {
      setErrorMessage("Silakan pilih Kelas / Jurusan dari daftar yang tersedia.");
      return;
    }
    if (selectedKelasId !== exactKelas.id) {
      setSelectedKelasId(exactKelas.id);
      setNamaKelas(exactKelas.label);
    }

    if (!nisn.trim()) {
      setErrorMessage("NISN wajib diisi.");
      return;
    }

    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Alamat email tidak valid.");
      return;
    }

    if (password.length < 8) {
      setErrorMessage("Kata sandi minimal 8 karakter.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    const isAlready = await checkEmailAccountStatus(email);
    if (isAlready) {
      return;
    }

    if (!hasCustomPhotoSelected) {
      setSelectedPhoto(
        jenisKelamin === "Perempuan" ? FEMALE_STUDENT_PHOTO : DEFAULT_STUDENT_PHOTO
      );
    }

    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Kompres pasfoto di browser agar ringan dikirim
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 400;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxDim) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            }
          } else {
            if (height > maxDim) {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(reader.result as string);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL("image/jpeg", 0.8);
          resolve(compressed);
        };
        img.onerror = () => resolve(reader.result as string);
        img.src = e.target?.result as string;
      };
      reader.onerror = () => resolve(DEFAULT_STUDENT_PHOTO);
      reader.readAsDataURL(file);
    });
  };

  // Handler upload foto custom dari perangkat
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setErrorMessage("Ukuran foto maksimal 10MB.");
        return;
      }
      try {
        const compressedBase64 = await compressImage(file);
        setSelectedPhoto(compressedBase64);
        setHasCustomPhotoSelected(true);
      } catch {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64String = reader.result as string;
          setSelectedPhoto(base64String);
          setHasCustomPhotoSelected(true);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  // Handler Final Submit Pendaftaran
  const handleFinalSubmit = async () => {
    if (submitPhase !== "idle" || isPending) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitPhase("saving");

    const formData = new FormData();
    formData.append("nama_lengkap", namaLengkap.trim());
    formData.append("email", email.trim().toLowerCase());
    formData.append("password", password);
    formData.append("jenis_kelamin", jenisKelamin);
    formData.append("tempat_lahir", tempatLahir.trim());
    formData.append("tanggal_lahir", tanggalLahir);
    formData.append("kelas_id", selectedKelasId);
    formData.append("nama_kelas", namaKelas.trim());
    formData.append("nisn", nisn.trim());
    formData.append("no_wa", noWa.trim());
    formData.append("foto_url", selectedPhoto);
    formData.append("sekolah_id", selectedSekolahId);
    formData.append("asal_sekolah", asalSekolah.trim());

    startTransition(async () => {
      try {
        const res = await registerAction(null, formData);

        if (res?.error) {
          if (res.alreadyRegistered) {
            setAlreadyRegisteredUser(email.trim().toLowerCase());
          }
          setErrorMessage(res.error);
          setSubmitPhase("idle");
          return;
        }

        saveStoredStudentProfile({
          nama_lengkap: namaLengkap.trim(),
          nama_kelas: namaKelas,
          nis: nisn.slice(-6) || "260481",
          nisn: nisn.trim(),
          jurusan: "Fase D (Kurikulum Merdeka)",
          tempat_tgl_lahir: `${tempatLahir.trim()}, ${tanggalLahir}`,
          jenis_kelamin: jenisKelamin,
          agama: "Islam",
          tahun_ajaran: "2026/2027",
          foto_url: selectedPhoto,
        });
        saveStoredStudentPhoto(selectedPhoto, namaLengkap.trim(), nisn.trim());

        if (res?.success) {
          setSubmitPhase("redirecting");
          setSuccessMessage(
            res.message || "Pendaftaran berhasil! Mengalihkan ke dashboard sesuai peran Anda..."
          );
          const targetUrl = res.redirectUrl || "/";
          setTimeout(() => {
            window.location.replace(targetUrl);
          }, 450);
          return;
        }

        setSubmitPhase("idle");
      } catch (err: any) {
        if (err?.digest?.includes("NEXT_REDIRECT") || err?.message === "NEXT_REDIRECT") {
          setSubmitPhase("redirecting");
          return;
        }
        console.error("Gagal mendaftar:", err);
        setErrorMessage("Terjadi kesalahan sistem saat mendaftar. Silakan coba lagi.");
        setSubmitPhase("idle");
      }
    });
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#081220] font-sans antialiased text-slate-800 selection:bg-blue-600 selection:text-white">
      {/* Toast Notifikasi Pojok Kanan Atas: Akun OAuth Belum Terdaftar */}
      {showOAuthToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 left-4 sm:left-auto sm:w-[380px] z-50 bg-white border border-slate-200 shadow-lg rounded-xl p-4 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                Akun Belum Terdaftar
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Akun ({email || "Google / GitHub"}) belum aktif di Thinksy. Silakan lengkapi
                formulir pendaftaran di bawah ini.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowOAuthToast(false)}
              aria-label="Tutup notifikasi"
              className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SISI KIRI: BRANDING & ILUSTRASI HERO THINKSY             */}
      {/* ======================================================== */}
      <div className="lg:w-1/2 min-h-full relative flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-gradient-to-br from-[#0B1A2E] via-[#0D2342] to-[#071324] text-white overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-800/80">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-10 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(#1E3A8A_1px,transparent_1px)] [background-size:24px_24px] opacity-20 pointer-events-none" />

        {/* Header Logo Thinksy */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-2 shadow-xl shadow-blue-900/30 flex items-center justify-center">
            <img
              src="/logo.png"
              alt="Thinksy Logo"
              className="w-full h-full object-contain filter drop-shadow"
            />
          </div>
          <span className="text-2xl font-extrabold tracking-tight text-white font-sans">
            Thinksy
          </span>
        </div>

        {/* Centerpiece Hero Illustration & Headlines */}
        <div className="relative z-10 my-auto py-8 sm:py-12 flex flex-col items-center text-center max-w-lg mx-auto">
          <div className="relative w-full max-w-[340px] sm:max-w-[400px] aspect-[4/3] mb-8 rounded-3xl overflow-hidden shadow-[0_20px_50px_rgba(8,20,40,0.6)] border border-white/10 group">
            <img
              src="/images/thinksy-hero.jpg"
              alt="Mulai Perjalanan Belajarmu - Thinksy"
              className="w-full h-full object-cover transform transition-transform duration-700 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1A2E]/80 via-transparent to-transparent pointer-events-none" />
          </div>

          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white mb-3">
            Mulai Perjalanan Belajarmu
          </h2>
          <p className="text-sm sm:text-base text-slate-300/90 leading-relaxed font-normal max-w-md">
            Satu akun resmi untuk satu siswa. Data pendaftaran Anda langsung membentuk profil digital dan Kartu Pelajar terverifikasi.
          </p>
        </div>

        {/* Footer Sisi Kiri */}
        <div className="relative z-10 pt-4 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2 border-t border-white/10">
          <span>&copy; {new Date().getFullYear()} Thinksy Education. Hak Cipta Dilindungi.</span>
          <div className="flex items-center gap-4 text-slate-400 text-xs">
            <span className="hover:text-white cursor-pointer transition-colors">Bantuan</span>
            <span>•</span>
            <span className="hover:text-white cursor-pointer transition-colors">Privasi</span>
            <span>•</span>
            <span className="hover:text-white cursor-pointer transition-colors">Syarat Ketentuan</span>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* SISI KANAN: FORM PENDAFTARAN                             */}
      {/* ======================================================== */}
      <div className="lg:w-1/2 min-h-screen bg-[#F8FAFC] flex flex-col justify-start items-center py-10 px-4 sm:px-8 lg:px-12 overflow-y-auto">
        <div className="w-full max-w-xl bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-200/80 p-6 sm:p-10 my-auto">
          {/* Heading Step */}
          <div className="flex items-start justify-between gap-4 pb-5 mb-5 border-b border-slate-100">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0B1A2E] tracking-tight">
                {step === 1 ? "Buat Akun Siswa Baru" : "Foto Profil Siswa"}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {step === 1
                  ? "Isi data sesuai identitas sekolah Anda."
                  : "Pilih foto standar atau unggah pasfoto Anda sendiri."}
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 shrink-0 pt-1">
              Langkah {step} / 2
            </span>
          </div>

          {/* Notifikasi: Akun Sudah Terdaftar */}
          {alreadyRegisteredUser && (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-amber-900">Akun Sudah Terdaftar</p>
                  <p className="text-amber-800 leading-relaxed">
                    Email <strong>{alreadyRegisteredUser}</strong> sudah memiliki profil aktif.
                    Silakan masuk menggunakan halaman login.
                  </p>
                </div>
              </div>
              <Link
                href={`/masuk?email=${encodeURIComponent(alreadyRegisteredUser)}`}
                className="inline-flex w-full items-center justify-center py-2.5 px-4 rounded-xl bg-[#0B1A2E] hover:bg-[#12253F] text-white font-semibold transition-colors text-xs"
              >
                Masuk ke Akun Ini
              </Link>
            </div>
          )}

          {/* Pesan Error Umum */}
          {errorMessage && !alreadyRegisteredUser && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Pesan Sukses */}
          {successMessage && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* ======================================================== */}
          {/* STEP 1: FORMULIR BIODATA SISWA                           */}
          {/* ======================================================== */}
          {step === 1 && (
            <form onSubmit={handleProceedToPhotoStep} className="space-y-4">
              {/* Nama Lengkap */}
              <div className="space-y-1.5">
                <label htmlFor="reg-nama" className="block text-xs font-semibold text-slate-700">
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    id="reg-nama"
                    type="text"
                    value={namaLengkap}
                    onChange={(e) => handleNameChange(e.target.value)}
                    required
                    minLength={3}
                    placeholder="Contoh: Siti Rahayu"
                    className={INPUT_BASE_CLASS}
                  />
                </div>
              </div>

              {/* Jenis Kelamin */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Jenis Kelamin <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(["Laki-laki", "Perempuan"] as const).map((option) => {
                    const active = jenisKelamin === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => handleGenderSelect(option)}
                        className={`py-2.5 px-3.5 rounded-xl border flex items-center justify-between transition-colors cursor-pointer text-sm font-medium ${
                          active
                            ? "bg-[#0B1A2E] text-white border-[#0B1A2E]"
                            : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
                        }`}
                      >
                        <span>{option}</span>
                        {active && <Check className="w-4 h-4 text-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Asal Sekolah (Realtime Autocomplete dari Tabel `sekolah`) */}
              <RealtimeAutocompleteInput
                id="reg-asal-sekolah"
                label="Asal Sekolah"
                required
                value={asalSekolah}
                selectedId={selectedSekolahId}
                placeholder="Ketik nama sekolah atau NPSN..."
                icon={<School className="w-4 h-4 text-slate-400" />}
                options={sekolahOptions}
                isLoading={isLoadingSekolah}
                emptyMessage="Nama sekolah tidak ditemukan."
                onFocusOpen={() => fetchSekolahRecommendations(asalSekolah)}
                onChangeText={(text) => {
                  setAsalSekolah(text);
                  setErrorMessage(null);
                  const exact = sekolahOptions.find(
                    (opt) => opt.label.toLowerCase() === text.trim().toLowerCase()
                  );
                  if (exact) {
                    if (selectedSekolahId !== exact.id) {
                      setSelectedSekolahId(exact.id);
                      setSelectedKelasId("");
                      setNamaKelas("");
                    }
                  } else if (selectedSekolahId) {
                    setSelectedSekolahId("");
                    setSelectedKelasId("");
                    setNamaKelas("");
                  }
                }}
                onSelect={(opt) => {
                  setAsalSekolah(opt.label);
                  if (selectedSekolahId !== opt.id) {
                    setSelectedSekolahId(opt.id);
                    setSelectedKelasId("");
                    setNamaKelas("");
                  }
                  setErrorMessage(null);
                }}
                onClear={() => {
                  setAsalSekolah("");
                  setSelectedSekolahId("");
                  setSelectedKelasId("");
                  setNamaKelas("");
                  setErrorMessage(null);
                }}
              />

              {/* Tempat Lahir & Tanggal Lahir */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="reg-tempat" className="block text-xs font-semibold text-slate-700">
                    Tempat Lahir <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="reg-tempat"
                      type="text"
                      value={tempatLahir}
                      onChange={(e) => setTempatLahir(e.target.value)}
                      required
                      placeholder="Kota / Kabupaten"
                      className={INPUT_BASE_CLASS}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-tanggal" className="block text-xs font-semibold text-slate-700">
                    Tanggal Lahir <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="reg-tanggal"
                      type="date"
                      value={tanggalLahir}
                      onChange={(e) => setTanggalLahir(e.target.value)}
                      required
                      className={INPUT_BASE_CLASS}
                    />
                  </div>
                </div>
              </div>

              {/* Tingkat Kelas (X / XI / XII) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tingkat Kelas <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 10, roman: "X", label: "Kelas X (10)" },
                      { value: 11, roman: "XI", label: "Kelas XI (11)" },
                      { value: 12, roman: "XII", label: "Kelas XII (12)" },
                    ] as const
                  ).map((opt) => {
                    const active = selectedTingkat === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setSelectedTingkat(opt.value);
                          setNamaKelas("");
                          setSelectedKelasId("");
                          setErrorMessage(null);
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          active
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Kelas / Jurusan & Nomor WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <RealtimeAutocompleteInput
                  id="reg-kelas"
                  label={`Kelas & Jurusan (Tingkat ${selectedTingkat === 10 ? "X" : selectedTingkat === 11 ? "XI" : "XII"})`}
                  required
                  value={namaKelas}
                  selectedId={selectedKelasId}
                  placeholder={`Pilih kelas ${selectedTingkat === 10 ? "X" : selectedTingkat === 11 ? "XI" : "XII"} (mis. ${selectedTingkat === 10 ? "X" : selectedTingkat === 11 ? "XI" : "XII"} TKR A, RPL)...`}
                  icon={<BookOpen className="w-4 h-4 text-slate-400" />}
                  options={kelasOptions}
                  isLoading={isLoadingKelas}
                  emptyMessage={
                    selectedSekolahId
                      ? `Belum ada kelas tingkat ${selectedTingkat === 10 ? "X" : selectedTingkat === 11 ? "XI" : "XII"} pada sekolah ini.`
                      : "Kelas / jurusan tidak ditemukan."
                  }
                  onFocusOpen={() =>
                    fetchKelasRecommendations(
                      namaKelas,
                      selectedSekolahId,
                      selectedTingkat
                    )
                  }
                  onChangeText={(text) => {
                    setNamaKelas(text);
                    setErrorMessage(null);
                    const exact = kelasOptions.find(
                      (opt) => opt.label.toLowerCase() === text.trim().toLowerCase()
                    );
                    setSelectedKelasId(exact ? exact.id : "");
                  }}
                  onSelect={(opt) => {
                    setNamaKelas(opt.label);
                    setSelectedKelasId(opt.id);
                    if (!selectedSekolahId && opt.meta?.sekolah_id && opt.meta?.sekolah_nama) {
                      setSelectedSekolahId(opt.meta.sekolah_id);
                      setAsalSekolah(opt.meta.sekolah_nama);
                    }
                    setErrorMessage(null);
                  }}
                  onClear={() => {
                    setNamaKelas("");
                    setSelectedKelasId("");
                    setErrorMessage(null);
                  }}
                />

                <div className="space-y-1.5">
                  <label htmlFor="reg-wa" className="block text-xs font-semibold text-slate-700">
                    Nomor WhatsApp / HP
                  </label>
                  <div className="relative flex items-center">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="reg-wa"
                      type="tel"
                      value={noWa}
                      onChange={(e) => setNoWa(e.target.value.replace(/[^0-9]/g, ""))}
                      placeholder="08123456789"
                      className={INPUT_BASE_CLASS}
                    />
                  </div>
                </div>
              </div>

              {/* NISN */}
              <div className="space-y-1.5">
                <label htmlFor="reg-nisn" className="block text-xs font-semibold text-slate-700">
                  NISN (Nomor Induk Siswa Nasional) <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <CreditCard className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    id="reg-nisn"
                    type="text"
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value.replace(/[^0-9]/g, ""))}
                    required
                    maxLength={10}
                    placeholder="Contoh: 0089247182"
                    className={INPUT_BASE_CLASS}
                  />
                </div>
              </div>

              {/* Alamat Email */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                    Alamat Email <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">1 akun untuk 1 siswa</span>
                </div>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setAlreadyRegisteredUser(null);
                      setErrorMessage(null);
                    }}
                    onBlur={(e) => {
                      if (e.target.value.includes("@")) {
                        checkEmailAccountStatus(e.target.value);
                      }
                    }}
                    required
                    placeholder="siswa@sekolah.sch.id"
                    className={`${INPUT_BASE_CLASS} pr-10 ${
                      alreadyRegisteredUser ? "border-amber-400" : ""
                    }`}
                  />
                  {isCheckingAccount && (
                    <div className="absolute right-3.5">
                      <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                    </div>
                  )}
                </div>
              </div>

              {/* Kata Sandi & Konfirmasi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="reg-pass" className="block text-xs font-semibold text-slate-700">
                    Kata Sandi <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="reg-pass"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={8}
                      placeholder="Min. 8 karakter"
                      className={`${INPUT_BASE_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                    >
                      {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-pass-confirm" className="block text-xs font-semibold text-slate-700">
                    Ulangi Kata Sandi <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="reg-pass-confirm"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={8}
                      placeholder="Ulangi kata sandi"
                      className={`${INPUT_BASE_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      aria-label={showConfirmPassword ? "Sembunyikan konfirmasi kata sandi" : "Tampilkan konfirmasi kata sandi"}
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                    >
                      {showConfirmPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Tombol Lanjut Proporsional */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isCheckingAccount || Boolean(alreadyRegisteredUser)}
                  className="w-full py-3 px-4 bg-[#0B1A2E] hover:bg-[#12253F] text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCheckingAccount ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />
                      <span>Memeriksa Email...</span>
                    </>
                  ) : (
                    <>
                      <span>Lanjutkan</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ======================================================== */}
          {/* STEP 2: FOTO PROFIL & KONFIRMASI PENDAFTARAN             */}
          {/* ======================================================== */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Ringkasan Profil Bersih & Netral */}
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                <div className="relative shrink-0">
                  <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-white shadow-sm bg-slate-200">
                    <img
                      src={selectedPhoto}
                      alt="Preview Foto Profil"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Unggah Foto Profil"
                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0B1A2E] text-white flex items-center justify-center shadow-sm hover:bg-[#12253F] transition-colors cursor-pointer"
                    title="Unggah Foto Profil"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {namaLengkap || "Nama Siswa"}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">{email}</p>
                  <p className="text-xs text-slate-600 pt-1">
                    {namaKelas || "-"} · {asalSekolah || "-"} · NISN {nisn || "-"}
                  </p>
                </div>
              </div>

              {/* Pilihan Foto Standar */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Pilih Foto Standar
                </label>

                <div className="grid grid-cols-3 gap-3">
                  {PRESET_AVATARS.map((av) => {
                    const isSelected = selectedPhoto === av.src;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => {
                          setSelectedPhoto(av.src);
                          setHasCustomPhotoSelected(true);
                        }}
                        className={`p-3 rounded-xl border flex flex-col items-center text-center transition-colors cursor-pointer ${
                          isSelected
                            ? "border-[#0B1A2E] bg-slate-50 ring-1 ring-[#0B1A2E]"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <div className="w-12 h-12 rounded-full overflow-hidden mb-2 border border-slate-200">
                          <img src={av.src} alt={av.label} className="w-full h-full object-cover" />
                        </div>
                        <span className="text-xs font-semibold text-slate-800">{av.label}</span>
                        <span className="text-[11px] text-slate-400">{av.sublabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opsi Unggah Foto Sendiri */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Atau Unggah Pasfoto Pribadi
                </label>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="image/*"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-4 rounded-xl border border-dashed border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>Unggah dari Perangkat (Maks. 10MB)</span>
                </button>
              </div>

              {/* Tombol Aksi Step 2 Proporsional */}
              <div className="pt-2 flex flex-col-reverse sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={submitPhase !== "idle" || isPending}
                  onClick={() => setStep(1)}
                  className="w-full sm:w-1/3 py-3 px-4 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Kembali</span>
                </button>

                <button
                  type="button"
                  disabled={submitPhase !== "idle" || isPending}
                  aria-busy={submitPhase !== "idle" || isPending}
                  onClick={handleFinalSubmit}
                  className="w-full sm:w-2/3 py-3 px-4 bg-[#0B1A2E] hover:bg-[#12253F] text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {submitPhase === "saving" || isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />
                      <span>Menyimpan Data Registrasi...</span>
                    </>
                  ) : submitPhase === "redirecting" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />
                      <span>Mengalihkan ke Dashboard...</span>
                    </>
                  ) : (
                    <>
                      <span>Buat Akun</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        {/* Footer Link Login */}
        <div className="mt-6 pt-5 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-500 font-medium">
            Sudah punya akun?
            <Link
              href={`/masuk${email ? `?email=${encodeURIComponent(email)}` : ""}`}
              className="text-[#0B1A2E] font-semibold hover:underline ml-1"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
        </div>
      </div>
    </div>
  );
}

export default function DaftarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-[#F8FAFC] text-[#0B1A2E]">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      }
    >
      <DaftarFormContent />
    </Suspense>
  );
}
