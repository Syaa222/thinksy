"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronRight,
  FileText,
  PlayCircle,
  CheckCircle2,
  Lock,
  ArrowLeft,
  Layers,
  GraduationCap,
  Clock,
  Award,
  Globe,
  Sparkles,
} from "lucide-react";
import { ChapterItem } from "../../types";
import { ClassBannerGraphic } from "@/components/guru/classroom/ClassBannerGraphics";
import { useActiveClassTheme } from "@/lib/classroom-sync";
import ClassAnnouncementCard from "@/components/classroom/ClassAnnouncementCard";
import {
  StreamAnnouncement,
  DEFAULT_ANNOUNCEMENTS,
  AnnouncementComment,
} from "@/lib/announcement-format";
import { useLanguage } from "@/hooks/useLanguage";

interface RuangBelajarSubjectChaptersViewProps {
  selectedSubject?: string;
  selectedClassId?: string;
  chapters: ChapterItem[];
  userProfile?: {
    nama_lengkap?: string;
    nama_kelas?: string;
    tingkat_kelas?: number;
  };
  onBackToHome: () => void;
  onSelectSubject?: (subject: string) => void;
}

const SUBJECT_DETAILS: Record<string, any> = {
  Matematika: {
    name: "Matematika",
    code: "MTK-8",
    color: "blue",
    bgBadge: "bg-blue-600/20 text-blue-300 border-blue-500/30",
    headerBg: "bg-slate-900 border border-slate-800",
    desc: "Aljabar, Teorema Pythagoras, Persamaan Linear, Statistika, Peluang & Penalaran Matematika.",
    icon: BookOpen,
  },
  IPA: {
    name: "IPA (Ilmu Pengetahuan Alam)",
    code: "IPA-8",
    color: "emerald",
    bgBadge: "bg-emerald-600/20 text-emerald-300 border-emerald-500/30",
    headerBg: "bg-slate-900 border border-slate-800",
    desc: "Sistem Organisasi Kehidupan, Gerak dan Gaya, Usaha dan Energi, Struktur Bumi & Tata Surya.",
    icon: Sparkles,
  },
  "Ilmu Pengetahuan Alam": {
    name: "IPA (Ilmu Pengetahuan Alam)",
    code: "IPA-8",
    color: "emerald",
    bgBadge: "bg-emerald-600/20 text-emerald-300 border-emerald-500/30",
    headerBg: "bg-slate-900 border border-slate-800",
    desc: "Sistem Organisasi Kehidupan, Gerak dan Gaya, Usaha dan Energi, Struktur Bumi & Tata Surya.",
    icon: Sparkles,
  },
};

function getSubjectMeta(subject: string) {
  if (SUBJECT_DETAILS[subject]) return SUBJECT_DETAILS[subject];
  const isIpa = subject.toLowerCase().includes("ipa");
  if (isIpa) return SUBJECT_DETAILS["IPA"];
  return {
    name: subject,
    code: subject.slice(0, 3).toUpperCase() + "-8",
    color: "indigo",
    bgBadge: "bg-indigo-600/20 text-indigo-300 border-indigo-500/30",
    headerBg: "bg-slate-900 border border-slate-800",
    desc: `Materi pembelajaran aktif kurikulum merdeka untuk ${subject}.`,
    icon: BookOpen,
  };
}

export default function RuangBelajarSubjectChaptersView({
  selectedSubject = "Matematika",
  selectedClassId,
  chapters,
  userProfile,
  onBackToHome,
  onSelectSubject,
}: RuangBelajarSubjectChaptersViewProps) {
  const { t, language } = useLanguage();
  const [selectedSemester, setSelectedSemester] = useState<number>(1);
  const classTheme = useActiveClassTheme(selectedSubject);
  const meta = getSubjectMeta(selectedSubject);
  const SubjectIcon = meta.icon;

  // Revision counter for immediate real-time re-renders when a new bab is created or updated
  const [babsRevision, setBabsRevision] = useState<number>(0);
  const [dbSubjectBabs, setDbSubjectBabs] = useState<ChapterItem[]>([]);

  // Fetch live babs from Supabase for this subject so all students see teacher-created babs immediately
  useEffect(() => {
    let active = true;
    const mapelQuery = encodeURIComponent(selectedSubject || "");
    fetch(`/api/guru/bab?mapel=${mapelQuery}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.babs || !Array.isArray(data.babs)) return;
        const mapped: ChapterItem[] = data.babs.map((b: any, idx: number) => ({
          id: String(b.id),
          urutan: Number(b.urutan) || idx + 1,
          judul: String(b.judul || `Bab ${idx + 1}`),
          deskripsi: String(b.deskripsi || ""),
          semester: Number(b.semester) || 1,
          mapel: String(b.mapel || selectedSubject),
          progress: 0,
          materi: Array.isArray(b.materi)
            ? b.materi.map((m: any, mIdx: number) => ({
                id: String(m.id || `m-${b.id}-${mIdx + 1}`),
                judul: String(m.judul || `Materi ${mIdx + 1}`),
                urutan: Number(m.urutan) || mIdx + 1,
              }))
            : [],
        }));
        setDbSubjectBabs(mapped);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedSubject, babsRevision]);

  // Sync custom babs from localStorage (thinksy_custom_babs)
  const [customBabs, setCustomBabs] = useState<Record<string, any>>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("thinksy_custom_babs");
        return stored ? JSON.parse(stored) : {};
      } catch { }
    }
    return {};
  });

  // Track opened/clicked chapters (thinksy_opened_babs)
  const [openedBabIds, setOpenedBabIds] = useState<Set<string>>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("thinksy_opened_babs");
        if (stored) {
          const arr = JSON.parse(stored);
          if (Array.isArray(arr)) {
            return new Set<string>(arr.map(String));
          }
        }
      } catch { }
    }
    return new Set<string>();
  });

  const handleMarkChapterOpened = (chapterId: string | number) => {
    const strId = String(chapterId);
    setOpenedBabIds((prev) => {
      if (prev.has(strId)) return prev;
      const next = new Set(prev);
      next.add(strId);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("thinksy_opened_babs", JSON.stringify(Array.from(next)));
        } catch { }
      }
      return next;
    });
  };

  useEffect(() => {
    const syncOpenedBabs = () => {
      try {
        const stored = localStorage.getItem("thinksy_opened_babs");
        if (stored) {
          const arr = JSON.parse(stored);
          if (Array.isArray(arr)) {
            setOpenedBabIds(new Set<string>(arr.map(String)));
          }
        }
      } catch { }
    };

    window.addEventListener("storage", syncOpenedBabs);
    window.addEventListener("focus", syncOpenedBabs);
    return () => {
      window.removeEventListener("storage", syncOpenedBabs);
      window.removeEventListener("focus", syncOpenedBabs);
    };
  }, []);

  // Bab yang baru saja dibuka dari Due Soon dashboard
  const [highlightedBab, setHighlightedBab] = useState<number | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const active = localStorage.getItem("thinksy_active_bab_id");
        if (active) {
          localStorage.removeItem("thinksy_active_bab_id");
          return parseInt(active, 10);
        }
      } catch { }
    }
    return null;
  });

  // Announcements state for Matematika (synchronized with Guru dashboard)
  const [announcements, setAnnouncements] = useState<StreamAnnouncement[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("thinksy_class_announcements");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch { }
    }
    return DEFAULT_ANNOUNCEMENTS;
  });

  // Fetch announcements from server on mount and listen to broadcast / storage events
  useEffect(() => {
    async function loadAnnouncements() {
      try {
        const res = await fetch("/api/classroom/announcements");
        if (res.ok) {
          const data = await res.json();
          if (data.announcements && Array.isArray(data.announcements)) {
            setAnnouncements(data.announcements);
            try {
              localStorage.setItem("thinksy_class_announcements", JSON.stringify(data.announcements));
            } catch { }
          }
        }
      } catch (err) {
        console.warn("[FETCH ANNOUNCEMENTS ERROR]", err);
      }
    }
    loadAnnouncements();

    const handleAnnouncementEvent = (e: any) => {
      try {
        const saved = localStorage.getItem("thinksy_class_announcements");
        if (saved) {
          setAnnouncements(JSON.parse(saved));
        } else if (e.detail?.post) {
          setAnnouncements((prev) => [e.detail.post, ...prev.filter((p) => p.id !== e.detail.post.id)]);
        }
      } catch { }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "thinksy_class_announcements" && e.newValue) {
        try {
          setAnnouncements(JSON.parse(e.newValue));
        } catch { }
      }
    };

    const handleBabUpdate = () => {
      try {
        const stored = localStorage.getItem("thinksy_custom_babs");
        if (stored) setCustomBabs(JSON.parse(stored));
      } catch { }
      setBabsRevision((v) => v + 1);
    };

    window.addEventListener("thinksy_bab_updated", handleBabUpdate);
    window.addEventListener("thinksy_bab_created", handleBabUpdate);
    window.addEventListener("thinksy_classes_updated", handleBabUpdate);
    window.addEventListener("thinksy_announcement_event", handleAnnouncementEvent);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("thinksy_bab_updated", handleBabUpdate);
      window.removeEventListener("thinksy_bab_created", handleBabUpdate);
      window.removeEventListener("thinksy_classes_updated", handleBabUpdate);
      window.removeEventListener("thinksy_announcement_event", handleAnnouncementEvent);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  // Filter announcements for Matematika
  const matematikaAnnouncements = useMemo(() => {
    return announcements.filter((a) => {
      const tag = (a.subjectTag || "").toLowerCase();
      return tag === "mat-8" || tag === "matematika" || tag === "all" || !a.subjectTag || tag.includes("mat");
    });
  }, [announcements]);

  // Handle student comment submission
  const handleStudentAddComment = async (postId: string, commentText: string) => {
    const studentAuthor = userProfile?.nama_lengkap || "Siswa";
    const newComment: AnnouncementComment = {
      id: `cm-${Date.now()}`,
      authorName: studentAuthor,
      authorRole: "Siswa",
      text: commentText,
      timeAgo: "Baru saja",
      avatarText: studentAuthor.charAt(0).toUpperCase(),
      avatarColor: "bg-purple-600",
    };

    const updated = announcements.map((post) => {
      if (post.id === postId) {
        return {
          ...post,
          comments: [...(post.comments || []), newComment],
        };
      }
      return post;
    });

    setAnnouncements(updated);
    try {
      localStorage.setItem("thinksy_class_announcements", JSON.stringify(updated));
    } catch { }

    window.dispatchEvent(
      new CustomEvent("thinksy_announcement_event", {
        detail: { action: "comment", postId, comment: newComment },
      })
    );

    try {
      await fetch("/api/classroom/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "comment",
          id: postId,
          comment: {
            text: commentText,
            authorName: studentAuthor,
            authorRole: "Siswa",
          },
        }),
      });
    } catch (err) {
      console.warn("[STUDENT COMMENT ERROR]", err);
    }
  };

  // Filter chapters by subject & merge live Supabase babs + localStorage overrides
  const subjectChapters = useMemo(() => {
    const subjLower = (selectedSubject || "")
      .replace(/\s*\([^)]*\)\s*/g, "")
      .toLowerCase()
      .trim();
    const subjBase = subjLower.split(/\s+/)[0] || subjLower;

    // 1. Gabungkan bab dari live Supabase fetch + SSR chapters yang cocok dengan mapel ini
    const ssrMatched = (chapters || []).filter((c) => {
      const mLower = (c.mapel || "").toLowerCase().trim();
      if (!mLower || !subjLower) return false;
      return (
        mLower === subjLower ||
        mLower.includes(subjLower) ||
        subjLower.includes(mLower) ||
        (subjBase.length >= 4 && mLower.includes(subjBase))
      );
    });

    const mergedById = new Map<string, any>();
    [...ssrMatched, ...dbSubjectBabs].forEach((b) => {
      mergedById.set(String(b.id), b);
    });

    // 2. Cek juga bab di localStorage (jika di browser yang sama) dan gabungkan tanpa duplikat
    if (selectedClassId && typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(`thinksy_class_babs_${selectedClassId}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            parsed.forEach((b: any, idx: number) => {
              const override = customBabs[b.id] || {};
              const realId = String(override.supabaseId || b.id);
              if (mergedById.has(realId)) return;
              const normTitle = String(override.judul || b.judul || "").trim().toLowerCase();
              const alreadyHasTitle = Array.from(mergedById.values()).some(
                (ex) => String(ex.judul || "").trim().toLowerCase() === normTitle
              );
              if (alreadyHasTitle) return;

              const customModules = override.modules || b.modules;
              const materi =
                Array.isArray(customModules) && customModules.length > 0
                  ? customModules.map((m: any, mIdx: number) => ({
                      id: m.id || `m-${realId}-${mIdx + 1}`,
                      judul: m.judul || `Materi ${mIdx + 1}`,
                      urutan: m.urutan || mIdx + 1,
                    }))
                  : (b.materials || []).map((m: any, mIdx: number) => ({
                      id: m.id || `m-${realId}-${mIdx + 1}`,
                      judul: m.title || `Materi ${mIdx + 1}`,
                      urutan: mIdx + 1,
                    }));

              mergedById.set(realId, {
                id: realId,
                urutan: b.nomor || idx + 1,
                judul: override.judul || b.judul,
                deskripsi: override.deskripsi || b.deskripsi || "",
                semester: 1,
                mapel: selectedSubject,
                progress: 0,
                isOpen: override.isOpen !== undefined ? override.isOpen : b.isOpen !== false,
                materi:
                  materi.length > 0
                    ? materi
                    : [
                        { id: `m-${realId}-1`, judul: "1. Pengenalan Materi", urutan: 1 },
                      ],
              });
            });
          }
        }
      } catch {}
    }

    const combined = Array.from(mergedById.values()).sort(
      (a, b) => (a.urutan || 0) - (b.urutan || 0)
    );

    if (combined.length > 0) {
      return combined.map((c) => {
        const override = customBabs[c.id];
        if (!override) return c;
        return {
          ...c,
          judul: override.judul || c.judul,
          deskripsi: override.deskripsi || c.deskripsi,
          isOpen: override.isOpen !== undefined ? override.isOpen : c.isOpen,
        };
      });
    }

    return [];
  }, [chapters, dbSubjectBabs, customBabs, selectedSubject, selectedClassId, babsRevision]);

  // Filter by semester
  const semesterChapters = useMemo(() => {
    if (subjectChapters.length === 0) return [];
    const isIpa = selectedSubject.toLowerCase().includes("ipa");
    const semThreshold = isIpa ? 3 : 4;
    const filtered = subjectChapters.filter((c) => {
      const sem = c.semester || (c.urutan <= semThreshold ? 1 : 2);
      return sem === selectedSemester;
    });
    return filtered.length > 0 ? filtered : subjectChapters;
  }, [subjectChapters, selectedSemester, selectedSubject]);

  // Total materials count
  const totalMateriCount = semesterChapters.reduce(
    (acc, curr) => acc + (curr.materi?.length || 0),
    0
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Breadcrumb & Quick Subject Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <button
            onClick={onBackToHome}
            className="hover:text-blue-600 transition cursor-pointer flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t.home || "Beranda"}</span>
          </button>
          <span>/</span>
          <span>{t.studyRoom || "Ruang Belajar"}</span>
          <span>/</span>
          <span className="text-blue-600 font-bold">{selectedSubject}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Kurikulum Merdeka</span>
        </div>
      </div>

      {/* Header Banner Ruang Belajar (Sinkron 100% dengan Dashboard Guru) */}
      <div
        className={`rounded-3xl bg-gradient-to-r ${classTheme.bgGradient || "from-blue-700 via-indigo-700 to-slate-900"} text-white p-6 sm:p-8 shadow-md relative overflow-hidden`}
        style={{ backgroundColor: classTheme.themeColor || "#1967D2" }}
      >
        {/* Class Banner Graphic: Foto Kustom Guru atau Ilustrasi SVG Google Classroom */}
        <ClassBannerGraphic
          bannerType={classTheme.bannerType}
          bannerIllustration={classTheme.bannerIllustration}
          bannerPhotoUrl={classTheme.bannerPhotoUrl}
          subjectName={selectedSubject}
          isCompact={false}
        />

        <div className="relative z-10 space-y-3 max-w-3xl drop-shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-extrabold uppercase tracking-wider text-white border border-white/20 shadow-xs">
              RUANG BELAJAR
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-bold text-white/90 border border-white/10">
              {classTheme.subjectCode ? classTheme.subjectCode.toUpperCase() : meta.code} • {classTheme.section || "Kurikulum Merdeka"}
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-bold text-white/90 border border-white/10">
              {userProfile?.nama_kelas || classTheme.room || "Kurikulum Merdeka"}
            </span>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shrink-0 shadow-sm">
              <SubjectIcon className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-tight drop-shadow-sm">
                {selectedSubject}
              </h1>
              <p className="text-xs sm:text-sm text-white/90 font-normal mt-0.5">
                {classTheme.description || meta.desc}
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-white/90 font-medium border-t border-white/20">
            <div>
              📚 Total: <strong className="text-white">{semesterChapters.length} Bab</strong>
            </div>
            <div>
              📄 Materi: <strong className="text-white">{totalMateriCount} Bahan Pembelajaran</strong>
            </div>
            <div>
              🎯 Pembahasan: <strong className="text-white">Latihan Pemahaman Konsep & Kuis Mandiri</strong>
            </div>
          </div>
        </div>
      </div>

      {/* PENGUMUMAN GURU MATEMATIKA (STREAM CARD GURU MASUK KE RUANG BELAJAR MATEMATIKA SISWA) */}
      {selectedSubject.toLowerCase().includes("mat") && matematikaAnnouncements.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-pulse" />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2 font-heading">
                <span>📢 Pengumuman Guru Matematika</span>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700">
                  {matematikaAnnouncements.length} Kiriman
                </span>
              </h2>
            </div>
            <span className="text-xs text-slate-500 font-medium hidden sm:inline">
              Pengajar: {classTheme.teacherName || "Ibu Siti Rahmawati, M.Pd."}
            </span>
          </div>

          <div className="space-y-4">
            {matematikaAnnouncements.map((post) => (
              <ClassAnnouncementCard
                key={post.id}
                post={post}
                currentUserName={userProfile?.nama_lengkap || "Siswa"}
                currentUserRole="Siswa"
                isTeacher={false}
                onAddComment={handleStudentAddComment}
              />
            ))}
          </div>
        </section>
      )}

      {/* Semester Switcher & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-700">
            {language === "en" ? "Select Semester:" : "Pilih Semester:"}
          </span>
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 text-xs font-bold">
            <button
              onClick={() => setSelectedSemester(1)}
              className={`px-4 py-1.5 rounded-lg transition cursor-pointer ${selectedSemester === 1
                  ? "bg-white text-blue-600 shadow-xs font-extrabold"
                  : "text-slate-600 hover:text-slate-900"
                }`}
            >
              {language === "en" ? "Semester 1 (Odd)" : "Semester 1 (Ganjil)"}
            </button>
            <button
              onClick={() => setSelectedSemester(2)}
              className={`px-4 py-1.5 rounded-lg transition cursor-pointer ${selectedSemester === 2
                  ? "bg-white text-blue-600 shadow-xs font-extrabold"
                  : "text-slate-600 hover:text-slate-900"
                }`}
            >
              {language === "en" ? "Semester 2 (Even)" : "Semester 2 (Genap)"}
            </button>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          {language === "en"
            ? `Showing ${semesterChapters.length} Chapters for Semester ${selectedSemester}`
            : `Menampilkan ${semesterChapters.length} Bab untuk Semester ${selectedSemester}`}
        </div>
      </div>

      {/* Bab (Chapters) List Grid */}
      <div className="space-y-4">
        {semesterChapters.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/90 p-10 sm:p-14 text-center flex flex-col items-center justify-center space-y-4 shadow-2xs">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-inner">
              <Layers className="w-8 h-8" />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-base sm:text-lg font-bold text-slate-800">
                Belum Ada Bab yang Dipublikasikan
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                Guru pengampu kelas ini belum menambahkan bab atau materi pembelajaran. Bab baru akan langsung muncul secara otomatis di sini setelah diterbitkan oleh guru.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>Menunggu materi dari guru pengampu</span>
            </div>
          </div>
        ) : (
          semesterChapters.map((chap, idx) => {
          const materiList = chap.materi || [
            { id: `m1-${chap.id}`, judul: "1. Konsep & Definisi Dasar", urutan: 1 },
            { id: `m2-${chap.id}`, judul: "2. Pendalaman Materi & Contoh Soal", urutan: 2 },
            { id: `m3-${chap.id}`, judul: "3. Latihan Penalaran & Pembahasan", urutan: 3 },
          ];

          const progressPercent = typeof (chap as any).progress === "number" ? (chap as any).progress : 0;
          const isBabOpened = openedBabIds.has(String(chap.id)) || progressPercent > 0;
          const chapterStatus: "belum" | "berjalan" | "selesai" =
            progressPercent >= 100 ? "selesai" : isBabOpened ? "berjalan" : "belum";

          const isSelectedFromDueSoon = chap.urutan === highlightedBab;

          return (
            <div
              key={chap.id}
              className={`bg-white rounded-3xl border transition-all duration-200 p-6 space-y-4 group relative ${isSelectedFromDueSoon
                  ? "ring-2 ring-blue-500 border-blue-400 shadow-md bg-blue-50/15"
                  : "border-slate-200/90 shadow-xs hover:shadow-md"
                }`}
            >
              {/* Bab Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-base sm:text-lg text-slate-900 group-hover:text-blue-600 transition">
                      {chap.judul}
                    </h3>
                    {isSelectedFromDueSoon && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200 flex items-center gap-1 shadow-2xs animate-pulse">
                        <Sparkles className="w-3 h-3 text-blue-600" />
                        <span>{language === "en" ? "Opened from Due Soon" : "Dibuka dari Due Soon"}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5 line-clamp-2">
                    {chap.deskripsi || "Pemahaman konsep mendalam dan penalaran berbasis kurikulum merdeka."}
                  </p>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  {/* Status Bab sesuai Modul MVP: Belum / Berjalan / Selesai */}
                  {chapterStatus === "selesai" ? (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5 shadow-2xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t.done || (language === "en" ? "Completed" : "Selesai")}</span>
                    </span>
                  ) : chapterStatus === "berjalan" ? (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1.5 shadow-2xs">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      <span>{t.inProgress || (language === "en" ? "In Progress" : "Sedang Berjalan")} ({progressPercent}%)</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200/70">
                      {language === "en" ? "Not Started" : "Belum Dimulai"}
                    </span>
                  )}

                  <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200/70">
                    {materiList.length} {language === "en" ? "Learning Materials" : "Bahan Materi"}
                  </span>
                </div>
              </div>

              {/* Grid 3 Kolom Materi Pembelajaran di dalam Bab */}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  {language === "en" ? "Learning Materials" : "Materi Pembelajaran"} ({materiList.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {materiList.map((m: any, mIdx: number) => (
                    <Link
                      key={m.id}
                      href={`/bab/${chap.id}?materiId=${m.id}`}
                      onClick={() => handleMarkChapterOpened(chap.id)}
                      className="p-3 rounded-2xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200/70 hover:border-blue-200 transition p-3.5 flex items-center justify-between gap-2 group/m cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-600 group-hover/m:text-blue-600 flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                          {mIdx + 1}
                        </div>
                        <span className="text-xs font-bold text-slate-800 group-hover/m:text-blue-700 truncate">
                          {m.judul}
                        </span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover/m:text-blue-600 shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>

              {/* Action Footer */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    {language === "en"
                      ? "Ready for self-paced learning via Thinksy Study Room."
                      : "Siap dipelajari kapan saja melalui Ruang Belajar Thinksy."}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 self-end sm:self-auto">
                  <Link
                    href={`/quiz/${chap.id}?mode=inclass&babId=${chap.id}`}
                    onClick={() => handleMarkChapterOpened(chap.id)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition cursor-pointer"
                  >
                    {language === "en" ? "Chapter Quiz" : "Kuis Bab"}
                  </Link>
                  <Link
                    href={`/bab/${chap.id}`}
                    onClick={() => handleMarkChapterOpened(chap.id)}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-98"
                  >
                    <span>{isBabOpened ? (language === "en" ? "Continue" : "Lanjutkan") : (language === "en" ? "Start" : "Mulai")}</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          );
        }))}
      </div>
    </div>
  );
}
