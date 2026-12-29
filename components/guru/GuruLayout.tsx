"use client";

import { useState, useEffect } from "react";
import GuruClassroomTopBar from "@/components/guru/classroom/GuruClassroomTopBar";
import GuruClassroomSidebar, {
  GuruClassroomViewMode,
  SidebarClassItem,
} from "@/components/guru/classroom/GuruClassroomSidebar";
import { useGuruShell } from "@/components/guru/GuruAppShell";

export type GuruNavView =
  | "beranda"
  | "home"
  | "calendar"
  | "kelola_siswa"
  | "presensi"
  | "ujian"
  | "rekapan"
  | "matematika"
  | "manajemen_siswa"
  | "manajemen_kelas"
  | "pengelolaan"
  | "pengaturan"
  | string;

interface GuruLayoutProps {
  children: React.ReactNode;
  userProfile?: {
    nama_lengkap: string;
    email: string;
    peran: string;
  };
  activeView?: GuruNavView;
  onViewChange?: (view: GuruNavView) => void;
  classes?: SidebarClassItem[];
}

export default function GuruLayout({
  children,
  userProfile,
  activeView,
  classes,
}: GuruLayoutProps) {
  const shell = useGuruShell();

  // Ketika halaman berada di bawah app/(guru)/guru/layout.tsx (Persistent GuruAppShell),
  // jangan pernah me-render ulang TopBar atau Sidebar agar sidebar 100% stay di tempat.
  if (shell) {
    return <>{children}</>;
  }

  return (
    <StandaloneGuruLayoutFallback
      userProfile={userProfile}
      activeView={activeView}
      classes={classes}
    >
      {children}
    </StandaloneGuruLayoutFallback>
  );
}

function StandaloneGuruLayoutFallback({
  children,
  userProfile,
  activeView,
  classes,
}: GuruLayoutProps) {
  const [isDesktopOpen, setIsDesktopOpen] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [sidebarClasses, setSidebarClasses] = useState<SidebarClassItem[]>(
    () => (Array.isArray(classes) ? classes : [])
  );

  useEffect(() => {
    if (Array.isArray(classes)) {
      setSidebarClasses(classes);
      return;
    }

    let cancelled = false;
    async function loadGuruClasses() {
      try {
        const res = await fetch("/api/classroom/classes");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.classes)) {
          setSidebarClasses(data.classes);
        }
      } catch {}
    }

    loadGuruClasses();
    window.addEventListener("thinksy_guru_classes_updated", loadGuruClasses);
    window.addEventListener("thinksy_class_created", loadGuruClasses);
    return () => {
      cancelled = true;
      window.removeEventListener(
        "thinksy_guru_classes_updated",
        loadGuruClasses
      );
      window.removeEventListener("thinksy_class_created", loadGuruClasses);
    };
  }, [classes]);

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsMobileOpen((prev) => !prev);
    } else {
      setIsDesktopOpen((prev) => !prev);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans">
      <GuruClassroomTopBar
        onToggleSidebar={handleToggleSidebar}
        teacherName={userProfile?.nama_lengkap || "Ibu Siti Rahmawati, M.Pd."}
        teacherEmail={userProfile?.email || "siti.rahmawati@sekolah.sch.id"}
      />

      <div className="flex pt-16 min-h-screen">
        <GuruClassroomSidebar
          isDesktopOpen={isDesktopOpen}
          isMobileOpen={isMobileOpen}
          activeView={activeView as GuruClassroomViewMode}
          classes={sidebarClasses}
          onCloseMobile={() => setIsMobileOpen(false)}
        />

        <div
          className={`${
            isDesktopOpen ? "hidden lg:block" : "hidden"
          } w-68 sm:w-72 shrink-0 pointer-events-none`}
          aria-hidden="true"
        />

        {isMobileOpen && (
          <div
            onClick={() => setIsMobileOpen(false)}
            className="fixed inset-0 top-16 bg-black/40 z-20 lg:hidden backdrop-blur-xs transition-opacity cursor-pointer" aria-hidden="true"
          />
        )}

        <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 pb-24 max-w-7xl mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
