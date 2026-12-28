"use client";

import { useState } from "react";
import {
  LayoutDashboard,
  Calendar,
  Database,
  Layers,
  Settings,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Users,
  DoorOpen,
  FileCheck2,
  HardDrive,
} from "lucide-react";

export type AdminNavView =
  | "dashboard"
  | "calendar"
  | "data_siswa"
  | "data_guru"
  | "management_class"
  | "management_ruangan"
  | "management_ujian"
  | "doneline"
  | "pengaturan";

interface AdminSidebarProps {
  isOpen?: boolean;
  isDesktopOpen?: boolean;
  isMobileOpen?: boolean;
  activeView: AdminNavView;
  onSelectView: (view: AdminNavView) => void;
  onCloseMobile?: () => void;
}

export default function AdminSidebar({
  isOpen = true,
  isDesktopOpen,
  isMobileOpen,
  activeView,
  onSelectView,
  onCloseMobile,
}: AdminSidebarProps) {
  const [isManagementDataOpen, setIsManagementDataOpen] = useState(true);

  const usesResponsiveShell =
    isDesktopOpen !== undefined || isMobileOpen !== undefined;

  if (!usesResponsiveShell && !isOpen) return null;

  const responsiveVisibilityClass = usesResponsiveShell
    ? `${isMobileOpen ? "flex" : "hidden"} ${
        isDesktopOpen !== false ? "lg:flex" : "lg:hidden"
      }`
    : "flex";

  const closeMobileOnly = () => {
    if (!onCloseMobile) return;
    if (usesResponsiveShell) {
      onCloseMobile();
    } else if (typeof window !== "undefined" && window.innerWidth < 1024) {
      onCloseMobile();
    }
  };

  const handleSelect = (view: AdminNavView) => {
    closeMobileOnly();
    onSelectView(view);
  };

  const isDataActive = activeView === "data_siswa" || activeView === "data_guru";

  const renderItem = (
    id: AdminNavView,
    label: string,
    Icon: typeof LayoutDashboard,
    accentWhenIdle = false
  ) => {
    const isActive = activeView === id;
    return (
      <button
        key={`${id}-${isActive ? "active" : "idle"}`}
        type="button"
        aria-current={isActive ? "page" : undefined}
        onClick={() => handleSelect(id)}
        className={`w-full py-2 px-3 flex items-center gap-3 text-xs rounded-xl transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
          isActive
            ? "bg-[#4C75F2] text-white shadow-xs font-semibold"
            : "bg-transparent text-slate-600 hover:bg-slate-100 font-medium"
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${
            isActive
              ? "text-white"
              : accentWhenIdle
              ? "text-blue-600"
              : "text-slate-500"
          }`}
        />
        <span className="truncate">{label}</span>
      </button>
    );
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
            {renderItem("dashboard", "Dashboard", LayoutDashboard, true)}
            {renderItem("calendar", "Calendar", Calendar)}
          </div>
        </div>

        {/* SECTION 2: MANAGEMENT DATA (Accordion dengan border pemandu hierarki seperti Siswa) */}
        <div>
          <button
            type="button"
            onClick={() => {
              const nextOpen = !isManagementDataOpen;
              setIsManagementDataOpen(nextOpen);
              if (nextOpen && !isDataActive) {
                handleSelect("data_siswa");
              }
            }}
            className="w-full px-3 pb-1.5 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider hover:text-slate-600 transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Database className="w-3 h-3 text-slate-400 shrink-0" />
              <span>MANAGEMENT DATA</span>
            </span>
            {isManagementDataOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {isManagementDataOpen && (
            <div className="border-l-2 border-slate-100 ml-4 pl-2 space-y-1">
              {renderItem("data_siswa", "Data Siswa", GraduationCap)}
              {renderItem("data_guru", "Data Guru", Users)}
            </div>
          )}
        </div>

        {/* SECTION 3: OPERASIONAL SEKOLAH */}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            OPERASIONAL SEKOLAH
          </div>
          <div className="space-y-1 pl-2.5">
            {renderItem("management_class", "Management Class", Layers)}
            {renderItem("management_ruangan", "Management Ruangan", DoorOpen)}
            {renderItem("management_ujian", "Kelola Ujian & Soal", FileCheck2)}
          </div>
        </div>

        {/* SECTION 3B: RUANG FILE -> DONELINE */}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            RUANG FILE
          </div>
          <div className="border-l-2 border-slate-100 ml-4 pl-2 space-y-1">
            {renderItem("doneline", "Doneline", HardDrive, true)}
          </div>
        </div>

        {/* SECTION 4: PENGATURAN (Terpisah & sejajar menjorok ke depan) */}
        <div className="pt-2 border-t border-slate-100">
          {renderItem("pengaturan", "Pengaturan", Settings)}
        </div>
      </div>
    </aside>
  );
}
