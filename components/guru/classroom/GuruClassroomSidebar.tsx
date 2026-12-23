"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Calendar,
  Users,
  ChevronDown,
  ChevronUp,
  Plus,
  UserCheck,
  Layers,
  FileSpreadsheet,
} from "lucide-react";

export type GuruClassroomViewMode =
  | "home"
  | "calendar"
  | "kelola_siswa"
  | "presensi"
  | "ujian"
  | "rekapan"
  | "matematika"
  | string;

export interface SidebarClassItem {
  id: string;
  name: string;
  themeColor?: string;
  subjectCode?: string;
}

interface GuruClassroomSidebarProps {
  isOpen?: boolean;
  isDesktopOpen?: boolean;
  isMobileOpen?: boolean;
  activeView?: GuruClassroomViewMode;
  onSelectView?: (view: GuruClassroomViewMode) => void;
  onNavigateRoute?: (view: GuruClassroomViewMode, targetHref: string) => void;
  classes?: SidebarClassItem[];
  archivedCount?: number;
  onCreateClassClick?: () => void;
  className?: string;
  onCloseMobile?: () => void;
}

export default function GuruClassroomSidebar({
  isOpen = true,
  isDesktopOpen,
  isMobileOpen,
  activeView,
  onSelectView,
  onNavigateRoute,
  classes: classesProp,
  onCreateClassClick,
  onCloseMobile,
}: GuruClassroomSidebarProps) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const [isTeachingOpen, setIsTeachingOpen] = useState(true);

  // Muat daftar mapel milik guru yang login dari server (tanpa fallback hardcoded milik guru lain)
  const [internalClasses, setInternalClasses] = useState<SidebarClassItem[]>(() =>
    classesProp !== undefined ? classesProp : []
  );

  useEffect(() => {
    if (classesProp !== undefined) {
      setInternalClasses(classesProp);
      return;
    }

    let cancelled = false;
    const loadFromServer = async () => {
      try {
        const res = await fetch("/api/classroom/classes");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.classes)) {
          setInternalClasses(data.classes);
        }
      } catch {}
    };

    loadFromServer();
    window.addEventListener("thinksy_guru_classes_updated", loadFromServer);
    window.addEventListener("thinksy_class_created", loadFromServer);

    return () => {
      cancelled = true;
      window.removeEventListener("thinksy_guru_classes_updated", loadFromServer);
      window.removeEventListener("thinksy_class_created", loadFromServer);
    };
  }, [classesProp]);

  const displayClasses = classesProp !== undefined ? classesProp : internalClasses;
  const usesResponsiveShell =
    isDesktopOpen !== undefined || isMobileOpen !== undefined;

  if (!usesResponsiveShell && !isOpen) return null;

  const responsiveVisibilityClass = usesResponsiveShell
    ? `${isMobileOpen ? "flex" : "hidden"} ${
        isDesktopOpen !== false ? "lg:flex" : "lg:hidden"
      }`
    : "flex";

  // Penentuan menu aktif secara MUTUALLY EXCLUSIVE (Hanya tepat 1 item yang boleh aktif / biru)
  const currentActive = (() => {
    // 1. Jika prop activeView eksplisit dikirim oleh Persistent App Shell (termasuk optimistic pendingView saat transisi)
    if (activeView) {
      if (activeView === "matematika") return "mat-8";
      return activeView;
    }

    // 2. Rute halaman mandiri terpisah
    if (pathname.startsWith("/guru/siswa")) return "kelola_siswa";
    if (pathname.startsWith("/guru/rekapan")) return "rekapan";
    if (pathname.startsWith("/guru/ujian")) return "ujian";

    return "home";
  })();

  // Status aktif eksklusif - tidak akan pernah menumpuk lebih dari 1
  const isHome = currentActive === "home";
  const isCalendar = currentActive === "calendar";
  const isKelolaSiswa = currentActive === "kelola_siswa";
  const isPresensi = currentActive === "presensi";
  const isUjian = currentActive === "ujian";
  const isRekapan = currentActive === "rekapan";
  const isClassSelected = (clsId: string) => currentActive === clsId;

  const closeMobileOnly = () => {
    if (!onCloseMobile) return;
    if (usesResponsiveShell) {
      onCloseMobile();
    } else if (typeof window !== "undefined" && window.innerWidth < 1024) {
      onCloseMobile();
    }
  };

  const handleNavigate = (view: GuruClassroomViewMode, targetHref: string) => {
    closeMobileOnly();

    if (onNavigateRoute) {
      onNavigateRoute(view, targetHref);
      return;
    }

    // Rute halaman mandiri terpisah (Kelola Siswa, Rekapan, Ujian) - langsung navigasi 1 kali klik!
    const isStandaloneRoute =
      targetHref.startsWith("/guru/siswa") ||
      targetHref.startsWith("/guru/rekapan") ||
      targetHref.startsWith("/guru/ujian");

    if (isStandaloneRoute) {
      router.push(targetHref);
      return;
    }

    // Jika sedang berada di /guru dan ada handler internal onSelectView
    if (pathname === "/guru" && onSelectView) {
      onSelectView(view);
    } else {
      router.push(targetHref);
    }
  };

  return (
    <aside
      className={`fixed top-16 left-0 bottom-0 w-68 sm:w-72 bg-white border-r border-slate-200/80 z-30 ${responsiveVisibilityClass} flex-col select-none shadow-lg lg:shadow-none`}
    >
      <div className="flex-1 overflow-y-auto custom-scrollbar py-4 px-3 space-y-5">
        {/* SECTION 1: BERANDA */}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            BERANDA
          </div>
          <div className="space-y-1 pl-2.5">
            {/* 1. Home */}
            <button
              key={`home-${isHome ? "active" : "idle"}`}
              type="button"
              aria-current={isHome ? "page" : undefined}
              onClick={() => handleNavigate("home", "/guru")}
              className={`w-full py-2 px-3 flex items-center gap-3 text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                isHome
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <Home
                className={`w-4 h-4 shrink-0 ${
                  isHome ? "text-white" : "text-blue-600"
                }`}
              />
              <span className="truncate">Home</span>
            </button>

            {/* 2. Calendar */}
            <button
              key={`calendar-${isCalendar ? "active" : "idle"}`}
              type="button"
              aria-current={isCalendar ? "page" : undefined}
              onClick={() => handleNavigate("calendar", "/guru?view=calendar")}
              className={`w-full py-2 px-3 flex items-center gap-3 text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                isCalendar
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <Calendar
                className={`w-4 h-4 shrink-0 ${
                  isCalendar ? "text-white" : "text-slate-500"
                }`}
              />
              <span className="truncate">Calendar</span>
            </button>
          </div>
        </div>

        {/* SECTION 2: MANAJEMEN KELAS & ASESMEN */}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            MANAJEMEN KELAS
          </div>
          <div className="space-y-1 pl-2.5">
            {/* 3. Kelola Siswa (Realtime Badge) */}
            <button
              key={`kelola_siswa-${isKelolaSiswa ? "active" : "idle"}`}
              type="button"
              aria-current={isKelolaSiswa ? "page" : undefined}
              onClick={() => handleNavigate("kelola_siswa", "/guru/siswa")}
              className={`w-full py-2 px-3 flex items-center justify-between text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                isKelolaSiswa
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Users
                  className={`w-4 h-4 shrink-0 ${
                    isKelolaSiswa ? "text-white" : "text-slate-500"
                  }`}
                />
                <span className="truncate">Kelola Siswa</span>
              </div>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                  isKelolaSiswa
                    ? "bg-white/20 text-white"
                    : "bg-[#E8F0FE] text-[#1967D2]"
                }`}
              >
                Realtime
              </span>
            </button>

            {/* 4. Atur Presensi Siswa (Harian Badge) */}
            <button
              key={`presensi-${isPresensi ? "active" : "idle"}`}
              type="button"
              aria-current={isPresensi ? "page" : undefined}
              onClick={() => handleNavigate("presensi", "/guru?view=presensi")}
              className={`w-full py-2 px-3 flex items-center justify-between text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                isPresensi
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UserCheck
                  className={`w-4 h-4 shrink-0 ${
                    isPresensi ? "text-white" : "text-slate-500"
                  }`}
                />
                <span className="truncate">Atur Presensi Siswa</span>
              </div>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                  isPresensi
                    ? "bg-white/20 text-white"
                    : "bg-[#E6F4EA] text-[#137333]"
                }`}
              >
                Harian
              </span>
            </button>

            {/* 5. Kelola CBT (Ujian Badge) */}
            <button
              key={`ujian-${isUjian ? "active" : "idle"}`}
              type="button"
              aria-current={isUjian ? "page" : undefined}
              onClick={() => handleNavigate("ujian", "/guru/ujian")}
              className={`w-full py-2 px-3 flex items-center justify-between text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                isUjian
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Layers
                  className={`w-4 h-4 shrink-0 ${
                    isUjian ? "text-white" : "text-slate-500"
                  }`}
                />
                <span className="truncate">Kelola CBT</span>
              </div>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                  isUjian
                    ? "bg-white/20 text-white"
                    : "bg-[#FCE8E6] text-[#C5221F]"
                }`}
              >
                Ujian
              </span>
            </button>

            {/* 6. Rekapan */}
            <button
              key={`rekapan-${isRekapan ? "active" : "idle"}`}
              type="button"
              aria-current={isRekapan ? "page" : undefined}
              onClick={() => handleNavigate("rekapan", "/guru/rekapan")}
              className={`w-full py-2 px-3 flex items-center justify-between text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                isRekapan
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet
                  className={`w-4 h-4 shrink-0 ${
                    isRekapan ? "text-white" : "text-slate-500"
                  }`}
                />
                <span className="truncate">Rekapan</span>
              </div>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                  isRekapan
                    ? "bg-white/20 text-white"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                Nilai & Absen
              </span>
            </button>
          </div>
        </div>

        {/* SECTION 3: TEACHING (Accordion dengan border hierarki seperti Ruang Belajar Siswa) */}
        <div>
          <button
            type="button"
            onClick={() => setIsTeachingOpen((prev) => !prev)}
            className="w-full px-3 pb-1.5 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider hover:text-slate-600 transition cursor-pointer"
          >
            <span>TEACHING</span>
            {isTeachingOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {isTeachingOpen && (
            <div className="border-l-2 border-slate-100 ml-4 pl-2 space-y-1">
              {displayClasses.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-slate-400 italic">
                  Belum ada mapel yang dibuat
                </div>
              ) : (
                displayClasses.map((cls) => {
                  const isSelected = isClassSelected(cls.id);
                  const initial = cls.name.charAt(0).toUpperCase() || "M";

                  return (
                    <button
                      key={`${cls.id}-${isSelected ? "active" : "idle"}`}
                      type="button"
                      aria-current={isSelected ? "page" : undefined}
                      onClick={() => handleNavigate(cls.id, `/guru?class=${cls.id}`)}
                      className={`w-full py-2 px-3 flex items-center gap-2.5 text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                        isSelected
                          ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                          : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center shrink-0 ${
                          isSelected ? "bg-white text-[#4C75F2]" : "text-white"
                        }`}
                        style={
                          isSelected
                            ? undefined
                            : { backgroundColor: cls.themeColor || "#1967D2" }
                        }
                      >
                        {initial}
                      </div>
                      <span className="truncate">{cls.name}</span>
                    </button>
                  );
                })
              )}

              {/* + Buat Mapel Baru */}
              <button
                type="button"
                onClick={() => {
                  closeMobileOnly();
                  if (onCreateClassClick) {
                    onCreateClassClick();
                  } else {
                    router.push("/guru?action=create_class");
                  }
                }}
                className="w-full py-2 px-3 flex items-center gap-2.5 text-xs font-semibold rounded-xl bg-transparent text-[#0B57D0] hover:bg-blue-50/80 transition-colors duration-150 cursor-pointer text-left focus:outline-none"
              >
                <Plus className="w-4 h-4 shrink-0 text-[#0B57D0]" />
                <span>Buat Mapel Baru</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
