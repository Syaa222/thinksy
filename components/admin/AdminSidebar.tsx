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
} from "lucide-react";

export type AdminNavView =
  | "dashboard"
  | "calendar"
  | "data_siswa"
  | "data_guru"
  | "management_class"
  | "management_ruangan"
  | "management_ujian"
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
    Icon: typeof LayoutDashboard
  ) => {
    const isActive = activeView === id;
    return (
      <button
        key={`${id}-${isActive ? "active" : "idle"}`}
        type="button"
        aria-current={isActive ? "page" : undefined}
        onClick={() => handleSelect(id)}
        style={
          isActive
            ? { backgroundColor: "#D3E3FD", color: "#041E49" }
            : undefined
        }
        className={`w-full flex items-center gap-4 px-6 py-3 rounded-r-full text-sm transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
          isActive
            ? "font-semibold"
            : "bg-transparent text-[#444746] hover:bg-slate-100/80 font-medium"
        }`}
      >
        <Icon
          className={`w-5 h-5 shrink-0 ${
            isActive ? "text-[#041E49]" : "text-[#444746]"
          }`}
        />
        <span className="truncate">{label}</span>
      </button>
    );
  };

  return (
    <aside
      className={`fixed top-16 left-0 bottom-0 w-68 sm:w-72 bg-white border-r border-slate-200/80 z-30 ${responsiveVisibilityClass} flex-col py-3 select-none overflow-y-auto shadow-lg lg:shadow-none`}
    >
      <div className="space-y-1 pr-3">
        {renderItem("dashboard", "Dashboard", LayoutDashboard)}
        {renderItem("calendar", "Calendar", Calendar)}

        {/* Management Data (Accordion dengan sub-tab menjorok ke dalam) */}
        <div className="pt-0.5">
          <button
            key={`management-data-${isDataActive && !isManagementDataOpen ? "active" : "idle"}`}
            type="button"
            onClick={() => {
              const nextOpen = !isManagementDataOpen;
              setIsManagementDataOpen(nextOpen);
              if (nextOpen && !isDataActive) {
                handleSelect("data_siswa");
              }
            }}
            style={
              isDataActive && !isManagementDataOpen
                ? { backgroundColor: "#D3E3FD", color: "#041E49" }
                : undefined
            }
            className={`w-full flex items-center justify-between px-6 py-3 rounded-r-full text-sm transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
              isDataActive && !isManagementDataOpen
                ? "font-semibold"
                : "bg-transparent text-[#444746] hover:bg-slate-100/80 font-medium"
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <Database
                className={`w-5 h-5 shrink-0 ${
                  isDataActive ? "text-[#041E49]" : "text-[#444746]"
                }`}
              />
              <span className="truncate">Management Data</span>
            </div>
            {isManagementDataOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {isManagementDataOpen && (
            <div className="space-y-1 pt-0.5">
              <button
                key={`data-siswa-${activeView === "data_siswa" ? "active" : "idle"}`}
                type="button"
                aria-current={activeView === "data_siswa" ? "page" : undefined}
                onClick={() => handleSelect("data_siswa")}
                style={
                  activeView === "data_siswa"
                    ? { backgroundColor: "#D3E3FD", color: "#041E49" }
                    : undefined
                }
                className={`w-full flex items-center gap-3.5 pl-12 pr-6 py-2.5 rounded-r-full text-sm transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                  activeView === "data_siswa"
                    ? "font-semibold"
                    : "bg-transparent text-[#444746] hover:bg-slate-100/80 font-medium"
                }`}
              >
                <GraduationCap
                  className={`w-4 h-4 shrink-0 ${
                    activeView === "data_siswa" ? "text-[#041E49]" : "text-[#444746]"
                  }`}
                />
                <span className="truncate">Data Siswa</span>
              </button>

              <button
                key={`data-guru-${activeView === "data_guru" ? "active" : "idle"}`}
                type="button"
                aria-current={activeView === "data_guru" ? "page" : undefined}
                onClick={() => handleSelect("data_guru")}
                style={
                  activeView === "data_guru"
                    ? { backgroundColor: "#D3E3FD", color: "#041E49" }
                    : undefined
                }
                className={`w-full flex items-center gap-3.5 pl-12 pr-6 py-2.5 rounded-r-full text-sm transition-colors duration-150 cursor-pointer text-left focus:outline-none ${
                  activeView === "data_guru"
                    ? "font-semibold"
                    : "bg-transparent text-[#444746] hover:bg-slate-100/80 font-medium"
                }`}
              >
                <Users
                  className={`w-4 h-4 shrink-0 ${
                    activeView === "data_guru" ? "text-[#041E49]" : "text-[#444746]"
                  }`}
                />
                <span className="truncate">Data Guru</span>
              </button>
            </div>
          )}
        </div>

        {renderItem("management_class", "Management Class", Layers)}
        {renderItem("management_ruangan", "Management Ruangan", DoorOpen)}
        {renderItem("management_ujian", "Kelola Ujian & Soal", FileCheck2)}
        {renderItem("pengaturan", "Pengaturan", Settings)}
      </div>
    </aside>
  );
}
