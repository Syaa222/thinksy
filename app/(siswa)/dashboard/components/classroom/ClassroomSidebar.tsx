"use client";

import { useState } from "react";
import {
  Calendar,
  GraduationCap,
  ClipboardCheck,
  Settings,
  ChevronDown,
  ChevronUp,
  BookOpen,
  UserCircle,
  Sparkles,
  HardDrive,
} from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { deduplicateClasses } from "../../types";

export type ClassroomViewMode =
  | "home"
  | "calendar"
  | "todo"
  | "doneline"
  | "archived"
  | "matematika"
  | "profil";

interface ClassroomSidebarProps {
  isOpen?: boolean;
  isDesktopOpen?: boolean;
  isMobileOpen?: boolean;
  activeView: ClassroomViewMode;
  onSelectView: (view: ClassroomViewMode) => void;
  onOpenSettings: () => void;
  onOpenProfile?: () => void;
  onCloseMobile?: () => void;
  todoCount?: number;
  studentName?: string;
  studentClass?: string;
  schoolName?: string;
  studentPhoto?: string | null;
  isActive?: boolean;
  enrolledClasses?: any[];
  selectedSubject?: string;
  selectedClassId?: string;
  onSelectSubjectClass?: (classId: string, subjectName: string) => void;
}

export default function ClassroomSidebar({
  isOpen = true,
  isDesktopOpen,
  isMobileOpen,
  activeView,
  onSelectView,
  onOpenSettings,
  onOpenProfile,
  onCloseMobile,
  todoCount,
  studentName = "Siswa",
  studentClass = "",
  schoolName = "SMK Muhammadiyah 1",
  studentPhoto,
  isActive = true,
  enrolledClasses = [],
  selectedSubject = "Matematika",
  selectedClassId,
  onSelectSubjectClass,
}: ClassroomSidebarProps) {
  const [isStudyRoomOpen, setIsStudyRoomOpen] = useState(true);
  const [isStudentActive, setIsStudentActive] = useState<boolean>(isActive);
  const { t } = useLanguage();

  const usesResponsiveShell =
    isDesktopOpen !== undefined || isMobileOpen !== undefined;

  if (!usesResponsiveShell && !isOpen) return null;

  const responsiveVisibilityClass = usesResponsiveShell
    ? `${
        isMobileOpen
          ? "flex animate-in fade-in slide-in-from-left-4 duration-200"
          : "hidden"
      } ${isDesktopOpen !== false ? "lg:flex lg:animate-none" : "lg:hidden"}`
    : "flex";

  const closeMobileOnly = () => {
    if (!onCloseMobile) return;
    if (usesResponsiveShell) {
      onCloseMobile();
    } else if (typeof window !== "undefined" && window.innerWidth < 1024) {
      onCloseMobile();
    }
  };

  const handleViewClick = (view: ClassroomViewMode) => {
    closeMobileOnly();
    onSelectView(view);
  };

  const rawName = studentName && studentName.trim() !== "" ? studentName.trim() : "Siswa Thinksy";
  const displayStudentName = rawName
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

  const initials = displayStudentName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();

  return (
    <aside
      className={`fixed top-16 left-0 bottom-0 z-30 w-68 sm:w-72 bg-white border-r border-slate-200/80 ${responsiveVisibilityClass} flex-col justify-between select-none shadow-lg lg:shadow-none`}
    >
      {/* 1. SCROLLABLE NAVIGATION ITEMS */}
      <div className="flex-1 overflow-y-auto custom-scrollbar py-4 px-3 space-y-5">
        {/* =================================================================== */}
        {/* SECTION 1: BERANDA                                                  */}
        {/* =================================================================== */}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {t.berandaSection || "BERANDA"}
          </div>
          {/* Tab sedikit menjorok (Level 1 Indent) */}
          <div className="space-y-1 pl-2.5">
            {/* Dashboard Siswa (Home) */}
            <button
              key={`home-${activeView === "home" ? "active" : "idle"}`}
              type="button"
              aria-current={activeView === "home" ? "page" : undefined}
              onClick={() => handleViewClick("home")}
              className={`w-full py-2 px-3 flex items-center gap-3 text-xs rounded-xl transition-colors duration-150 cursor-pointer focus:outline-none ${
                activeView === "home"
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <GraduationCap
                className={`w-4 h-4 shrink-0 ${
                  activeView === "home" ? "text-white" : "text-blue-600"
                }`}
              />
              <span className="truncate">{t.studentDashboard || "Dashboard Siswa"}</span>
            </button>

            {/* Agenda Akademik */}
            <button
              key={`calendar-${activeView === "calendar" ? "active" : "idle"}`}
              type="button"
              aria-current={activeView === "calendar" ? "page" : undefined}
              onClick={() => handleViewClick("calendar")}
              className={`w-full py-2 px-3 flex items-center gap-3 text-xs rounded-xl transition-colors duration-150 cursor-pointer focus:outline-none ${
                activeView === "calendar"
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <Calendar
                className={`w-4 h-4 shrink-0 ${
                  activeView === "calendar" ? "text-white" : "text-slate-500"
                }`}
              />
              <span className="truncate">{t.calendar}</span>
            </button>
          </div>
        </div>

        {/* =================================================================== */}
        {/* SECTION 2: RUANG BELAJAR / STUDY ROOM                               */}
        {/* =================================================================== */}
        <div>
          <button
            type="button"
            onClick={() => setIsStudyRoomOpen(!isStudyRoomOpen)}
            className="w-full px-3 pb-1.5 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider hover:text-slate-600 transition cursor-pointer"
          >
            <span>{t.studyRoom || "RUANG BELAJAR"}</span>
            {isStudyRoomOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {isStudyRoomOpen && (
            /* Tab LEBIH menjorok (Level 2 Indent dengan border pemandu hierarki) */
            <div className="border-l-2 border-slate-100 dark:border-slate-800 ml-4 pl-2 space-y-1">
              {/* Assignments & Tasks (Tugas & Ujian) */}
              <button
                key={`todo-${activeView === "todo" ? "active" : "idle"}`}
                type="button"
                aria-current={activeView === "todo" ? "page" : undefined}
                onClick={() => handleViewClick("todo")}
                className={`w-full py-2 px-3 flex items-center justify-between text-xs rounded-xl transition-colors duration-150 cursor-pointer focus:outline-none ${
                  activeView === "todo"
                    ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                    : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClipboardCheck
                    className={`w-4 h-4 shrink-0 ${
                      activeView === "todo" ? "text-white" : "text-slate-500"
                    }`}
                  />
                  <span className="truncate">{t.todo}</span>
                </div>
                {typeof todoCount === "number" && todoCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                      activeView === "todo"
                        ? "bg-white text-[#4C75F2]"
                        : "bg-blue-600 text-white"
                    }`}
                  >
                    {todoCount}
                  </span>
                )}
              </button>

              {/* Dynamic Enrolled Classes List (Matematika, IPA, Coding, dll.) */}
              {(() => {
                const rawList = Array.isArray(enrolledClasses) ? enrolledClasses : [];
                const displayList = deduplicateClasses(rawList);
                if (displayList.length === 0) {
                  return (
                    <div className="px-3 py-2 text-[11px] text-slate-400 italic">
                      Belum ada mapel aktif
                    </div>
                  );
                }

                return displayList.map((cls: any, idx: number) => {
                  const rawName = (cls.nama_kelas || cls.name || "").toLowerCase();
                  const rawSubj = (cls.mata_pelajaran || cls.mapel || "").toLowerCase();
                  const isIpa = rawName.includes("ipa") || rawSubj.includes("ipa");
                  const isCoding = rawName.includes("coding") || rawSubj.includes("coding") || rawName.includes("informatika");
                  const subjectKey = cls.mata_pelajaran || cls.mapel || cls.nama_kelas || (isIpa ? "IPA" : isCoding ? "Coding" : "Matematika");
                  const isSelected =
                    activeView === "matematika" &&
                    ((selectedClassId && cls.id && selectedClassId === cls.id) ||
                      selectedSubject === subjectKey ||
                      (isIpa ? selectedSubject === "IPA" : false) ||
                      (isCoding ? selectedSubject === "Coding" : false));

                  const badgeLetter = (cls.nama_kelas || cls.mata_pelajaran || (isIpa ? "I" : isCoding ? "C" : "M")).charAt(0).toUpperCase();
                  const badgeBg = isIpa
                    ? isSelected
                      ? "bg-white text-emerald-600"
                      : "bg-emerald-600 text-white"
                    : isCoding
                    ? isSelected
                      ? "bg-white text-blue-600"
                      : "bg-blue-600 text-white"
                    : isSelected
                    ? "bg-white text-[#4C75F2]"
                    : "bg-blue-600 text-white";

                  const tagBg = isIpa
                    ? isSelected
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 text-emerald-700"
                    : isCoding
                    ? isSelected
                      ? "bg-white/20 text-white"
                      : "bg-blue-100 text-blue-700"
                    : isSelected
                    ? "bg-white/20 text-white"
                    : "bg-blue-100 text-blue-700";

                  const title = cls.nama_kelas || (isIpa ? "IPA (Ilmu Pengetahuan Alam)" : isCoding ? "Coding" : t.mathGrade8);

                  return (
                    <button
                      key={`${cls.id || idx}-${isSelected ? "active" : "idle"}`}
                      type="button"
                      aria-current={isSelected ? "page" : undefined}
                      onClick={() => {
                        closeMobileOnly();
                        if (onSelectSubjectClass) {
                          onSelectSubjectClass(cls.id, subjectKey);
                        } else {
                          onSelectView("matematika");
                        }
                      }}
                      className={`w-full py-2 px-3 flex items-center justify-between text-xs rounded-xl transition-colors duration-150 cursor-pointer focus:outline-none ${
                        isSelected
                          ? isIpa
                            ? "bg-emerald-600 text-white shadow-xs font-semibold"
                            : "bg-[#4C75F2] text-white shadow-xs font-semibold"
                          : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center shrink-0 ${badgeBg}`}
                        >
                          {badgeLetter}
                        </div>
                        <span className="truncate text-xs">
                          {title}
                        </span>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${tagBg}`}
                      >
                        {isIpa ? "Lab Sains" : "Kurikulum Merdeka"}
                      </span>
                    </button>
                  );
                });
              })()}
            </div>
          )}
        </div>

        {/* =================================================================== */}
        {/* SECTION 2B: RUANG FILE -> DONELINE                                  */}
        {/* =================================================================== */}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            RUANG FILE
          </div>
          <div className="border-l-2 border-slate-100 dark:border-slate-800 ml-4 pl-2 space-y-1">
            <button
              key={`doneline-${activeView === "doneline" ? "active" : "idle"}`}
              type="button"
              aria-current={activeView === "doneline" ? "page" : undefined}
              onClick={() => handleViewClick("doneline")}
              className={`w-full py-2 px-3 flex items-center gap-2.5 text-xs rounded-xl transition-colors duration-150 cursor-pointer focus:outline-none ${
                activeView === "doneline"
                  ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
                  : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
              }`}
            >
              <HardDrive
                className={`w-4 h-4 shrink-0 ${
                  activeView === "doneline" ? "text-white" : "text-blue-600"
                }`}
              />
              <span className="truncate">Doneline</span>
            </button>
          </div>
        </div>

        {/* =================================================================== */}
        {/* SECTION 3: PROFIL SISWA (PENGATURAN DETAIL SEMENTARA DIHILANGKAN)   */}
        {/* =================================================================== */}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {t.myProfile || "PROFIL SISWA"}
          </div>
          {/* Tab sedikit menjorok (Level 1 Indent) */}
          <div className="space-y-1 pl-2.5">
            {/* Profil Saya */}
            <button
              key={`profil-${activeView === "profil" ? "active" : "idle"}`}
              type="button"
              aria-current={activeView === "profil" ? "page" : undefined}
              onClick={() => {
                handleViewClick("profil");
              }}
              className={`w-full py-2.5 px-3 flex items-center gap-3 text-xs font-medium rounded-xl transition-colors duration-150 cursor-pointer focus:outline-none ${
                activeView === "profil"
                  ? "bg-blue-600 text-white font-bold shadow-md shadow-blue-600/25"
                  : "bg-transparent text-slate-600 hover:bg-slate-100"
              }`}
            >
              <UserCircle
                className={`w-4 h-4 shrink-0 ${
                  activeView === "profil" ? "text-white" : "text-slate-500"
                }`}
              />
              <span className="truncate">{t.myProfile || "Profil Saya"}</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
