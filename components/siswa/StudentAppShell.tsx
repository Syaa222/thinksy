"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useTransition,
  Suspense,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRealtimeDashboard } from "@/hooks/useRealtimeDashboard";
import ClassroomTopBar from "@/app/(siswa)/dashboard/components/classroom/ClassroomTopBar";
import ClassroomSidebar, {
  ClassroomViewMode,
} from "@/app/(siswa)/dashboard/components/classroom/ClassroomSidebar";
import AttendanceModal from "@/app/(siswa)/dashboard/components/attendance/AttendanceModal";
import UatDevMenu from "@/app/(siswa)/dashboard/components/attendance/UatDevMenu";
import StudentNotesModal from "@/app/(siswa)/dashboard/components/modals/StudentNotesModal";
import JoinClassModal from "@/app/(siswa)/dashboard/components/modals/JoinClassModal";
import StudentProfileModal from "@/app/(siswa)/dashboard/components/modals/StudentProfileModal";
import HelpCenterModal from "@/app/(siswa)/dashboard/components/modals/HelpCenterModal";
import ToastNotification from "@/app/(siswa)/dashboard/components/modals/ToastNotification";
import RightPaneLoadingSkeleton from "@/components/layout/RightPaneLoadingSkeleton";
import {
  SekolahData,
  NoteItem,
  NotificationItem,
  ToastNotificationData,
  deduplicateClasses,
} from "@/app/(siswa)/dashboard/types";
import {
  getStoredStudentProfile,
  getStoredThemeMode,
  getStoredThemeColor,
  getStoredLanguage,
  applyTheme,
  StudentCardProfile,
  DEFAULT_STUDENT_PHOTO,
  FEMALE_STUDENT_PHOTO,
} from "@/lib/student-settings";

export interface StudentShellUserProfile {
  id?: string;
  nama_lengkap: string;
  email: string;
  peran: string;
  poin: number;
  streak: number;
  isCheckedIn: boolean;
  checkInTime: string | null;
  checkInStatus?: string | null;
  tingkat_kelas?: number;
  nama_kelas?: string;
  kelas_id?: string | null;
  wali_kelas_nama?: string | null;
  nisn?: string | null;
  nis?: string | null;
  jurusan?: string | null;
  tahun_ajaran?: string | null;
  foto_url?: string | null;
  jenis_kelamin?: string | null;
  tempat_tgl_lahir?: string | null;
}

export interface StudentShellContextValue {
  isInsideShell: true;
  classroomView: ClassroomViewMode;
  selectedSubjectClass: string;
  selectedClassId: string;
  enrolledClasses: any[];
  profileState: StudentCardProfile;
  isDarkMode: boolean;
  todoCount: number;
  isCheckedIn: boolean;
  checkInTime: string | null;
  checkInStatus: string | null;
  mockTime: string | null;
  notifications: NotificationItem[];
  notes: NoteItem[];
  isNavigating: boolean;
  setTodoCount: (count: number) => void;
  setProfileState: React.Dispatch<React.SetStateAction<StudentCardProfile>>;
  setEnrolledClasses: React.Dispatch<React.SetStateAction<any[]>>;
  handleSelectClassroomView: (view: ClassroomViewMode) => void;
  handleOpenClassSubject: (classId?: string, subjectName?: string) => void;
  handleLeaveClass: (classId: string, className: string) => Promise<void>;
  handleCancelLeaveRequest: (classId: string) => Promise<void>;
  openJoinClassModal: () => void;
  openNotesModal: () => void;
  openHelpModal: () => void;
  openAttendanceModal: () => void;
  showToast: (toast: ToastNotificationData) => void;
}

const StudentShellContext = createContext<StudentShellContextValue | null>(
  null
);

export function useStudentShell() {
  return useContext(StudentShellContext);
}

function resolveStudentViewFromUrl(
  pathname: string,
  searchStr: string
): {
  view: ClassroomViewMode;
  classId?: string;
  subject?: string;
} {
  if (pathname.startsWith("/ujian")) {
    return { view: "todo" };
  }
  if (pathname.startsWith("/schedule")) {
    return { view: "calendar" };
  }

  const params = new URLSearchParams(searchStr);
  const tabParam = params.get("tab") || params.get("view");
  const classParam = params.get("class") || undefined;
  const subjectParam = params.get("subject") || undefined;

  if (tabParam === "todo") return { view: "todo" };
  if (tabParam === "calendar") return { view: "calendar" };
  if (tabParam === "profil" || tabParam === "profile") {
    return { view: "profil" };
  }
  if (tabParam === "archived") return { view: "archived" };
  if (tabParam === "matematika" || tabParam === "stream" || classParam) {
    return {
      view: "matematika",
      classId: classParam,
      subject: subjectParam,
    };
  }
  return { view: "home" };
}

function StudentUrlObserver({
  onUrlResolved,
}: {
  onUrlResolved: (pathname: string, searchStr: string) => void;
}) {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const searchStr = searchParams ? searchParams.toString() : "";

  useEffect(() => {
    onUrlResolved(pathname, searchStr);
  }, [pathname, searchStr, onUrlResolved]);

  return null;
}

export default function StudentAppShell({
  children,
  userProfile,
  sekolahData,
  initialClasses = [],
  initialTodoCount = 0,
}: {
  children: React.ReactNode;
  userProfile: StudentShellUserProfile;
  sekolahData: SekolahData | null;
  initialClasses?: any[];
  initialTodoCount?: number;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const [isNavigating, startTransition] = useTransition();

  // Persistent Sidebar State:
  // Desktop (>= 1024px) starts OPEN from SSR frame 0 (no close-then-reopen or slide-in flash!)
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

  const [classroomView, setClassroomView] = useState<ClassroomViewMode>(() => {
    if (typeof window !== "undefined") {
      return resolveStudentViewFromUrl(
        window.location.pathname,
        window.location.search
      ).view;
    }
    return resolveStudentViewFromUrl(pathname, "").view;
  });
  const [selectedSubjectClass, setSelectedSubjectClass] =
    useState<string>("Matematika");
  const [selectedClassId, setSelectedClassId] = useState<string>("mat-8");

  const [pendingView, setPendingView] = useState<ClassroomViewMode | null>(
    null
  );
  const [pendingClassId, setPendingClassId] = useState<string | null>(null);
  const [pendingSubject, setPendingSubject] = useState<string | null>(null);

  const [todoCount, setTodoCount] = useState<number>(initialTodoCount);
  const [isDarkMode, setIsDarkMode] = useState(false);

  const [profileState, setProfileState] = useState<StudentCardProfile>(() => {
    const defaultPhoto =
      userProfile?.jenis_kelamin === "Perempuan"
        ? FEMALE_STUDENT_PHOTO
        : DEFAULT_STUDENT_PHOTO;
    return getStoredStudentProfile({
      nama_lengkap: userProfile?.nama_lengkap || "Siswa Thinksy",
      nama_kelas: userProfile?.nama_kelas || "",
      nis: userProfile?.nis || "260481",
      nisn: userProfile?.nisn || "0089247182",
      jurusan: userProfile?.nama_kelas || userProfile?.jurusan || "",
      tahun_ajaran: userProfile?.tahun_ajaran || "2026/2027",
      foto_url: userProfile?.foto_url || defaultPhoto,
      tempat_tgl_lahir:
        userProfile?.tempat_tgl_lahir || "Gunungkidul, 12 Agustus 2010",
      jenis_kelamin: userProfile?.jenis_kelamin || "Laki-laki",
      agama: "Islam",
    });
  });

  const [isCheckedIn, setIsCheckedIn] = useState<boolean>(
    userProfile?.isCheckedIn || false
  );
  const [checkInTime, setCheckInTime] = useState<string | null>(
    userProfile?.checkInTime || null
  );
  const [checkInStatus, setCheckInStatus] = useState<string | null>(
    userProfile?.checkInStatus || null
  );

  const [mockTime, setMockTime] = useState<string | null>(null);
  const [isDevMenuOpen, setIsDevMenuOpen] = useState(false);

  // Modals State
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [isJoinClassModalOpen, setIsJoinClassModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [toastNotification, setToastNotification] =
    useState<ToastNotificationData | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([
    {
      id: "n1",
      judul: "Rangkuman Fotosintesis & Kloroplas",
      konten:
        "Fotosintesis terjadi di membran tilakoid kloroplas memanfaatkan energi foton cahaya matahari...",
      mata_pelajaran: "IPA Biologi",
      dibuat_pada: "31 Agustus 2026",
    },
    {
      id: "n2",
      judul: "Persiapan Ujian Matematika (Pythagoras)",
      konten:
        "Segitiga siku-siku memenuhi c^2 = a^2 + b^2. Tripel pythagoras populer: (3,4,5), (5,12,13), (7,24,25), (8,15,17).",
      mata_pelajaran: "Matematika",
      dibuat_pada: "30 Agustus 2026",
    },
  ]);

  const joinedClassesStorageKey = userProfile?.id
    ? `thinksy_joined_classes_${userProfile.id}`
    : null;
  const pendingUnenrollStorageKey = userProfile?.id
    ? `thinksy_pending_unenroll_classes_${userProfile.id}`
    : null;

  const [enrolledClasses, setEnrolledClasses] = useState<any[]>(() =>
    deduplicateClasses(initialClasses || [])
  );

  const studentName =
    userProfile?.nama_lengkap &&
    userProfile.nama_lengkap.trim() !== "" &&
    userProfile.nama_lengkap !== "Siswa Thinksy"
      ? userProfile.nama_lengkap
      : profileState.nama_lengkap || "Siswa Thinksy";
  const studentEmail = userProfile?.email || "siswa@sekolah.sch.id";
  const studentPhoto =
    profileState.foto_url || userProfile?.foto_url || DEFAULT_STUDENT_PHOTO;

  useEffect(() => {
    if (!isNavigating) {
      setPendingView(null);
      setPendingClassId(null);
      setPendingSubject(null);
    }
  }, [isNavigating, pathname]);

  const handleUrlResolved = useCallback((curPath: string, searchStr: string) => {
    const resolved = resolveStudentViewFromUrl(curPath, searchStr);
    setClassroomView(resolved.view);
    if (resolved.classId) {
      setSelectedClassId(resolved.classId);
    }
    if (resolved.subject) {
      setSelectedSubjectClass(resolved.subject);
    }
    setPendingView(null);
    setPendingClassId(null);
    setPendingSubject(null);
  }, []);

  useEffect(() => {
    const syncFromWindow = () => {
      if (typeof window === "undefined") return;
      handleUrlResolved(window.location.pathname, window.location.search);
    };
    window.addEventListener("popstate", syncFromWindow);
    return () => window.removeEventListener("popstate", syncFromWindow);
  }, [handleUrlResolved]);

  const removeClassById = useCallback(
    (classIdOrCode: string) => {
      if (!classIdOrCode) return;
      const clean = classIdOrCode.toLowerCase().trim();

      setEnrolledClasses((prev) => {
        const next = prev.filter((c: any) => {
          const cId = (c.id || "").toLowerCase().trim();
          const cCode = (c.kode_kelas || c.subjectCode || "")
            .toLowerCase()
            .trim();
          if (cId === clean || (cCode && cCode === clean)) return false;
          return true;
        });

        const dedupedNext = deduplicateClasses(next);
        try {
          if (joinedClassesStorageKey) {
            localStorage.setItem(
              joinedClassesStorageKey,
              JSON.stringify(dedupedNext)
            );
          }
        } catch {}
        return dedupedNext;
      });

      setSelectedSubjectClass((prevSubj) => {
        const prevClean = (prevSubj || "").toLowerCase().trim();
        if (prevClean === clean) {
          setClassroomView("home");
          return "Matematika";
        }
        return prevSubj;
      });
    },
    [joinedClassesStorageKey]
  );

  // Sync enrolled classes & class lifecycle events once in persistent shell
  useEffect(() => {
    try {
      localStorage.removeItem("thinksy_permanent_classes");
      localStorage.removeItem("thinksy_joined_classes");
      if (joinedClassesStorageKey) {
        localStorage.setItem(
          joinedClassesStorageKey,
          JSON.stringify(deduplicateClasses(initialClasses || []))
        );
      }
    } catch {}

    let cancelled = false;
    async function syncClassesWithServer() {
      try {
        const [enrolledRes, classesRes] = await Promise.all([
          fetch("/api/siswa/gabung-kelas"),
          fetch("/api/classroom/classes"),
        ]);
        if (cancelled) return;

        let serverUserClasses: any[] | null = null;
        if (enrolledRes.ok) {
          const enrolledJson = await enrolledRes.json();
          if (Array.isArray(enrolledJson.classes)) {
            serverUserClasses = enrolledJson.classes;
          }
        }

        if (classesRes.ok) {
          const data = await classesRes.json();
          const deletedIds: string[] = (data.deletedClassIds || []).map(
            (d: string) => d.toLowerCase().trim()
          );
          const archivedIds: string[] = (data.archivedClassIds || []).map(
            (a: string) => a.toLowerCase().trim()
          );
          const inactiveIds = new Set([...deletedIds, ...archivedIds]);

          setEnrolledClasses((prev) => {
            const baseList =
              serverUserClasses !== null ? serverUserClasses : prev;
            const activePrev = baseList.filter((c: any) => {
              const cId = (c.id || "").toLowerCase().trim();
              const cCode = (c.kode_kelas || c.subjectCode || "")
                .toLowerCase()
                .trim();
              if (cId && inactiveIds.has(cId)) return false;
              if (cCode && inactiveIds.has(cCode)) return false;
              return true;
            });

            if (data.classes && Array.isArray(data.classes)) {
              data.classes.forEach((sc: any) => {
                const scId = (sc.id || "").toLowerCase().trim();
                const scCode = (sc.kode_kelas || sc.subjectCode || "")
                  .toLowerCase()
                  .trim();
                const targetIdx = activePrev.findIndex((c: any) => {
                  const cId = (c.id || "").toLowerCase().trim();
                  const cCode = (c.kode_kelas || c.subjectCode || "")
                    .toLowerCase()
                    .trim();
                  return (scId && cId === scId) || (scCode && cCode === scCode);
                });
                if (targetIdx !== -1) {
                  activePrev[targetIdx] = {
                    ...activePrev[targetIdx],
                    nama_kelas:
                      sc.nama_kelas || sc.name || activePrev[targetIdx].nama_kelas,
                    nama_guru:
                      sc.nama_guru ||
                      sc.teacherName ||
                      activePrev[targetIdx].nama_guru,
                    foto_guru: sc.foto_guru || activePrev[targetIdx].foto_guru,
                    mata_pelajaran:
                      sc.mata_pelajaran ||
                      sc.mapel ||
                      activePrev[targetIdx].mata_pelajaran,
                    banner_color:
                      sc.banner_color ||
                      sc.themeColor ||
                      activePrev[targetIdx].banner_color,
                    banner_pattern:
                      sc.banner_pattern ||
                      sc.bannerIllustration ||
                      activePrev[targetIdx].banner_pattern,
                    bgGradient: sc.bgGradient || activePrev[targetIdx].bgGradient,
                  };
                }
              });
            }

            const cleaned = deduplicateClasses(activePrev);
            try {
              if (joinedClassesStorageKey) {
                localStorage.setItem(
                  joinedClassesStorageKey,
                  JSON.stringify(cleaned)
                );
              }
            } catch {}
            return cleaned;
          });
        }
      } catch {}
    }

    syncClassesWithServer();

    const handleClassJoined = (e: any) => {
      if (e.detail?.classData) {
        setEnrolledClasses((prev) =>
          deduplicateClasses([e.detail.classData, ...prev])
        );
      }
    };
    const handleClassRemoved = (e: any) => {
      if (e.detail?.classId) removeClassById(e.detail.classId);
    };
    const handleUnenrollRejected = (e: any) => {
      const classId = e.detail?.classId;
      const className = e.detail?.className || "Mapel";
      if (classId) {
        try {
          if (pendingUnenrollStorageKey) {
            const pending = JSON.parse(
              localStorage.getItem(pendingUnenrollStorageKey) || "[]"
            );
            const nextPending = pending.filter((id: string) => id !== classId);
            localStorage.setItem(
              pendingUnenrollStorageKey,
              JSON.stringify(nextPending)
            );
          }
        } catch {}
        const isEn = getStoredLanguage() === "en";
        setToastNotification({
          show: true,
          title: isEn ? "Request Declined" : "Permintaan Ditolak",
          message: isEn
            ? `Teacher declined your request to leave ${className}. You remain enrolled.`
            : `Guru menolak permintaan keluar dari mapel ${className}. Anda tetap terdaftar di mapel ini.`,
          time: isEn ? "Just now" : "Baru saja",
          type: "info",
        });
      }
    };
    const handleStorageChange = (e: StorageEvent) => {
      if (
        (e.key === "thinksy_class_archived_event" ||
          e.key === "thinksy_class_deleted_event" ||
          e.key === "thinksy_unenroll_approved_event") &&
        e.newValue
      ) {
        try {
          const data = JSON.parse(e.newValue);
          if (data.classId) removeClassById(data.classId);
        } catch {}
      }
    };

    window.addEventListener("thinksy_class_joined", handleClassJoined);
    window.addEventListener("thinksy_class_left", handleClassRemoved);
    window.addEventListener("thinksy_class_archived", handleClassRemoved);
    window.addEventListener("thinksy_class_deleted", handleClassRemoved);
    window.addEventListener("thinksy_unenroll_approved", handleClassRemoved);
    window.addEventListener(
      "thinksy_unenroll_rejected",
      handleUnenrollRejected
    );
    window.addEventListener("storage", handleStorageChange);

    return () => {
      cancelled = true;
      window.removeEventListener("thinksy_class_joined", handleClassJoined);
      window.removeEventListener("thinksy_class_left", handleClassRemoved);
      window.removeEventListener("thinksy_class_archived", handleClassRemoved);
      window.removeEventListener("thinksy_class_deleted", handleClassRemoved);
      window.removeEventListener(
        "thinksy_unenroll_approved",
        handleClassRemoved
      );
      window.removeEventListener(
        "thinksy_unenroll_rejected",
        handleUnenrollRejected
      );
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [
    initialClasses,
    joinedClassesStorageKey,
    pendingUnenrollStorageKey,
    removeClassById,
  ]);

  // Theme, Profile, Presensi, Notes, Notifications & MockTime initialization
  const fetchNotifications = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (userProfile?.id) params.set("studentId", userProfile.id);
      if (studentName) params.set("studentName", studentName);

      const res = await fetch(`/api/siswa/notifikasi?${params.toString()}`);
      let serverNotifs: NotificationItem[] = [];
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.notifications)) {
          serverNotifs = data.notifications;
        }
      }

      let localNotifs: any[] = [];
      try {
        const raw = localStorage.getItem("thinksy_student_notifications");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localNotifs = parsed.filter((item: any) => {
              if (item.isBroadcastAll) return true;
              if (!item.studentName && !item.studentId) return true;
              if (
                item.studentId &&
                userProfile?.id &&
                item.studentId === userProfile.id
              )
                return true;
              if (
                item.studentName &&
                studentName &&
                (item.studentName.toLowerCase().trim() ===
                  studentName.toLowerCase().trim() ||
                  studentName
                    .toLowerCase()
                    .includes(item.studentName.toLowerCase().trim()) ||
                  item.studentName
                    .toLowerCase()
                    .includes(studentName.toLowerCase().trim()))
              )
                return true;
              return false;
            });
          }
        }
      } catch {}

      const combined = [...localNotifs, ...serverNotifs];
      const seen = new Set<string>();
      const merged: NotificationItem[] = [];
      for (const item of combined) {
        const key = String(item.id);
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(item);
        }
      }
      setNotifications(merged);
    } catch {}
  }, [studentName, userProfile?.id]);

  useEffect(() => {
    try {
      const storedProfile = getStoredStudentProfile({
        nama_lengkap: userProfile?.nama_lengkap,
        nama_kelas: userProfile?.nama_kelas,
        nis: userProfile?.nis || undefined,
        nisn: userProfile?.nisn || undefined,
        jurusan: userProfile?.jurusan || undefined,
        tahun_ajaran: userProfile?.tahun_ajaran || undefined,
        foto_url: userProfile?.foto_url || undefined,
      });
      if (
        userProfile?.nama_lengkap &&
        userProfile.nama_lengkap.trim() !== "" &&
        userProfile.nama_lengkap !== "Siswa Thinksy"
      ) {
        storedProfile.nama_lengkap = userProfile.nama_lengkap;
      }
      setProfileState(storedProfile);

      const mode = getStoredThemeMode();
      const color = getStoredThemeColor();
      setIsDarkMode(mode === "dark" || mode === "dim");
      applyTheme(mode, color);

      const savedMock = localStorage.getItem("thinksy_mock_time") || null;
      if (savedMock) setMockTime(savedMock);
    } catch {}

    const handleProfileChange = (e: any) => {
      if (e.detail) setProfileState(e.detail);
    };
    const handleThemeChange = (e: any) => {
      if (e.detail?.mode) {
        setIsDarkMode(e.detail.mode === "dark" || e.detail.mode === "dim");
      }
    };
    const handleMockTimeSync = () => {
      try {
        setMockTime(localStorage.getItem("thinksy_mock_time") || null);
      } catch {}
    };

    window.addEventListener("thinksy_profile_change", handleProfileChange);
    window.addEventListener("thinksy_theme_change", handleThemeChange);
    window.addEventListener("thinksy_mock_time_change", handleMockTimeSync);
    window.addEventListener("storage", handleMockTimeSync);

    // Fetch Presensi, Notes & Notifications
    (async () => {
      try {
        const res = await fetch("/api/siswa/presensi");
        if (res.ok) {
          const data = await res.json();
          if (data.isCheckedIn) {
            setIsCheckedIn(true);
            setCheckInTime(data.checkInTime || null);
            setCheckInStatus(data.status || "Hadir (Tepat Waktu)");
          }
        }
      } catch {}

      try {
        const res = await fetch("/api/siswa/catatan");
        if (res.ok) {
          const data = await res.json();
          if (data.notes && data.notes.length > 0) {
            setNotes(
              data.notes.map((n: any) => ({
                id: n.id,
                judul: n.judul,
                konten: n.konten,
                mata_pelajaran: n.mata_pelajaran || "Umum",
                dibuat_pada: new Date(n.dibuat_pada).toLocaleDateString(
                  "id-ID",
                  { day: "numeric", month: "long", year: "numeric" }
                ),
              }))
            );
          }
        }
      } catch {}
    })();

    fetchNotifications();

    return () => {
      window.removeEventListener("thinksy_profile_change", handleProfileChange);
      window.removeEventListener("thinksy_theme_change", handleThemeChange);
      window.removeEventListener(
        "thinksy_mock_time_change",
        handleMockTimeSync
      );
      window.removeEventListener("storage", handleMockTimeSync);
    };
  }, [
    fetchNotifications,
    userProfile?.foto_url,
    userProfile?.jurusan,
    userProfile?.nama_kelas,
    userProfile?.nama_lengkap,
    userProfile?.nis,
    userProfile?.nisn,
    userProfile?.tahun_ajaran,
  ]);

  const { broadcastEvent } = useRealtimeDashboard((event) => {
    if (
      event.type === "ATTENDANCE_VERIFIED" ||
      event.type === "ATTENDANCE_CHECKIN"
    ) {
      setIsCheckedIn(true);
      setCheckInStatus(event.payload?.status || "Hadir (Terverifikasi)");
      if (event.payload?.waktu_masuk) {
        setCheckInTime(
          new Date(event.payload.waktu_masuk).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          }) + " WIB"
        );
      }
      setToastNotification({
        show: true,
        title: "Presensi Terverifikasi 🎉",
        message:
          "Kehadiran Anda telah disetujui resmi oleh Guru di dashboard!",
        time: "Baru saja",
        type: "success",
      });
    } else if (event.type === "ESSAY_GRADED") {
      fetchNotifications();
      setToastNotification({
        show: true,
        title: "Nilai Tugas Diverifikasi Guru 📝",
        message: "Guru telah memeriksa jawaban tugas Anda! Poin bertambah +20.",
        time: "Baru saja",
        type: "success",
      });
    } else if (event.type === "SOAL_PUBLISHED") {
      fetchNotifications();
      setToastNotification({
        show: true,
        title: "Soal Latihan Baru Diterbitkan! ✨",
        message: "Guru baru saja menambahkan soal latihan baru di Bank Soal.",
        time: "Baru saja",
        type: "info",
      });
    } else if (
      event.type === "NOTIFICATION_RECEIVED" ||
      (event as any).type === "TASK_REMINDER"
    ) {
      const payload = event.payload || {};
      const targetId =
        payload.user_id || payload.targetUserId || payload.studentId;
      const targetName = payload.studentName || payload.nama_lengkap;
      const targetNisn = payload.nisn;
      const title =
        payload.judul || payload.title || "🔔 Pengingat Tugas dari Guru";
      const desc =
        payload.pesan ||
        payload.desc ||
        "Guru mengingatkan Anda untuk segera menyelesaikan tugas yang belum dikumpulkan.";
      const linkUrl = payload.link_url || "/?tab=todo";

      const isTarget =
        payload.isBroadcastAll === true ||
        !targetId ||
        targetId === userProfile?.id ||
        (targetName &&
          studentName &&
          (targetName.toLowerCase().trim() ===
            studentName.toLowerCase().trim() ||
            studentName
              .toLowerCase()
              .includes(targetName.toLowerCase().trim()) ||
            targetName
              .toLowerCase()
              .includes(studentName.toLowerCase().trim()))) ||
        (targetNisn && profileState.nisn && targetNisn === profileState.nisn);

      if (isTarget) {
        const notifId = payload.id || `notif-${Date.now()}`;
        setNotifications((prev) => [
          {
            id: notifId,
            title,
            desc,
            time: "Baru saja",
            type: (payload.type as any) || (payload.tipe as any) || "warning",
            dibaca: false,
            link_url: linkUrl,
          },
          ...prev.filter((n) => String(n.id) !== String(notifId)),
        ]);
        setToastNotification({
          show: true,
          title,
          message: desc,
          time: "Baru saja",
          type: "warning",
        });
        fetchNotifications();
      }
    }
  });

  // Time & Presensi Helpers
  const getEffectiveCurrentTime = useCallback(() => {
    if (mockTime) return mockTime;
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return formatter.format(now);
  }, [mockTime]);

  const getEffectiveMinutes = useCallback(() => {
    const timeStr = getEffectiveCurrentTime();
    const normalized = timeStr.replace(".", ":");
    const [h, m] = normalized.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  }, [getEffectiveCurrentTime]);

  const getCutoffMinutes = useCallback(() => {
    if (sekolahData?.jam_tutup) {
      const [h, m] = sekolahData.jam_tutup.split(":").map(Number);
      if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
    }
    return 480;
  }, [sekolahData?.jam_tutup]);

  const getLateMinutes = useCallback(() => {
    const lateStr = sekolahData?.jam_terlambat || sekolahData?.jam_masuk;
    if (lateStr) {
      const [h, m] = lateStr.split(":").map(Number);
      if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
    }
    return 435;
  }, [sekolahData?.jam_terlambat, sekolahData?.jam_masuk]);

  const isPresensiClosed = useCallback(
    () => getEffectiveMinutes() > getCutoffMinutes(),
    [getCutoffMinutes, getEffectiveMinutes]
  );

  const isPresensiLate = useCallback(
    () =>
      getEffectiveMinutes() > getLateMinutes() &&
      getEffectiveMinutes() <= getCutoffMinutes(),
    [getCutoffMinutes, getEffectiveMinutes, getLateMinutes]
  );

  const handleStartAttendance = useCallback(() => {
    if (isPresensiClosed()) {
      const activeTime = getEffectiveCurrentTime();
      const tutupLabel = (sekolahData?.jam_tutup || "08:00").substring(0, 5);
      setToastNotification({
        show: true,
        title: "Presensi Ditutup (Status: Alpha)",
        message: `Batas waktu presensi telah berakhir (Pukul >${tutupLabel} WIB). Status kehadiran Anda tercatat Alpha. Silakan hubungi wali kelas Anda untuk konfirmasi status kehadiran.`,
        time: `${activeTime} WIB`,
        type: "alpha",
      });
      return;
    }
    setIsAttendanceModalOpen(true);
  }, [getEffectiveCurrentTime, isPresensiClosed]);

  const handleAttendanceSuccess = useCallback(
    (data: {
      waktu: string;
      status: string;
      poinReward: number;
      streak?: number;
      poinTotal?: number;
    }) => {
      setIsCheckedIn(true);
      setCheckInTime(data.waktu);
      setCheckInStatus(data.status);

      setToastNotification({
        show: true,
        title: `Presensi Berhasil (${data.status})!`,
        message: `Kehadiran Anda dicatat resmi pukul ${data.waktu} WIB di portal akademik.`,
        time: `${data.waktu} WIB`,
        type: "success",
      });

      setNotifications((prev) => [
        {
          id: Date.now(),
          title: `Presensi Berhasil (${data.status})`,
          desc: `Kehadiran tercatat resmi pukul ${data.waktu} WIB.`,
          time: "Baru saja",
          type: "urgent",
        },
        ...prev,
      ]);

      broadcastEvent("ATTENDANCE_CHECKIN", {
        studentName,
        time: data.waktu,
        status: data.status,
      });
    },
    [broadcastEvent, studentName]
  );

  const handleMarkAllNotificationsAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, dibaca: true })));
    try {
      await fetch("/api/siswa/notifikasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_all_read",
          studentId: userProfile?.id,
          studentName,
        }),
      });
    } catch {}
  }, [studentName, userProfile?.id]);

  const handleCreateNote = useCallback(
    async (judul: string, konten: string, mata_pelajaran: string) => {
      const newNoteObj: NoteItem = {
        id: Date.now().toString(),
        judul,
        konten,
        mata_pelajaran,
        dibuat_pada: new Date().toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      };
      setNotes((prev) => [newNoteObj, ...prev]);

      try {
        await fetch("/api/siswa/catatan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ judul, konten, mata_pelajaran }),
        });
      } catch {}
    },
    []
  );

  const handleDeleteNote = useCallback(async (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    try {
      await fetch(`/api/siswa/catatan?id=${id}`, { method: "DELETE" });
    } catch {}
  }, []);

  const handleShareNoteToForum = useCallback(
    (title: string, content: string, subject: string) => {
      const sharedNotePost = {
        id: `post-note-${Date.now()}`,
        authorName: studentName,
        authorAvatarText: (studentName || "S").charAt(0).toUpperCase(),
        authorAvatarColor: "bg-blue-600",
        timeAgo: "Baru saja",
        text: `📌 [Catatan Belajar Siswa - ${subject}]\n${title}\n\n${content}`,
        subjectTag: "mat-8",
        comments: [],
      };

      try {
        const existingNotes = JSON.parse(
          localStorage.getItem("thinksy_shared_notes") || "[]"
        );
        localStorage.setItem(
          "thinksy_shared_notes",
          JSON.stringify([sharedNotePost, ...existingNotes])
        );
      } catch {}

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("thinksy_note_shared", {
            detail: sharedNotePost,
          })
        );
      }

      setToastNotification({
        show: true,
        title: "Catatan Dibagikan ke Mapel!",
        message:
          "Catatan belajar Anda berhasil dibagikan ke forum mapel dan terintegrasi di dashboard guru pengampu.",
        time: "Baru saja",
        type: "info",
      });
    },
    [studentName]
  );

  const handleJoinClassSuccess = useCallback(
    (newClass: any) => {
      const rawName = (newClass.nama_kelas || newClass.name || "").toLowerCase();
      const rawSubj = (
        newClass.mata_pelajaran ||
        newClass.mapel ||
        ""
      ).toLowerCase();

      const isIpa = rawName.includes("ipa") || rawSubj.includes("ipa");
      const isCoding =
        rawName.includes("coding") ||
        rawSubj.includes("coding") ||
        rawName.includes("informatika") ||
        rawSubj.includes("informatika");

      const effectiveMapel =
        newClass.mata_pelajaran ||
        newClass.mapel ||
        (isIpa
          ? "IPA"
          : isCoding
          ? "Coding"
          : newClass.nama_kelas || newClass.name || "Matematika");

      const formattedClass = {
        id: newClass.id || `class-${Date.now()}`,
        nama_kelas: newClass.nama_kelas || newClass.name || effectiveMapel,
        nama_guru:
          newClass.nama_guru || newClass.teacherName || "Guru Pengampu",
        foto_guru: newClass.foto_guru || "/images/foto-guru.jpg",
        mata_pelajaran: effectiveMapel,
        ruang:
          newClass.ruang ||
          newClass.room ||
          (isIpa ? "Lab IPA" : isCoding ? "Lab Komputer" : "Ruang RPL"),
        kode_kelas:
          newClass.kode_kelas ||
          newClass.subjectCode ||
          (isIpa ? "ipa8xpk" : isCoding ? "cdn8cuv" : "mtk8xpk"),
        banner_color:
          newClass.banner_color ||
          newClass.themeColor ||
          (isIpa ? "#0F9D58" : isCoding ? "#2563EB" : "#1967D2"),
        banner_pattern:
          newClass.banner_pattern ||
          newClass.bannerIllustration ||
          (isIpa ? "science" : isCoding ? "tech" : "matematika"),
        bgGradient:
          newClass.bgGradient ||
          (isIpa
            ? "from-emerald-600 via-teal-700 to-slate-950"
            : isCoding
            ? "from-blue-600 via-indigo-600 to-slate-950"
            : "from-blue-700 via-indigo-700 to-slate-900"),
        bannerPhotoUrl: newClass.bannerPhotoUrl || "",
        bannerType: newClass.bannerPhotoUrl
          ? "photo"
          : newClass.bannerType || "illustration",
        description:
          newClass.description ||
          `Mata pelajaran ${newClass.nama_kelas || effectiveMapel}`,
      };

      setEnrolledClasses((prev) => {
        const next = deduplicateClasses([formattedClass, ...prev]);
        try {
          if (joinedClassesStorageKey) {
            localStorage.setItem(joinedClassesStorageKey, JSON.stringify(next));
          }
        } catch {}
        return next;
      });

      const joinedStudent = {
        id: `st-joined-${Date.now()}`,
        name: studentName,
        nisn: profileState.nisn || "0089247182",
        kelas: formattedClass.nama_kelas,
        points: userProfile?.poin || 450,
        hadir: true,
        online: true,
        foto: studentPhoto,
        joinedAt: new Date().toISOString(),
      };

      try {
        const existingStudents = JSON.parse(
          localStorage.getItem("thinksy_joined_students") || "[]"
        );
        const updatedStudents = [
          joinedStudent,
          ...existingStudents.filter((s: any) => s.name !== studentName),
        ];
        localStorage.setItem(
          "thinksy_joined_students",
          JSON.stringify(updatedStudents)
        );
      } catch {}

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("thinksy_class_joined", {
            detail: {
              classData: formattedClass,
              student: joinedStudent,
            },
          })
        );
      }

      setToastNotification({
        show: true,
        title: "Berhasil Bergabung Selamanya! 🎉",
        message: `Selamat, Anda telah terdaftar secara permanen di mapel ${formattedClass.nama_kelas} (${formattedClass.nama_guru}). Mapel aktif selamanya di dashboard Anda.`,
        time: "Baru saja",
        type: "success",
      });
    },
    [
      joinedClassesStorageKey,
      profileState.nisn,
      studentName,
      studentPhoto,
      userProfile?.poin,
    ]
  );

  const handleLeaveClass = useCallback(
    async (classId: string, className: string) => {
      try {
        if (pendingUnenrollStorageKey) {
          const pending = JSON.parse(
            localStorage.getItem(pendingUnenrollStorageKey) || "[]"
          );
          if (!pending.includes(classId)) {
            pending.push(classId);
            localStorage.setItem(
              pendingUnenrollStorageKey,
              JSON.stringify(pending)
            );
          }
        }
      } catch {}

      try {
        await Promise.all([
          fetch("/api/classroom/unenroll-request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              studentId: userProfile?.id || "student-1",
              studentName:
                userProfile?.nama_lengkap ||
                profileState.nama_lengkap ||
                studentName ||
                "Siswa Thinksy",
              classId,
              className,
            }),
          }),
          fetch(
            `/api/siswa/gabung-kelas?classId=${encodeURIComponent(classId)}`,
            { method: "DELETE" }
          ),
        ]);
      } catch (err) {
        console.warn("Failed to send unenroll request:", err);
      }

      removeClassById(classId);

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("thinksy_unenroll_requested", {
            detail: { classId, className },
          })
        );
        window.dispatchEvent(
          new CustomEvent("thinksy_class_left", { detail: { classId } })
        );
      }

      const isEn = getStoredLanguage() === "en";
      setToastNotification({
        show: true,
        title: isEn ? "Subject Left" : "Berhasil Keluar Mapel",
        message: isEn
          ? `You have requested to leave ${className}. The subject has been removed from your dashboard.`
          : `Permintaan keluar dari mapel ${className} telah diproses dan mapel telah dikeluarkan dari dashboard Anda.`,
        time: isEn ? "Just now" : "Baru saja",
        type: "info",
      });
    },
    [
      pendingUnenrollStorageKey,
      profileState.nama_lengkap,
      removeClassById,
      studentName,
      userProfile?.id,
      userProfile?.nama_lengkap,
    ]
  );

  const handleCancelLeaveRequest = useCallback(
    async (classId: string) => {
      try {
        if (pendingUnenrollStorageKey) {
          const pending = JSON.parse(
            localStorage.getItem(pendingUnenrollStorageKey) || "[]"
          );
          const nextPending = pending.filter((id: string) => id !== classId);
          localStorage.setItem(
            pendingUnenrollStorageKey,
            JSON.stringify(nextPending)
          );
        }
      } catch {}

      try {
        await fetch("/api/classroom/unenroll-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: userProfile?.id || "student-1",
            classId,
            action: "cancel",
          }),
        });
      } catch {}

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("thinksy_unenroll_canceled", { detail: { classId } })
        );
      }

      const isEn = getStoredLanguage() === "en";
      setToastNotification({
        show: true,
        title: isEn ? "Request Canceled" : "Permintaan Dibatalkan",
        message: isEn
          ? "Unenroll request has been canceled."
          : "Permintaan keluar mapel telah dibatalkan.",
        time: isEn ? "Just now" : "Baru saja",
        type: "info",
      });
    },
    [pendingUnenrollStorageKey, userProfile?.id]
  );

  // Navigation Handlers for Sidebar & Subviews
  const isDashboardRoute = pathname === "/" || pathname === "/dashboard";

  const handleSelectClassroomView = useCallback(
    (view: ClassroomViewMode) => {
      setIsMobileOpen(false);
      setClassroomView(view);

      if (isDashboardRoute) {
        setPendingView(null);
        try {
          const url = new URL(window.location.href);
          if (view === "home") {
            url.search = "";
          } else {
            url.search = `?tab=${encodeURIComponent(view)}`;
          }
          window.history.pushState(null, "", url.toString());
        } catch {}
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else {
        setPendingView(view);
        setPendingClassId(null);
        setPendingSubject(null);
        const targetHref =
          view === "home" ? "/" : `/?tab=${encodeURIComponent(view)}`;
        startTransition(() => {
          router.push(targetHref);
        });
      }
    },
    [isDashboardRoute, router]
  );

  const handleOpenClassSubject = useCallback(
    (classId?: string, subjectName?: string) => {
      setIsMobileOpen(false);

      let resolvedSubj = "Matematika";
      if (subjectName) {
        resolvedSubj = subjectName.toLowerCase().includes("ipa")
          ? "IPA"
          : subjectName;
      } else if (classId) {
        const found = enrolledClasses.find((c: any) => c.id === classId);
        if (found) {
          resolvedSubj =
            found.mata_pelajaran || found.nama_kelas || "Matematika";
        }
      }

      let resolvedId = "mat-8";
      if (classId) {
        resolvedId = classId;
      } else {
        const found = enrolledClasses.find(
          (c: any) =>
            (c.mata_pelajaran || c.nama_kelas || "").toLowerCase() ===
              resolvedSubj.toLowerCase() ||
            (c.id || "").toLowerCase() === resolvedSubj.toLowerCase()
        );
        if (found) resolvedId = found.id;
        else if (resolvedSubj.toLowerCase().includes("ipa"))
          resolvedId = "ipa-8";
      }

      setSelectedClassId(resolvedId);
      setSelectedSubjectClass(resolvedSubj);
      setClassroomView("matematika");

      if (isDashboardRoute) {
        setPendingView(null);
        try {
          const url = new URL(window.location.href);
          url.search = `?tab=matematika&class=${encodeURIComponent(
            resolvedId
          )}&subject=${encodeURIComponent(resolvedSubj)}`;
          window.history.pushState(null, "", url.toString());
        } catch {}
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else {
        setPendingView("matematika");
        setPendingClassId(resolvedId);
        setPendingSubject(resolvedSubj);
        const targetHref = `/?tab=matematika&class=${encodeURIComponent(
          resolvedId
        )}&subject=${encodeURIComponent(resolvedSubj)}`;
        startTransition(() => {
          router.push(targetHref);
        });
      }
    },
    [enrolledClasses, isDashboardRoute, router]
  );

  const displayedView: ClassroomViewMode =
    pendingView ||
    (pathname.startsWith("/ujian")
      ? "todo"
      : pathname.startsWith("/schedule")
      ? "calendar"
      : classroomView);

  const displayedClassId = pendingClassId || selectedClassId;
  const displayedSubject = pendingSubject || selectedSubjectClass;

  const contextValue: StudentShellContextValue = {
    isInsideShell: true,
    classroomView,
    selectedSubjectClass,
    selectedClassId,
    enrolledClasses,
    profileState,
    isDarkMode,
    todoCount,
    isCheckedIn,
    checkInTime,
    checkInStatus,
    mockTime,
    notifications,
    notes,
    isNavigating,
    setTodoCount,
    setProfileState,
    setEnrolledClasses,
    handleSelectClassroomView,
    handleOpenClassSubject,
    handleLeaveClass,
    handleCancelLeaveRequest,
    openJoinClassModal: () => setIsJoinClassModalOpen(true),
    openNotesModal: () => setIsNotesModalOpen(true),
    openHelpModal: () => setIsHelpModalOpen(true),
    openAttendanceModal: handleStartAttendance,
    showToast: (toast) => setToastNotification(toast),
  };

  return (
    <StudentShellContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <StudentUrlObserver onUrlResolved={handleUrlResolved} />
      </Suspense>

      <div
        className={`min-h-screen font-sans transition-colors duration-200 ${
          isDarkMode
            ? "bg-slate-950 text-slate-100"
            : "bg-[#F8FAFD] text-slate-900"
        }`}
      >
        {/* 1. PERSISTENT CLASSROOM TOP BAR */}
        <ClassroomTopBar
          onToggleSidebar={handleToggleSidebar}
          studentName={studentName}
          studentPhoto={studentPhoto}
          studentEmail={studentEmail}
          studentClass={
            userProfile?.nama_kelas ||
            (profileState.nama_kelas !== "Kelas 8"
              ? profileState.nama_kelas
              : "") ||
            ""
          }
          waliKelas={userProfile?.wali_kelas_nama || ""}
          isCheckedIn={isCheckedIn}
          checkInStatus={checkInStatus}
          checkInTime={checkInTime}
          isPresensiClosed={isPresensiClosed}
          onStartAttendance={handleStartAttendance}
          notifications={notifications}
          onMarkAllNotificationsAsRead={handleMarkAllNotificationsAsRead}
          onOpenSettings={() => handleSelectClassroomView("profil")}
          onOpenProfile={() => handleSelectClassroomView("profil")}
          onOpenNotes={() => setIsNotesModalOpen(true)}
          onOpenJoinClass={() => setIsJoinClassModalOpen(true)}
          onOpenHelp={() => setIsHelpModalOpen(true)}
          sekolahData={sekolahData}
        />

        {/* 2. PERSISTENT SIDEBAR + DYNAMIC RIGHT CONTENT PANE */}
        <div className="flex pt-16 min-h-screen">
          <ClassroomSidebar
            isDesktopOpen={isDesktopOpen}
            isMobileOpen={isMobileOpen}
            onCloseMobile={handleCloseMobile}
            activeView={displayedView}
            onSelectView={handleSelectClassroomView}
            onOpenSettings={() => handleSelectClassroomView("profil")}
            onOpenProfile={() => handleSelectClassroomView("profil")}
            todoCount={todoCount}
            studentName={studentName}
            studentClass={
              userProfile?.nama_kelas ||
              (profileState.nama_kelas !== "Kelas 8"
                ? profileState.nama_kelas
                : "") ||
              ""
            }
            schoolName={sekolahData?.nama || "SMK Muhammadiyah 1"}
            studentPhoto={studentPhoto}
            isActive={true}
            enrolledClasses={enrolledClasses}
            selectedSubject={displayedSubject}
            selectedClassId={displayedClassId}
            onSelectSubjectClass={(classId, subj) =>
              handleOpenClassSubject(classId, subj)
            }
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
          <main className="flex-1 min-w-0 px-2 sm:px-6 pt-2.5 sm:pt-3.5 pb-20 max-w-7xl mx-auto">
            {isNavigating ? (
              <RightPaneLoadingSkeleton label="Memuat ruang siswa..." />
            ) : (
              children
            )}
          </main>
        </div>

        {/* 3. PERSISTENT STUDENT MODALS */}
        <AttendanceModal
          isOpen={isAttendanceModalOpen}
          onClose={() => setIsAttendanceModalOpen(false)}
          effectiveTime={getEffectiveCurrentTime()}
          isLate={isPresensiLate()}
          mockTime={mockTime}
          onSubmitSuccess={handleAttendanceSuccess}
          onPresensiClosed={(time, errorMsg) => {
            setToastNotification({
              show: true,
              title: "Presensi Ditutup (Status: Alpha)",
              message:
                errorMsg ||
                "Batas waktu presensi telah berakhir (Pukul >08.00 WIB). Status kehadiran Anda tercatat Alpha. Silakan hubungi wali kelas Anda.",
              time: `${time} WIB`,
              type: "alpha",
            });
          }}
        />

        <StudentNotesModal
          isOpen={isNotesModalOpen}
          onClose={() => setIsNotesModalOpen(false)}
          notes={notes}
          onCreateNote={handleCreateNote}
          onDeleteNote={handleDeleteNote}
          onShareToForum={handleShareNoteToForum}
        />

        <JoinClassModal
          isOpen={isJoinClassModalOpen}
          onClose={() => setIsJoinClassModalOpen(false)}
          studentName={studentName}
          studentEmail={studentEmail}
          studentPhoto={studentPhoto}
          schoolName={sekolahData?.nama || "SMK Muhammadiyah 1"}
          onJoinSuccess={handleJoinClassSuccess}
        />

        <StudentProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          studentName={studentName}
          studentEmail={studentEmail}
          namaKelas={
            userProfile?.nama_kelas ||
            (profileState.nama_kelas !== "Kelas 8"
              ? profileState.nama_kelas
              : "") ||
            ""
          }
          fotoUrl={studentPhoto}
          sekolahData={sekolahData}
          waliKelas={userProfile?.wali_kelas_nama || ""}
        />

        <HelpCenterModal
          isOpen={isHelpModalOpen}
          onClose={() => setIsHelpModalOpen(false)}
        />

        <ToastNotification
          notification={toastNotification}
          onClose={() => setToastNotification(null)}
        />

        <UatDevMenu
          mockTime={mockTime}
          setMockTime={setMockTime}
          isOpen={isDevMenuOpen}
          setIsOpen={setIsDevMenuOpen}
        />
      </div>
    </StudentShellContext.Provider>
  );
}
