"use client";

import { useState } from "react";
import AdminTopBar from "@/components/admin/AdminTopBar";
import AdminSidebar, { AdminNavView } from "@/components/admin/AdminSidebar";
import AdminDashboardHomeView from "@/components/admin/AdminDashboardHomeView";
import AdminDataSiswaView from "@/components/admin/AdminDataSiswaView";
import AdminDataGuruView from "@/components/admin/AdminDataGuruView";
import AdminCalendarView from "@/components/admin/AdminCalendarView";
import AdminManagementClassView from "@/components/admin/AdminManagementClassView";
import AdminRuanganView from "@/components/admin/AdminRuanganView";
import AdminUjianManagementView from "@/components/admin/AdminUjianManagementView";
import AdminPengaturanView from "@/components/admin/AdminPengaturanView";
import DonelineDriveView from "@/components/doneline/DonelineDriveView";
import { useAdminShell } from "@/components/admin/AdminAppShell";
import { Settings } from "lucide-react";

interface AdminProfileProps {
  id: string;
  nama_lengkap: string;
  email: string;
  foto_url?: string | null;
  peran: string;
  sekolahNama?: string;
}

export default function AdminDashboardClient({
  adminProfile: propProfile,
}: {
  adminProfile: AdminProfileProps;
}) {
  const shell = useAdminShell();
  const [localActiveView, setLocalActiveView] =
    useState<AdminNavView>("dashboard");
  const [isDesktopOpen, setIsDesktopOpen] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [focusedScheduleKelasId, setFocusedScheduleKelasId] =
    useState<string>("all");

  const adminProfile = shell?.adminProfile || propProfile;
  const activeView = shell ? shell.activeView : localActiveView;
  const handleSelectView = (v: AdminNavView) => {
    if (shell) {
      shell.handleSelectView(v);
    } else {
      setLocalActiveView(v);
    }
  };

  const content =
    activeView === "dashboard" ? (
      <AdminDashboardHomeView
        schoolNameFallback={adminProfile.sekolahNama || "SMK Muhammadiyah 1"}
        onNavigateView={handleSelectView}
      />
    ) : activeView === "calendar" ? (
      <AdminCalendarView initialKelasId={focusedScheduleKelasId} />
    ) : activeView === "management_class" ? (
      <AdminManagementClassView
        onOpenScheduleForClass={(kelasId) => {
          setFocusedScheduleKelasId(kelasId);
          handleSelectView("calendar");
        }}
      />
    ) : activeView === "management_ruangan" ? (
      <AdminRuanganView />
    ) : activeView === "management_ujian" ? (
      <AdminUjianManagementView />
    ) : activeView === "doneline" ? (
      <DonelineDriveView />
    ) : activeView === "data_siswa" ? (
      <AdminDataSiswaView />
    ) : activeView === "data_guru" ? (
      <AdminDataGuruView />
    ) : (
      <AdminPengaturanView />
    );

  // Saat berada di bawah app/(admin)/admin/layout.tsx (Persistent AdminAppShell),
  // render hanya area konten sebelah kanan agar sidebar & topbar tetap diam.
  if (shell) {
    return content;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans">
      <AdminTopBar
        onToggleSidebar={() => {
          if (typeof window !== "undefined" && window.innerWidth < 1024) {
            setIsMobileOpen((prev) => !prev);
          } else {
            setIsDesktopOpen((prev) => !prev);
          }
        }}
        adminName={adminProfile.nama_lengkap}
        adminEmail={adminProfile.email}
        adminPhoto={adminProfile.foto_url}
        adminRoleLabel="Admin Sekolah"
        schoolName={adminProfile.sekolahNama || "SMK Muhammadiyah 1"}
        onLogoClick={() => handleSelectView("dashboard")}
      />

      <div className="flex pt-16 min-h-screen">
        <AdminSidebar
          isDesktopOpen={isDesktopOpen}
          isMobileOpen={isMobileOpen}
          activeView={activeView}
          onSelectView={handleSelectView}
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
            className="fixed inset-0 top-16 bg-black/40 z-20 lg:hidden backdrop-blur-xs transition-opacity cursor-pointer"
            aria-hidden="true"
          />
        )}

        <main className="flex-1 min-w-0 px-3 sm:px-6 pt-5 pb-20 max-w-7xl mx-auto">
          {content}
        </main>
      </div>
    </div>
  );
}
