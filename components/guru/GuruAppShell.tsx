"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useTransition,
  useCallback,
  Suspense,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import GuruClassroomTopBar from "@/components/guru/classroom/GuruClassroomTopBar";
import GuruClassroomSidebar, {
  GuruClassroomViewMode,
} from "@/components/guru/classroom/GuruClassroomSidebar";
import CreateClassModal, {
  NewClassData,
} from "@/components/guru/classroom/CreateClassModal";
import RightPaneLoadingSkeleton from "@/components/layout/RightPaneLoadingSkeleton";
import { notifyClassUpdated } from "@/lib/classroom-sync";
import { Check } from "lucide-react";

export interface TeacherShellProfile {
  id: string;
  nama_lengkap: string;
  email: string;
  foto_url?: string | null;
  peran?: string;
  sekolahNama?: string;
}

export interface GuruShellContextValue {
  isInsideShell: true;
  teacherProfile: TeacherShellProfile;
  classes: any[];
  archivedClassIds: string[];
  activeView: GuruClassroomViewMode;
  activeClassId: string;
  isNavigating: boolean;
  setActiveClassId: (id: string) => void;
  handleSelectView: (view: GuruClassroomViewMode) => void;
  handleNavigateRoute: (view: GuruClassroomViewMode, targetHref: string) => void;
  handleCreateClass: (newClass: NewClassData) => Promise<void>;
  handleArchiveClass: (classId: string) => Promise<void>;
  handleRestoreClass: (classId: string) => Promise<void>;
  handleDeleteClass: (classId: string) => Promise<void>;
  handleUpdateClass: (updatedClass: any) => Promise<void>;
  openCreateClassModal: () => void;
  showSuccessToast: (msg: string, durationMs?: number) => void;
}

const GuruShellContext = createContext<GuruShellContextValue | null>(null);

export function useGuruShell() {
  return useContext(GuruShellContext);
}

function resolveGuruViewFromUrl(
  pathname: string,
  searchStr: string
): { view: GuruClassroomViewMode; classId?: string; openCreateModal?: boolean } {
  if (pathname.startsWith("/guru/siswa")) return { view: "kelola_siswa" };
  if (pathname.startsWith("/guru/rekapan")) return { view: "rekapan" };
  if (pathname.startsWith("/guru/ujian")) return { view: "ujian" };
  if (pathname.startsWith("/guru/biaya")) return { view: "biaya" };
  if (pathname.startsWith("/guru/penilaian")) return { view: "penilaian" };
  if (pathname.startsWith("/guru/soal")) return { view: "pengelolaan" };

  const params = new URLSearchParams(searchStr);
  const openCreateModal = params.get("action") === "create_class";
  const classParam = params.get("class");
  if (classParam) {
    return {
      view: classParam,
      classId: classParam === "matematika" ? "mat-8" : classParam,
      openCreateModal,
    };
  }

  const rawTab = params.get("tab") || params.get("view");
  if (rawTab) {
    const tab = (
      rawTab === "manajemen_siswa"
        ? "presensi"
        : rawTab === "manajemen_kelas" || rawTab === "to_review"
        ? "home"
        : rawTab === "pengaturan"
        ? "settings"
        : rawTab
    ) as GuruClassroomViewMode;

    const isNonClassTab =
      tab === "home" ||
      tab === "calendar" ||
      tab === "presensi" ||
      tab === "archived" ||
      tab === "settings" ||
      tab === "kelola_siswa" ||
      tab === "rekapan" ||
      tab === "ujian";

    return {
      view: tab,
      classId: !isNonClassTab ? (tab === "matematika" ? "mat-8" : tab) : undefined,
      openCreateModal,
    };
  }

  return { view: "home", openCreateModal };
}

function GuruUrlObserver({
  onUrlResolved,
}: {
  onUrlResolved: (pathname: string, searchStr: string) => void;
}) {
  const pathname = usePathname() || "/guru";
  const searchParams = useSearchParams();
  const searchStr = searchParams ? searchParams.toString() : "";

  useEffect(() => {
    onUrlResolved(pathname, searchStr);
  }, [pathname, searchStr, onUrlResolved]);

  return null;
}

export default function GuruAppShell({
  children,
  teacherProfile,
  initialClasses = [],
  initialArchivedIds = [],
}: {
  children: React.ReactNode;
  teacherProfile: TeacherShellProfile;
  initialClasses?: any[];
  initialArchivedIds?: string[];
}) {
  const router = useRouter();
  const pathname = usePathname() || "/guru";
  const [isNavigating, startTransition] = useTransition();

  const teacherId = teacherProfile?.id || "";
  const teacherName = teacherProfile?.nama_lengkap || "Pendidik Thinksy";
  const teacherEmail = teacherProfile?.email || "guru@sekolah.sch.id";
  const teacherPhoto = teacherProfile?.foto_url || "/images/foto-guru.jpg";
  const schoolName = teacherProfile?.sekolahNama || "SMK Muhammadiyah 1";
  const teacherRole = "Wali Kelas & Guru Pengampu";

  const guruClassesStorageKey = teacherId ? `thinksy_guru_classes_${teacherId}` : null;
  const archivedClassesStorageKey = teacherId
    ? `thinksy_archived_classes_${teacherId}`
    : null;

  // Persistent Sidebar Visibility State:
  // Desktop (>= 1024px) starts OPEN from SSR frame 0 (no close-then-reopen flash!)
  // Mobile (< 1024px) starts CLOSED as an overlay drawer
  const [isDesktopOpen, setIsDesktopOpen] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const handleToggleSidebar = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsMobileOpen((prev) => !prev);
    } else {
      setIsDesktopOpen((prev) => !prev);
    }
  }, []);

  const handleCloseMobile = useCallback(() => {
    setIsMobileOpen(false);
  }, []);

  const [classes, setClasses] = useState<any[]>(() =>
    Array.isArray(initialClasses) ? initialClasses : []
  );
  const [archivedClassIds, setArchivedClassIds] = useState<string[]>(() =>
    Array.isArray(initialArchivedIds) ? initialArchivedIds : []
  );

  const [activeClassId, setActiveClassId] = useState<string>(
    () =>
      (initialClasses || []).find(
        (c) => !(initialArchivedIds || []).includes(c.id)
      )?.id || ""
  );

  // SSR-safe initial state (hindari membaca window.location.search saat render awal
  // agar tidak terjadi hydration mismatch yang membuat 2 menu sidebar ikut tersorot biru)
  const [activeView, setActiveView] = useState<GuruClassroomViewMode>(
    () => resolveGuruViewFromUrl(pathname, "").view
  );

  const [pendingView, setPendingView] = useState<GuruClassroomViewMode | null>(
    null
  );
  const [isCreateClassModalOpen, setIsCreateClassModalOpen] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const showSuccessToast = useCallback((msg: string, durationMs = 4000) => {
    setSuccessToast(msg);
    setTimeout(() => {
      setSuccessToast((cur) => (cur === msg ? null : cur));
    }, durationMs);
  }, []);

  // Clear optimistic pendingView once transition finishes
  useEffect(() => {
    if (!isNavigating) {
      setPendingView(null);
    }
  }, [isNavigating, pathname]);

  const handleUrlResolved = useCallback((curPath: string, searchStr: string) => {
    const resolved = resolveGuruViewFromUrl(curPath, searchStr);
    setActiveView(resolved.view);
    if (resolved.classId) {
      setActiveClassId(resolved.classId);
    }
    if (resolved.openCreateModal) {
      setIsCreateClassModalOpen(true);
    }
    setPendingView(null);
  }, []);

  // Listen to browser back/forward (popstate when pushState is used on /guru) & custom home event
  useEffect(() => {
    const syncFromWindow = () => {
      if (typeof window === "undefined") return;
      handleUrlResolved(window.location.pathname, window.location.search);
    };

    const handleHomeNavigate = () => {
      setActiveView("home");
      setPendingView(null);
      try {
        window.history.pushState(null, "", "/guru");
      } catch {}
    };

    window.addEventListener("popstate", syncFromWindow);
    window.addEventListener("guru-navigate-home", handleHomeNavigate);
    return () => {
      window.removeEventListener("popstate", syncFromWindow);
      window.removeEventListener("guru-navigate-home", handleHomeNavigate);
    };
  }, [handleUrlResolved]);

  // Sync teacher classes from Supabase API once in persistent shell
  useEffect(() => {
    try {
      localStorage.removeItem("thinksy_guru_classes");
      localStorage.removeItem("thinksy_archived_classes");
      if (guruClassesStorageKey) {
        localStorage.setItem(
          guruClassesStorageKey,
          JSON.stringify(initialClasses || [])
        );
      }
      if (archivedClassesStorageKey) {
        localStorage.setItem(
          archivedClassesStorageKey,
          JSON.stringify(initialArchivedIds || [])
        );
      }
    } catch {}

    let cancelled = false;
    async function syncClassesFromServer() {
      try {
        const res = await fetch("/api/classroom/classes");
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;

        const serverAll = [
          ...(Array.isArray(data.classes) ? data.classes : []),
          ...(Array.isArray(data.archivedClasses) ? data.archivedClasses : []),
        ];
        const serverArchived: string[] = Array.isArray(data.archivedClassIds)
          ? data.archivedClassIds
          : [];

        setArchivedClassIds(serverArchived);
        setClasses(serverAll);
        setActiveClassId((prev) => {
          if (prev && serverAll.some((c) => c.id === prev)) return prev;
          return (
            serverAll.find((c) => !serverArchived.includes(c.id))?.id || prev
          );
        });

        try {
          if (guruClassesStorageKey) {
            localStorage.setItem(
              guruClassesStorageKey,
              JSON.stringify(serverAll)
            );
          }
          if (archivedClassesStorageKey) {
            localStorage.setItem(
              archivedClassesStorageKey,
              JSON.stringify(serverArchived)
            );
          }
        } catch {}
      } catch (err) {
        console.warn("[GURU SHELL SYNC CLASSES ERROR]", err);
      }
    }

    syncClassesFromServer();
    return () => {
      cancelled = true;
    };
  }, [
    guruClassesStorageKey,
    archivedClassesStorageKey,
    initialClasses,
    initialArchivedIds,
  ]);

  const handleNavigateRoute = useCallback(
    (view: GuruClassroomViewMode, targetHref: string) => {
      setIsMobileOpen(false);

      const isStandaloneRoute =
        targetHref.startsWith("/guru/siswa") ||
        targetHref.startsWith("/guru/rekapan") ||
        targetHref.startsWith("/guru/ujian") ||
        targetHref.startsWith("/guru/biaya") ||
        targetHref.startsWith("/guru/penilaian") ||
        targetHref.startsWith("/guru/soal");

      if (isStandaloneRoute) {
        const cleanTargetPath = targetHref.split("?")[0];
        if (pathname === cleanTargetPath) {
          if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
          return;
        }
        setPendingView(view);
        startTransition(() => {
          router.push(targetHref);
        });
        return;
      }

      // Target is a /guru internal view (home, calendar, presensi, archived, settings, or classId)
      const isNonClassView =
        view === "home" ||
        view === "calendar" ||
        view === "presensi" ||
        view === "archived" ||
        view === "settings";

      if (!isNonClassView) {
        setActiveClassId(view === "matematika" ? "mat-8" : view);
      }

      if (pathname === "/guru") {
        setPendingView(null);
        setActiveView(view);
        try {
          const url = new URL(window.location.href);
          url.pathname = "/guru";
          if (view === "home") {
            url.search = "";
          } else if (!isNonClassView) {
            url.search = `?class=${encodeURIComponent(view)}`;
          } else {
            url.search = `?view=${encodeURIComponent(view)}`;
          }
          window.history.pushState(null, "", url.toString());
        } catch {}
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else {
        setPendingView(view);
        setActiveView(view);
        startTransition(() => {
          router.push(targetHref);
        });
      }
    },
    [pathname, router]
  );

  const handleSelectView = useCallback(
    (view: GuruClassroomViewMode) => {
      if (view === "kelola_siswa") {
        handleNavigateRoute("kelola_siswa", "/guru/siswa");
        return;
      }
      if (view === "rekapan") {
        handleNavigateRoute("rekapan", "/guru/rekapan");
        return;
      }
      if (view === "ujian") {
        handleNavigateRoute("ujian", "/guru/ujian");
        return;
      }

      const isNonClassView =
        view === "home" ||
        view === "calendar" ||
        view === "presensi" ||
        view === "archived" ||
        view === "settings";

      const targetHref =
        view === "home"
          ? "/guru"
          : !isNonClassView
          ? `/guru?class=${encodeURIComponent(view)}`
          : `/guru?view=${encodeURIComponent(view)}`;

      handleNavigateRoute(view, targetHref);
    },
    [handleNavigateRoute]
  );

  const handleArchiveClass = useCallback(
    async (classId: string) => {
      const cleanId = (classId || "").toLowerCase();

      setArchivedClassIds((prev) => {
        const updated = Array.from(new Set([...prev, classId]));
        try {
          if (archivedClassesStorageKey) {
            localStorage.setItem(
              archivedClassesStorageKey,
              JSON.stringify(updated)
            );
          }
        } catch {}
        return updated;
      });

      try {
        await fetch("/api/classroom/classes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "archive", classId }),
        });
        notifyClassUpdated();
      } catch (err) {
        console.warn("[GURU ARCHIVE CLASS ERROR]", err);
      }

      try {
        const joinedStr = localStorage.getItem("thinksy_joined_classes");
        if (joinedStr) {
          const joined = JSON.parse(joinedStr);
          if (Array.isArray(joined)) {
            const filtered = joined.filter(
              (c: any) =>
                c.id?.toLowerCase() !== cleanId &&
                c.kode_kelas?.toLowerCase() !== cleanId &&
                c.subjectCode?.toLowerCase() !== cleanId &&
                !c.nama_kelas?.toLowerCase().includes(cleanId)
            );
            localStorage.setItem(
              "thinksy_joined_classes",
              JSON.stringify(filtered)
            );
            localStorage.setItem(
              "thinksy_permanent_classes",
              JSON.stringify(filtered)
            );
          }
        }
        localStorage.setItem(
          "thinksy_class_archived_event",
          JSON.stringify({ classId, timestamp: Date.now() })
        );
      } catch {}

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("thinksy_class_archived", { detail: { classId } })
        );
        window.dispatchEvent(
          new CustomEvent("thinksy_class_left", { detail: { classId } })
        );
      }

      showSuccessToast(
        "Mapel di-unenroll ke Arsip Mapel. Nilai kuis, ulangan, dan ujian mapel disembunyikan sementara (presensi sekolah tetap terjaga).",
        4000
      );
    },
    [archivedClassesStorageKey, showSuccessToast]
  );

  const handleRestoreClass = useCallback(
    async (classId: string) => {
      setArchivedClassIds((prev) => {
        const updated = prev.filter((id) => id !== classId);
        try {
          if (archivedClassesStorageKey) {
            localStorage.setItem(
              archivedClassesStorageKey,
              JSON.stringify(updated)
            );
          }
        } catch {}
        return updated;
      });

      try {
        await fetch("/api/classroom/classes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restore", classId }),
        });
        notifyClassUpdated();
      } catch (err) {
        console.warn("[GURU RESTORE CLASS ERROR]", err);
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("thinksy_class_restored", { detail: { classId } })
        );
        try {
          localStorage.setItem(
            "thinksy_class_restored_event",
            JSON.stringify({ classId, timestamp: Date.now() })
          );
        } catch {}
      }

      showSuccessToast(
        "Mapel berhasil dipulihkan ke daftar Teaching aktif.",
        4000
      );
    },
    [archivedClassesStorageKey, showSuccessToast]
  );

  const handleDeleteClass = useCallback(
    async (classId: string) => {
      const cleanId = (classId || "").toLowerCase();
      setClasses((prev) => {
        const updatedClasses = prev.filter(
          (c) =>
            c.id?.toLowerCase() !== cleanId &&
            c.kode_kelas?.toLowerCase() !== cleanId &&
            c.subjectCode?.toLowerCase() !== cleanId
        );
        try {
          if (guruClassesStorageKey) {
            localStorage.setItem(
              guruClassesStorageKey,
              JSON.stringify(updatedClasses)
            );
          }
        } catch {}
        return updatedClasses;
      });

      setArchivedClassIds((prev) => {
        const updated = prev.filter(
          (id) =>
            id?.toLowerCase() !== cleanId &&
            !cleanId.includes(id?.toLowerCase())
        );
        try {
          if (archivedClassesStorageKey) {
            localStorage.setItem(
              archivedClassesStorageKey,
              JSON.stringify(updated)
            );
          }
        } catch {}
        return updated;
      });

      try {
        await fetch(
          `/api/classroom/classes?id=${encodeURIComponent(classId)}`,
          { method: "DELETE" }
        );
      } catch (err) {
        console.warn("[GURU DELETE CLASS ERROR]", err);
      }

      try {
        const joinedStr = localStorage.getItem("thinksy_joined_classes");
        if (joinedStr) {
          const joined = JSON.parse(joinedStr);
          if (Array.isArray(joined)) {
            const filtered = joined.filter(
              (c: any) =>
                c.id?.toLowerCase() !== cleanId &&
                c.kode_kelas?.toLowerCase() !== cleanId &&
                c.subjectCode?.toLowerCase() !== cleanId &&
                !c.nama_kelas?.toLowerCase().includes(cleanId)
            );
            localStorage.setItem(
              "thinksy_joined_classes",
              JSON.stringify(filtered)
            );
            localStorage.setItem(
              "thinksy_permanent_classes",
              JSON.stringify(filtered)
            );
          }
        }
        localStorage.setItem(
          "thinksy_class_deleted_event",
          JSON.stringify({ classId, timestamp: Date.now() })
        );
      } catch {}

      notifyClassUpdated();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("thinksy_class_deleted", { detail: { classId } })
        );
      }

      showSuccessToast(
        "Mapel dan seluruh data asesmen terkait berhasil dihapus permanen (presensi sekolah tetap terjaga).",
        4000
      );
    },
    [archivedClassesStorageKey, guruClassesStorageKey, showSuccessToast]
  );

  const handleUpdateClass = useCallback(
    async (updatedClass: any) => {
      setClasses((prev) => {
        const next = prev.map((c) =>
          c.id === updatedClass.id ? { ...c, ...updatedClass } : c
        );
        try {
          if (guruClassesStorageKey) {
            localStorage.setItem(guruClassesStorageKey, JSON.stringify(next));
          }
        } catch {}
        return next;
      });

      try {
        await fetch("/api/classroom/classes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update",
            classId: updatedClass.id,
            updates: updatedClass,
          }),
        });
      } catch (err) {
        console.warn("[GURU UPDATE CLASS ERROR]", err);
      }

      notifyClassUpdated();
      showSuccessToast(
        `Banner mapel "${updatedClass.name}" berhasil diperbarui.`,
        3500
      );
    },
    [guruClassesStorageKey, showSuccessToast]
  );

  const handleCreateClass = useCallback(
    async (newClass: NewClassData) => {
      let savedClass: any = newClass;

      try {
        const res = await fetch("/api/classroom/classes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...newClass,
            teacherName,
            nama_guru: teacherName,
          }),
        });

        const resData = await res.json().catch(() => ({}));
        if (!res.ok) {
          showSuccessToast(
            resData?.error || "Gagal menyimpan mapel baru ke database.",
            5000
          );
          return;
        }

        if (resData?.class) {
          savedClass = resData.class;
        }
      } catch (err) {
        console.warn("[CREATE CLASS DB ERROR]", err);
        showSuccessToast(
          "Terjadi kesalahan jaringan saat menyimpan mapel ke database.",
          5000
        );
        return;
      }

      setClasses((prev) => {
        const updated = [
          savedClass,
          ...prev.filter((c) => c.id !== savedClass.id),
        ];
        try {
          if (guruClassesStorageKey) {
            localStorage.setItem(
              guruClassesStorageKey,
              JSON.stringify(updated)
            );
          }
        } catch {}
        return updated;
      });

      setActiveClassId(savedClass.id);

      try {
        localStorage.setItem(
          `thinksy_class_babs_${savedClass.id}`,
          JSON.stringify([])
        );
        notifyClassUpdated();
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("thinksy_class_created", {
              detail: { classItem: savedClass },
            })
          );
        }

        const existingTokens = JSON.parse(
          localStorage.getItem("thinksy_registered_class_codes") || "{}"
        );
        const tokenKey = String(
          savedClass.subjectCode || newClass.subjectCode
        ).toLowerCase();
        existingTokens[tokenKey] = {
          id: savedClass.id,
          nama_kelas: savedClass.name,
          nama_guru: teacherName,
          mata_pelajaran: savedClass.mapel,
          ruang: savedClass.room,
          kode_kelas: tokenKey,
          banner_color: savedClass.themeColor,
          banner_pattern: savedClass.bannerIllustration || "science",
          bannerPhotoUrl: savedClass.bannerPhotoUrl || "",
          bgGradient: savedClass.bgGradient,
        };
        localStorage.setItem(
          "thinksy_registered_class_codes",
          JSON.stringify(existingTokens)
        );
      } catch {}

      const tokenDisplay = String(
        savedClass.subjectCode || newClass.subjectCode
      ).toUpperCase();
      showSuccessToast(
        `Mapel "${savedClass.name}" berhasil disimpan ke database dengan Token: ${tokenDisplay}!`,
        5000
      );

      handleSelectView(savedClass.id);
    },
    [guruClassesStorageKey, handleSelectView, showSuccessToast, teacherName]
  );

  const displayedActiveView = pendingView || activeView;
  const activeSidebarClasses = classes.filter(
    (c) => !archivedClassIds.includes(c.id)
  );

  const contextValue: GuruShellContextValue = {
    isInsideShell: true,
    teacherProfile,
    classes,
    archivedClassIds,
    activeView,
    activeClassId,
    isNavigating,
    setActiveClassId,
    handleSelectView,
    handleNavigateRoute,
    handleCreateClass,
    handleArchiveClass,
    handleRestoreClass,
    handleDeleteClass,
    handleUpdateClass,
    openCreateClassModal: () => setIsCreateClassModalOpen(true),
    showSuccessToast,
  };

  return (
    <GuruShellContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <GuruUrlObserver onUrlResolved={handleUrlResolved} />
      </Suspense>

      <div className="min-h-screen bg-[#F8FAFD] text-slate-900 font-sans transition-colors duration-200">
        {/* Toast Notifikasi Global Guru */}
        {successToast && (
          <div className="fixed bottom-6 right-6 z-50 bg-[#041E49] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-blue-400/30 animate-in slide-in-from-bottom duration-200">
            <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 stroke-[3]" />
            </div>
            <span className="text-xs sm:text-sm font-semibold">
              {successToast}
            </span>
          </div>
        )}

        {/* 1. PERSISTENT TOP BAR */}
        <GuruClassroomTopBar
          onToggleSidebar={handleToggleSidebar}
          teacherName={teacherName}
          teacherEmail={teacherEmail}
          teacherPhoto={teacherPhoto}
          teacherRole={teacherRole}
          schoolName={schoolName}
          onOpenCreateClass={() => setIsCreateClassModalOpen(true)}
          onOpenCreateTask={() => {
            if (activeClassId) {
              handleSelectView(activeClassId);
            } else {
              setIsCreateClassModalOpen(true);
            }
          }}
          onOpenHelp={() => handleSelectView("settings")}
          onNavigateMenu={(view, href) => handleNavigateRoute(view, href)}
        />

        {/* 2. PERSISTENT SIDEBAR + DYNAMIC RIGHT CONTENT PANE */}
        <div className="flex pt-16 min-h-screen">
          <GuruClassroomSidebar
            isDesktopOpen={isDesktopOpen}
            isMobileOpen={isMobileOpen}
            activeView={displayedActiveView}
            onSelectView={handleSelectView}
            onNavigateRoute={handleNavigateRoute}
            classes={activeSidebarClasses}
            onCreateClassClick={() => setIsCreateClassModalOpen(true)}
            onCloseMobile={handleCloseMobile}
          />

          {/* Desktop Spacer synchronized with isDesktopOpen (SSR-safe, 0 CLS) */}
          <div
            className={`${
              isDesktopOpen ? "hidden lg:block" : "hidden"
            } w-68 sm:w-72 shrink-0 pointer-events-none`}
            aria-hidden="true"
          />

          {/* Mobile & Tablet Backdrop Overlay (< 1024px) */}
          {isMobileOpen && (
            <div
              onClick={handleCloseMobile}
              className="fixed inset-0 top-16 bg-black/40 z-20 lg:hidden backdrop-blur-xs transition-opacity cursor-pointer"
              aria-hidden="true"
            />
          )}

          {/* Right Content Pane: ONLY this pane shows loading when switching routes */}
          <main className="flex-1 min-w-0 px-3 sm:px-6 pt-3.5 sm:pt-5 pb-24 max-w-7xl mx-auto">
            {isNavigating ? (
              <RightPaneLoadingSkeleton label="Memuat menu pendidik..." />
            ) : (
              children
            )}
          </main>
        </div>

        {/* 3. PERSISTENT MODAL PEMBUATAN MAPEL BARU */}
        <CreateClassModal
          isOpen={isCreateClassModalOpen}
          onClose={() => setIsCreateClassModalOpen(false)}
          onCreateClass={handleCreateClass}
        />
      </div>
    </GuruShellContext.Provider>
  );
}
