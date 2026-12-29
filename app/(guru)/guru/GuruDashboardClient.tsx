"use client";

import ManagementKelasTabScreen from "@/components/guru/ManagementKelasTabScreen";
import GuruClassroomHomeView from "@/components/guru/classroom/GuruClassroomHomeView";
import GuruClassroomCalendarView from "@/components/guru/classroom/GuruClassroomCalendarView";
import GuruClassroomArchivedView from "@/components/guru/classroom/GuruClassroomArchivedView";
import GuruClassroomPresensiView from "@/components/guru/classroom/GuruClassroomPresensiView";
import { useGuruShell } from "@/components/guru/GuruAppShell";
import { Settings } from "lucide-react";

export interface TeacherProfileProps {
  id: string;
  nama_lengkap: string;
  email: string;
  foto_url?: string | null;
  peran?: string;
  sekolahNama?: string;
}

export default function GuruDashboardClient({
  teacherProfile: propProfile,
  initialClasses = [],
  initialArchivedIds = [],
}: {
  teacherProfile?: TeacherProfileProps;
  initialClasses?: any[];
  initialArchivedIds?: string[];
}) {
  const shell = useGuruShell();

  const teacherProfile = shell?.teacherProfile || propProfile;
  const teacherName = teacherProfile?.nama_lengkap || "Pendidik Thinksy";
  const teacherEmail = teacherProfile?.email || "guru@sekolah.sch.id";
  const teacherPhoto = teacherProfile?.foto_url || "/images/foto-guru.jpg";
  const schoolName = teacherProfile?.sekolahNama || "SMK Muhammadiyah 1";
  const teacherRole = "Wali Kelas & Guru Pengampu";

  const classes = shell ? shell.classes : initialClasses;
  const archivedClassIds = shell ? shell.archivedClassIds : initialArchivedIds;
  const activeView = shell ? shell.activeView : "home";
  const activeClassId =
    shell?.activeClassId ||
    classes.find((c) => !archivedClassIds.includes(c.id))?.id ||
    "";

  const handleSelectView = (view: string) => {
    shell?.handleSelectView(view);
  };

  if (activeView === "home") {
    return (
      <GuruClassroomHomeView
        classes={classes}
        archivedClassIds={archivedClassIds}
        onArchiveClass={(id) => shell?.handleArchiveClass(id)}
        onDeleteClass={(id) => shell?.handleDeleteClass(id)}
        onViewArchived={() => handleSelectView("archived")}
        onOpenClass={(classId) => {
          shell?.setActiveClassId(classId);
          handleSelectView(classId);
        }}
        onOpenGrades={(classId) => {
          if (classId) shell?.setActiveClassId(classId);
          handleSelectView(classId || activeClassId);
        }}
        onCreateClassClick={() => shell?.openCreateClassModal()}
        onUpdateClass={(updated) => shell?.handleUpdateClass(updated)}
      />
    );
  }

  if (activeView === "presensi") {
    return (
      <GuruClassroomPresensiView
        onBackToTeaching={() => handleSelectView("home")}
      />
    );
  }

  if (activeView === "calendar") {
    return (
      <GuruClassroomCalendarView
        classes={classes}
        onBackToClass={() => handleSelectView(activeClassId || "home")}
      />
    );
  }

  if (activeView === "archived") {
    return (
      <GuruClassroomArchivedView
        archivedClasses={classes.filter((c) => archivedClassIds.includes(c.id))}
        onRestoreClass={(id) => shell?.handleRestoreClass(id)}
        onDeleteClass={(id) => shell?.handleDeleteClass(id)}
        onBackToTeaching={() => handleSelectView("home")}
      />
    );
  }

  if (activeView === "settings") {
    return (
      <div className="space-y-6 animate-in fade-in duration-150 max-w-2xl">
        <div className="flex items-center gap-3 pb-2 border-b border-slate-200/80">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-200 text-[#5574EA] flex items-center justify-center font-bold">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-normal text-slate-800 font-sans tracking-tight">
              Settings
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Pengaturan akun dan notifikasi pendidik
            </p>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-2xs space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-blue-50 border-2 border-slate-200 shrink-0">
              <img
                src={teacherPhoto}
                alt={teacherName}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {teacherName}
              </h3>
              <p className="text-xs text-slate-500">
                {teacherRole} • {schoolName}
              </p>
              <p className="text-xs text-blue-600 font-medium mt-0.5">
                {teacherEmail}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3 text-xs text-slate-700">
            <div className="flex items-center justify-between">
              <span>Notifikasi Email saat siswa mengumpulkan tugas</span>
              <span className="font-bold text-emerald-600">Aktif</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Komentar publik di stream kelas</span>
              <span className="font-bold text-emerald-600">Diizinkan</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (
    activeView === "kelola_siswa" ||
    activeView === "rekapan" ||
    activeView === "ujian"
  ) {
    return (
      <div className="py-24 flex flex-col items-center justify-center text-slate-500 gap-3">
        <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-medium">Mengarahkan ke halaman...</span>
      </div>
    );
  }

  return (
    <ManagementKelasTabScreen
      selectedClassId={activeClassId}
      customClasses={classes}
      onNavigateView={(view) => {
        if (view === "pengaturan") handleSelectView("settings");
      }}
      onUpdateClass={(updated) => shell?.handleUpdateClass(updated)}
    />
  );
}
