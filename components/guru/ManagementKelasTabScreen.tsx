"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { ScheduleToCalendarButton } from "./classroom/ScheduleToCalendarModal";
import {
  BookOpen,
  Award,
  User,
  Plus,
  Lock,
  Unlock,
  Calendar,
  Clock,
  Key,
  CheckCircle2,
  AlertCircle,
  FileText,
  Sliders,
  Check,
  X,
  CreditCard,
  QrCode,
  Building2,
  Printer,
  ChevronRight,
  ChevronDown,
  Shield,
  Layers,
  Sparkles,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Search,
  Send,
  MoreVertical,
  ExternalLink,
  FolderKanban,
  Settings,
  Maximize2,
  Minimize2,
  Copy,
  Edit3,
  Trash2,
  Paperclip,
  MessageSquare,
  Menu,
  Users,
  GraduationCap,
  HelpCircle,
  Laptop,
  Flame,
  CheckSquare,
  UserPlus,
  LayoutDashboard,
  Link2,
} from "lucide-react";
import { ClassBannerGraphic, resolveIllustrationType } from "./classroom/ClassBannerGraphics";
import CustomizeBannerModal from "./classroom/CustomizeBannerModal";
import EditBabNormalScreen, { EditingBabData } from "./classroom/EditBabNormalScreen";
import ClassAnnouncementCard from "@/components/classroom/ClassAnnouncementCard";
import AnnouncementComposerModal from "@/components/classroom/AnnouncementComposerModal";
import {
  StreamAnnouncement,
  DEFAULT_ANNOUNCEMENTS,
  AnnouncementAttachment,
  AnnouncementComment,
} from "@/lib/announcement-format";
import { useRealtimeDashboard } from "@/hooks/useRealtimeDashboard";
import { Repeat as RepeatIcon } from "lucide-react";
import { notifyClassUpdated } from "@/lib/classroom-sync";
import {
  StudentCardProfile,
  DEFAULT_PROFILE,
  DEFAULT_STUDENT_PHOTO,
  getStoredStudentProfile,
  saveStoredStudentProfile,
  isStoredProfileLocked,
  saveStoredProfileLocked,
  resolveStudentPhoto,
} from "@/lib/student-settings";

// ════════════════════════════════════════════════════════════════════════════════
// DATA STRUKTUR MATA PELAJARAN (MATEMATIKA KELAS 8 KURIKULUM MERDEKA FASE D)
// ════════════════════════════════════════════════════════════════════════════════
export interface ClassroomSubject {
  id: string;
  name: string;
  section: string;
  room: string;
  subjectCode: string;
  themeColor: string;
  bgGradient: string;
  bannerType?: "illustration" | "photo";
  bannerIllustration: string;
  bannerPhotoUrl?: string;
  teacher: {
    name: string;
    avatarText: string;
    avatarColor: string;
    role: string;
  };
  babs: {
    id: string;
    nomor: number;
    judul: string;
    deskripsi: string;
    materiCount: number;
    kuisCount: number;
    tugasCount: number;
    isOpen: boolean;
    materials: {
      id: string;
      title: string;
      type: "material" | "assignment" | "quiz";
      postedDate: string;
      dueDate?: string;
      points?: number;
    }[];
  }[];
}

const CLASSROOM_SUBJECTS: ClassroomSubject[] = [];

const EMPTY_SUBJECT_FALLBACK: ClassroomSubject = {
  id: "",
  name: "Belum Ada Mapel",
  section: "Kurikulum Merdeka",
  room: "Ruang Kelas",
  subjectCode: "-",
  themeColor: "#1967D2",
  bgGradient: "from-blue-700 via-indigo-700 to-slate-900",
  bannerType: "illustration",
  bannerIllustration: "tech",
  teacher: {
    name: "Guru Pengampu",
    avatarText: "G",
    avatarColor: "bg-blue-600",
    role: "Guru Pengampu",
  },
  babs: [],
};

// Supabase UUID Mapping untuk 6 Bab Matematika Kelas 8
export const SUPABASE_BAB_MAP: Record<string, string> = {
  "mat-bab-1": "5f649043-e4b7-4d11-a353-991b07a77d5c",
  "mat-bab-2": "b4ae1851-1aa0-435f-8379-34cfe59afd6f",
  "mat-bab-3": "a1fb5fd1-bcf8-451b-8dcc-01f09b30c768",
  "mat-bab-4": "1fd7a8c2-079c-4044-be29-207c4c5da83b",
  "mat-bab-5": "4a215311-c0b3-4cc5-8177-48eb40221f9e",
  "mat-bab-6": "fd4ebc86-d354-4f40-a886-48a76cd0ef48",
  "5f649043-e4b7-4d11-a353-991b07a77d5c": "5f649043-e4b7-4d11-a353-991b07a77d5c",
  "b4ae1851-1aa0-435f-8379-34cfe59afd6f": "b4ae1851-1aa0-435f-8379-34cfe59afd6f",
  "a1fb5fd1-bcf8-451b-8dcc-01f09b30c768": "a1fb5fd1-bcf8-451b-8dcc-01f09b30c768",
  "1fd7a8c2-079c-4044-be29-207c4c5da83b": "1fd7a8c2-079c-4044-be29-207c4c5da83b",
  "4a215311-c0b3-4cc5-8177-48eb40221f9e": "4a215311-c0b3-4cc5-8177-48eb40221f9e",
  "fd4ebc86-d354-4f40-a886-48a76cd0ef48": "fd4ebc86-d354-4f40-a886-48a76cd0ef48",
};

interface ManagementKelasTabScreenProps {
  onNavigateView?: (view: string) => void;
  selectedClassId?: string;
  customClasses?: any[];
  onUpdateClass?: (cls: any) => void;
}

export default function ManagementKelasTabScreen({
  onNavigateView,
  selectedClassId,
  customClasses,
  onUpdateClass,
}: ManagementKelasTabScreenProps) {
  // ════════════════════════════════════════════════════════════════════════════
  // 1. STATE MANAGEMENT KELAS & GOOGLE CLASSROOM INTERFACE
  // ════════════════════════════════════════════════════════════════════════════
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () => selectedClassId || (customClasses?.[0]?.id ? String(customClasses[0].id) : "")
  );

  // Sync selectedSubjectId when prop changes
  useEffect(() => {
    if (selectedClassId) {
      setSelectedSubjectId(selectedClassId);
    }
  }, [selectedClassId]);

  // Map of babs per class ID (for newly created classes & additions)
  const [classBabsMap, setClassBabsMap] = useState<Record<string, ClassroomSubject["babs"]>>(() => {
    if (typeof window !== "undefined") {
      try {
        const map: Record<string, ClassroomSubject["babs"]> = {};
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith("thinksy_class_babs_")) {
            const classId = key.replace("thinksy_class_babs_", "");
            const val = JSON.parse(localStorage.getItem(key) || "[]");
            if (Array.isArray(val)) map[classId] = val;
          }
        }
        return map;
      } catch { }
    }
    return {};
  });

  // Hanya tampilkan mata pelajaran nyata buatan guru (tanpa data bawaan Matematika Kelas 8 / IPA Kelas 8)
  const allSubjects = useMemo(() => {
    const filteredCustom = (customClasses || []).filter((c) => {
      const id = String(c.id || "").toLowerCase();
      const nm = String(c.name || c.nama_kelas || "").toLowerCase();
      if (
        id === "mat-8" ||
        id === "ipa-8" ||
        id === "class-matematika-9753" ||
        id === "class-matematika-8156"
      ) {
        return false;
      }
      if (nm.includes("matematika (kelas 8)") || nm.includes("matematika kelas 8")) {
        return false;
      }
      return true;
    });

    if (filteredCustom.length === 0) return [] as ClassroomSubject[];

    const mapped: ClassroomSubject[] = filteredCustom.map((c) => {
      const addedBabs = classBabsMap[c.id] || [];
      const teacherName =
        c.teacher?.name || c.teacherName || c.nama_guru || "Guru Pengampu";
      return {
        id: c.id,
        name: c.name || c.nama_kelas || "Mata Pelajaran",
        section: c.section || "Kurikulum Merdeka",
        room: c.room || c.ruang || "Ruang Kelas",
        subjectCode: c.subjectCode || c.kode_kelas || "token",
        themeColor: c.themeColor || "#1967D2",
        bgGradient: c.bgGradient || "from-blue-700 via-indigo-700 to-slate-900",
        bannerType: c.bannerType || (c.bannerPhotoUrl ? "photo" : "illustration"),
        bannerIllustration:
          c.bannerIllustration && c.bannerIllustration !== "math"
            ? c.bannerIllustration
            : resolveIllustrationType(c.bannerIllustration, c.name),
        bannerPhotoUrl: c.bannerPhotoUrl,
        teacher: {
          name: teacherName,
          avatarText: (c.name || teacherName || "G").charAt(0).toUpperCase(),
          avatarColor: "bg-blue-600",
          role: "Guru Pengampu",
        },
        babs: addedBabs,
      };
    });
    const map = new Map<string, ClassroomSubject>();
    mapped.forEach((s) => map.set(s.id, s));
    return Array.from(map.values());
  }, [customClasses, classBabsMap]);

  const [activeTab, setActiveTab] = useState<"stream" | "classwork" | "people" | "grades">("stream");
  const [isClassCodeModalOpen, setIsClassCodeModalOpen] = useState(false);
  const [isCustomizeBannerModalOpen, setIsCustomizeBannerModalOpen] = useState(false);
  const [isCreateDropdownOpen, setIsCreateDropdownOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createModalType, setCreateModalType] = useState<"assignment" | "quiz" | "material" | "topic">("material");
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>("all");
  const [streamFilterMapel, setStreamFilterMapel] = useState<string>("all");
  const [classworkViewMode, setClassworkViewMode] = useState<"topics" | "empty_sample">("topics");
  const [peopleViewMode, setPeopleViewMode] = useState<"students_list" | "empty_sample">("students_list");
  const [gradesViewMode, setGradesViewMode] = useState<"matrix" | "empty_sample">("matrix");

  // Bab Customization & Edit State (Synchronized with Supabase and localStorage)
  const [babOverrides, setBabOverrides] = useState<
    Record<string, { judul: string; deskripsi: string; isOpen?: boolean; dueSoonDate?: string; isScheduled?: boolean }>
  >({});
  const [isEditBabNormalScreenOpen, setIsEditBabNormalScreenOpen] = useState(false);
  const [editingBab, setEditingBab] = useState<EditingBabData | null>(null);

  // Realtime hook for broadcasting announcements to student dashboard
  const { broadcastEvent } = useRealtimeDashboard();

  // Announcement State (Synchronized with localStorage & DEFAULT_ANNOUNCEMENTS)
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
  const [isComposerModalOpen, setIsComposerModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<StreamAnnouncement | null>(null);

  // ─── BAB CREATION STATE & HANDLERS ───
  const [isCreateBabModalOpen, setIsCreateBabModalOpen] = useState(false);
  const [newBabTargetClassId, setNewBabTargetClassId] = useState<string>("");
  const [newBabJudul, setNewBabJudul] = useState<string>("");
  const [newBabDeskripsi, setNewBabDeskripsi] = useState<string>("");
  const [newBabNomor, setNewBabNomor] = useState<number>(1);
  const [newBabIsOpen, setNewBabIsOpen] = useState<boolean>(true);
  const [newBabModulesInput, setNewBabModulesInput] = useState<string>("");

  const handleOpenCreateBab = (targetClassId?: string) => {
    const targetId = targetClassId || selectedSubjectId;
    const targetSubject = allSubjects.find((s) => s.id === targetId) || allSubjects[0];
    const currentBabs = classBabsMap[targetId] || targetSubject?.babs || [];
    const nextNomor = currentBabs.length + 1;

    setNewBabTargetClassId(targetId);
    setNewBabNomor(nextNomor);
    setNewBabJudul(`Bab ${nextNomor}: `);
    setNewBabDeskripsi("");
    setNewBabIsOpen(true);
    setNewBabModulesInput(
      "1. Pengenalan Konsep & Tujuan Pembelajaran\n2. Pendalaman Materi & Diskusi\n3. Latihan Mandiri & Evaluasi"
    );
    setIsCreateBabModalOpen(true);
  };

  const handleSaveNewBab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBabJudul.trim()) {
      showToast("Judul bab tidak boleh kosong!");
      return;
    }

    const targetId = newBabTargetClassId || selectedSubjectId;
    const targetSubject = allSubjects.find((s) => s.id === targetId) || allSubjects[0];
    const existingBabs = classBabsMap[targetId] || targetSubject?.babs || [];

    const uniqueSuffix = Date.now().toString().slice(-6);
    const newBabId = `${targetId}-bab-${newBabNomor}-${uniqueSuffix}`;

    // Module lines
    const rawModuleLines = newBabModulesInput
      .split("\n")
      .map((l) => l.trim().replace(/^[-*•\d.]+\s*/, ""))
      .filter(Boolean);

    const modulesList =
      rawModuleLines.length > 0
        ? rawModuleLines
        : ["Pengenalan Konsep & Tujuan", "Pendalaman Materi"];

    const babMaterials: ClassroomSubject["babs"][number]["materials"] = modulesList.map((mTitle, idx) => ({
      id: `m-${newBabId}-${idx + 1}`,
      title: `Materi ${idx + 1}: ${mTitle}`,
      type: "material",
      postedDate: "Hari ini",
    }));

    babMaterials.push({
      id: `q-${newBabId}-1`,
      title: `Kuis Pemahaman: ${newBabJudul.trim()}`,
      type: "quiz",
      postedDate: "Hari ini",
      points: 100,
    });

    const newBabItem: ClassroomSubject["babs"][number] = {
      id: newBabId,
      nomor: newBabNomor,
      judul: newBabJudul.trim(),
      deskripsi: newBabDeskripsi.trim() || `Modul pembelajaran bab ${newBabNomor}.`,
      materiCount: modulesList.length,
      kuisCount: 1,
      tugasCount: 0,
      isOpen: newBabIsOpen,
      materials: babMaterials,
    };

    const updatedBabs = [...existingBabs, newBabItem];

    // 1. Simpan ke classBabsMap
    setClassBabsMap((prev) => ({
      ...prev,
      [targetId]: updatedBabs,
    }));

    // 2. Simpan ke thinksy_class_babs_${targetId}
    try {
      localStorage.setItem(`thinksy_class_babs_${targetId}`, JSON.stringify(updatedBabs));
    } catch { }

    // 3. Simpan ke thinksy_custom_babs
    const detailedModules = modulesList.map((mTitle, idx) => ({
      id: `${newBabId}-mod-${idx + 1}`,
      urutan: idx + 1,
      judul: `Materi ${idx + 1}: ${mTitle}`,
      durasiMenit: 15,
      konten_markdown: `# Materi ${idx + 1}: ${mTitle}\n\nSelamat datang di modul pembelajaran **${newBabJudul.trim()}**.\n\nPelajari materi ini dengan saksama dan ikuti latihan interaktif bersama AI Sokratik Thinksy!`,
      isOpen: true,
    }));

    try {
      const raw = localStorage.getItem("thinksy_custom_babs") || "{}";
      const existing = JSON.parse(raw);
      const updated = {
        ...existing,
        [newBabId]: {
          judul: newBabJudul.trim(),
          deskripsi: newBabDeskripsi.trim() || `Modul pembelajaran bab ${newBabNomor}.`,
          nomor: newBabNomor,
          isOpen: newBabIsOpen,
          classId: targetId,
          modules: detailedModules,
          updatedAt: new Date().toISOString(),
        },
      };
      localStorage.setItem("thinksy_custom_babs", JSON.stringify(updated));
      setBabOverrides(updated);
    } catch { }

    // 4. Siarkan event realtime ke dashboard siswa
    try {
      window.dispatchEvent(
        new CustomEvent("thinksy_bab_created", {
          detail: {
            classId: targetId,
            bab: newBabItem,
          },
        })
      );
      window.dispatchEvent(
        new CustomEvent("thinksy_bab_updated", {
          detail: {
            id: newBabId,
            classId: targetId,
            judul: newBabJudul.trim(),
            deskripsi: newBabDeskripsi.trim(),
            isOpen: newBabIsOpen,
          },
        })
      );
      broadcastEvent("CLASS_CREATED", {
        classId: targetId,
        babId: newBabId,
        judul: newBabJudul.trim(),
      });
    } catch { }

    setIsCreateBabModalOpen(false);
    showToast(`Bab "${newBabJudul.trim()}" berhasil dibuat! Menyinkronkan ke siswa...`);

    // 5. Simpan permanen ke Supabase (bab + materi) dan kirim notifikasi ke seluruh akun siswa
    fetch("/api/guru/bab", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: newBabId,
        judul: newBabJudul.trim(),
        deskripsi: newBabDeskripsi.trim() || `Modul pembelajaran bab ${newBabNomor}.`,
        urutan: newBabNomor,
        mapel: targetSubject?.name || "Matematika Umum",
        kelas: targetSubject?.section || "X",
        modules: detailedModules.map((m) => ({
          judul: m.judul,
          konten_markdown: m.konten_markdown,
          urutan: m.urutan,
        })),
        notifyStudents: true,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data?.supabaseId) {
          const sbId = String(data.supabaseId);
          setClassBabsMap((prev) => {
            const list = prev[targetId] || [];
            const nextList = list.map((b) =>
              b.id === newBabId ? { ...b, id: sbId } : b
            );
            try {
              localStorage.setItem(`thinksy_class_babs_${targetId}`, JSON.stringify(nextList));
            } catch {}
            return { ...prev, [targetId]: nextList };
          });
          try {
            const raw = localStorage.getItem("thinksy_custom_babs") || "{}";
            const parsed = JSON.parse(raw);
            if (parsed[newBabId]) {
              parsed[newBabId].supabaseId = sbId;
              parsed[sbId] = { ...parsed[newBabId], supabaseId: sbId };
              localStorage.setItem("thinksy_custom_babs", JSON.stringify(parsed));
            }
          } catch {}
          showToast(
            data.notifiedCount > 0
              ? `Bab "${newBabJudul.trim()}" tersimpan & notifikasi terkirim ke ${data.notifiedCount} siswa!`
              : `Bab "${newBabJudul.trim()}" tersimpan ke database siswa!`
          );
        }
      })
      .catch((err) => {
        console.warn("[SYNC NEW BAB TO SUPABASE ERROR]", err);
      });
  };

  // Class Code dropdown & edit state
  const [classCodeMenuOpen, setClassCodeMenuOpen] = useState(false);
  const [isEditingClassCode, setIsEditingClassCode] = useState(false);
  const [customClassCodeInput, setCustomClassCodeInput] = useState("");
  const classCodeMenuRef = useRef<HTMLDivElement>(null);

  // Upcoming Task State (Directed to settingan upcoming tugas dalam card matematika)
  const [isUpcomingModalOpen, setIsUpcomingModalOpen] = useState(false);
  const [upcomingTask, setUpcomingTask] = useState<{
    title: string;
    babNomor: number;
    babJudul: string;
    dueDate: string;
    dueTime: string;
  } | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("thinksy_upcoming_task_mat");
        if (saved) return JSON.parse(saved);
      } catch { }
    }
    return {
      title: "Latihan Mandiri Bab 1 & 2",
      babNomor: 1,
      babJudul: "Bilangan Berpangkat & Teorema Pythagoras",
      dueDate: "Besok",
      dueTime: "23:59",
    };
  });

  // Active Subject Object
  const currentSubject =
    allSubjects.find((s) => s.id === selectedSubjectId) ||
    allSubjects[0] ||
    EMPTY_SUBJECT_FALLBACK;

  // Close class code menu on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (classCodeMenuRef.current && !classCodeMenuRef.current.contains(e.target as Node)) {
        setClassCodeMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Feedback Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };


  // Close create dropdown on click outside
  const createDropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (createDropdownRef.current && !createDropdownRef.current.contains(e.target as Node)) {
        setIsCreateDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Real members state per-mapel (selalu mulai dari 0 / clear sampai benar-benar ada yang join)
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [teachersList, setTeachersList] = useState<
    { id: string; name: string; role: string }[]
  >([]);

  // Fetch real teachers & joined students khusus untuk mapel yang sedang dibuka
  useEffect(() => {
    let cancelled = false;
    async function loadRealMapelMembers() {
      const mId = currentSubject?.id || "";
      const mCode = currentSubject?.subjectCode || "";
      if (!mId && !mCode) {
        setStudentsList([]);
        setTeachersList([]);
        return;
      }

      try {
        const params = new URLSearchParams();
        if (mId) params.set("mapelId", mId);
        if (mCode) params.set("subjectCode", mCode);

        const res = await fetch(`/api/guru/mapel-members?${params.toString()}`, {
          cache: "no-store",
        });
        if (!cancelled && res.ok) {
          const json = await res.json();
          if (Array.isArray(json.teachers)) {
            setTeachersList(json.teachers);
          }
          if (Array.isArray(json.students)) {
            setStudentsList(
              json.students.map((st: any) => ({
                ...st,
                points: Number(st.points || 0),
                foto: resolveStudentPhoto(st),
              }))
            );
          } else {
            setStudentsList([]);
          }
        }
      } catch {
        if (!cancelled) {
          setStudentsList([]);
        }
      }
    }
    loadRealMapelMembers();

    // Listen to real-time events from student actions (khusus mapel ini)
    const handleClassJoined = (e: any) => {
      const newStudent = e.detail?.student;
      const joinedClassId = e.detail?.classId || e.detail?.mapelId;
      if (!newStudent) return;
      if (
        joinedClassId &&
        currentSubject?.id &&
        String(joinedClassId) !== String(currentSubject.id)
      ) {
        return;
      }
      setStudentsList((prev) => {
        const exists = prev.some((s) => s.name === newStudent.name || s.id === newStudent.id);
        if (exists) return prev;
        return [
          {
            id: newStudent.id || `st-${Date.now()}`,
            name: newStudent.name,
            nisn: newStudent.nisn || "-",
            kelas: newStudent.kelas || "-",
            points: Number(newStudent.points || 0),
            hadir: true,
            online: true,
            foto: resolveStudentPhoto(newStudent),
          },
          ...prev,
        ];
      });
      showToast(`Siswa baru bergabung: ${newStudent.name} (${newStudent.kelas || "Kelas X"})!`);
    };

    const handleNoteShared = (e: any) => {
      const notePost = e.detail;
      if (!notePost) return;
      setAnnouncements((prev) => {
        const exists = prev.some((p) => p.id === notePost.id);
        if (exists) return prev;
        return [notePost, ...prev];
      });
      showToast(`Catatan baru dibagikan oleh siswa: ${notePost.authorName}!`);
    };

    const handleStudentPhotoSync = () => {
      setStudentsList((prev) =>
        prev.map((st) => ({
          ...st,
          foto: resolveStudentPhoto(st),
        }))
      );
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (
        e.key === "thinksy_student_photo" ||
        e.key === "thinksy_student_profile" ||
        e.key === "thinksy_student_photos_map"
      ) {
        handleStudentPhotoSync();
      }
      if (e.key === "thinksy_shared_notes" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setAnnouncements((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const toAdd = parsed.filter((p: any) => !existingIds.has(p.id));
              return [...toAdd, ...prev];
            });
          }
        } catch { }
      }
    };

    window.addEventListener("thinksy_class_joined", handleClassJoined);
    window.addEventListener("thinksy_note_shared", handleNoteShared);
    window.addEventListener("thinksy_photo_change", handleStudentPhotoSync);
    window.addEventListener("thinksy_profile_change", handleStudentPhotoSync);
    window.addEventListener("thinksy_joined_students_updated", handleStudentPhotoSync);
    window.addEventListener("storage", handleStorageChange);

    return () => {
      cancelled = true;
      window.removeEventListener("thinksy_class_joined", handleClassJoined);
      window.removeEventListener("thinksy_note_shared", handleNoteShared);
      window.removeEventListener("thinksy_photo_change", handleStudentPhotoSync);
      window.removeEventListener("thinksy_profile_change", handleStudentPhotoSync);
      window.removeEventListener("thinksy_joined_students_updated", handleStudentPhotoSync);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [currentSubject?.id, currentSubject?.subjectCode]);

  // Fetch babs from Supabase & localStorage on mount
  useEffect(() => {
    async function loadBabs() {
      // 1. Load from localStorage first for immediate local changes
      try {
        const stored = localStorage.getItem("thinksy_custom_babs");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed === "object") {
            setBabOverrides((prev) => ({ ...prev, ...parsed }));
          }
        }
      } catch { }

      // 2. Fetch official babs + materi + soal dari Supabase untuk mapel yang sedang dibuka
      const targetSubjectObj = allSubjects.find((s) => s.id === selectedSubjectId) || allSubjects[0];
      const mapelParam = targetSubjectObj?.name || "";
      if (!mapelParam) return;

      try {
        const res = await fetch(`/api/guru/bab?mapel=${encodeURIComponent(mapelParam)}`);
        if (res.ok) {
          const json = await res.json();
          if (json.babs && Array.isArray(json.babs) && json.babs.length > 0) {
            const dbBabsForClass: ClassroomSubject["babs"] = json.babs.map((b: any, idx: number) => {
              const materiList = Array.isArray(b.materi) ? b.materi : [];
              const soalList = Array.isArray(b.soal) ? b.soal : [];
              const materials: ClassroomSubject["babs"][number]["materials"] = [
                ...materiList.map((m: any, mIdx: number) => ({
                  id: String(m.id || `m-${b.id}-${mIdx + 1}`),
                  title: String(m.judul || `Materi ${mIdx + 1}`),
                  type: "material" as const,
                  postedDate: `Semester ${b.semester || 1}`,
                })),
                {
                  id: `q-${b.id}-1`,
                  title: `Kuis Pemahaman: ${b.judul} (${soalList.length} Soal)`,
                  type: "quiz" as const,
                  postedDate: `Semester ${b.semester || 1}`,
                  points: 100,
                },
              ];
              return {
                id: String(b.id),
                nomor: Number(b.urutan) || idx + 1,
                judul: String(b.judul),
                deskripsi: String(b.deskripsi || ""),
                materiCount: materiList.length,
                kuisCount: soalList.length > 0 ? 1 : 0,
                tugasCount: 0,
                isOpen: true,
                materials,
              };
            });

            if (targetSubjectObj?.id) {
              setClassBabsMap((prev) => {
                const existing = prev[targetSubjectObj.id] || [];
                const dbIds = new Set(dbBabsForClass.map((d) => d.id));
                const dbTitles = new Set(dbBabsForClass.map((d) => d.judul.trim().toLowerCase()));
                const extraLocal = existing.filter(
                  (e) => !dbIds.has(e.id) && !dbTitles.has(e.judul.trim().toLowerCase())
                );
                return {
                  ...prev,
                  [targetSubjectObj.id]: [...dbBabsForClass, ...extraLocal],
                };
              });
            }

            const remoteOverrides: Record<string, any> = {};
            json.babs.forEach((b: any) => {
              const materiList = Array.isArray(b.materi) ? b.materi : [];
              const soalList = Array.isArray(b.soal) ? b.soal : [];
              remoteOverrides[b.id] = {
                judul: b.judul,
                deskripsi: b.deskripsi || "",
                supabaseId: b.id,
                isOpen: true,
                modules: materiList.map((m: any, idx: number) => ({
                  id: String(m.id || `${b.id}-mod-${idx + 1}`),
                  urutan: Number(m.urutan) || idx + 1,
                  judul: String(m.judul || `Bagian ${idx + 1}`),
                  durasiMenit: 15,
                  konten_markdown: String(m.konten_markdown || ""),
                  isOpen: true,
                  isKesimpulan: String(m.judul || "").toLowerCase().includes("kesimpulan"),
                })),
                quiz:
                  soalList.length > 0
                    ? {
                        isOpen: true,
                        isScheduledWithBab: false,
                        passingGrade: 75,
                        durationMinutes: 25,
                        shuffleQuestions: false,
                        aiQuizMode: "hint_only",
                        aiQuizTokenLimit: 2,
                        questions: soalList.map((s: any) => ({
                          id: String(s.id),
                          tipe: s.tipe_soal === "esai" ? "esai" : "pilihan_ganda",
                          pertanyaan: String(s.pertanyaan || ""),
                          opsi: Array.isArray(s.opsi_soal)
                            ? s.opsi_soal.map((o: any) => String(o.teks_opsi || ""))
                            : ["", "", "", ""],
                          kunciJawaban: String(s.kunci_jawaban || "A"),
                          bobot: Number(s.poin) || 20,
                          petunjuk: String(s.pembahasan || ""),
                          pembahasan: String(s.pembahasan || ""),
                        })),
                      }
                    : undefined,
              };
            });

            setBabOverrides((prev) => ({
              ...prev,
              ...remoteOverrides,
            }));
          }
        }
      } catch (err) {
        console.warn("Could not fetch babs from Supabase:", err);
      }
    }

    loadBabs();

    const handleBabUpdated = (e: any) => {
      const detail = e.detail;
      if (detail?.id) {
        setBabOverrides((prev) => ({
          ...prev,
          [detail.id]: {
            judul: detail.judul,
            deskripsi: detail.deskripsi || "",
            isOpen: detail.isOpen !== undefined ? detail.isOpen : prev[detail.id]?.isOpen ?? true,
          },
          ...(detail.supabaseId
            ? {
              [detail.supabaseId]: {
                judul: detail.judul,
                deskripsi: detail.deskripsi || "",
                isOpen: detail.isOpen !== undefined ? detail.isOpen : prev[detail.supabaseId]?.isOpen ?? true,
              },
            }
            : {}),
        }));
      }
    };

    window.addEventListener("thinksy_bab_updated", handleBabUpdated);
    return () => window.removeEventListener("thinksy_bab_updated", handleBabUpdated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubjectId, customClasses?.length]);

  // Helper get active Bab data with overrides applied
  const getBabData = (bab: ClassroomSubject["babs"][number]): ClassroomSubject["babs"][number] => {
    const supabaseId = SUPABASE_BAB_MAP[bab.id];
    const override = babOverrides[bab.id] || (supabaseId ? babOverrides[supabaseId] : undefined);
    return {
      ...bab,
      judul: override?.judul ?? bab.judul,
      deskripsi: override?.deskripsi ?? bab.deskripsi,
      isOpen: override?.isOpen !== undefined ? override.isOpen : bab.isOpen,
    };
  };

  // Active three-dots dropdown menu key in Classwork (bab:<id> or mat:<babId>:<matId>)
  const [openClassworkMenuKey, setOpenClassworkMenuKey] = useState<string | null>(null);
  const [editBabInitialTab, setEditBabInitialTab] = useState<
    "info" | "materi" | "features" | "quiz"
  >("info");

  // Tutup menu titik tiga saat klik di luar
  useEffect(() => {
    if (!openClassworkMenuKey) return;
    const closeMenu = () => setOpenClassworkMenuKey(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [openClassworkMenuKey]);

  // Open Edit Bab Normal Screen (bisa langsung lompat ke tab info / materi / features / quiz)
  const handleOpenEditBab = (
    rawBab: ClassroomSubject["babs"][number],
    initialTab: "info" | "materi" | "features" | "quiz" = "info"
  ) => {
    const data = getBabData(rawBab);
    const supabaseId = SUPABASE_BAB_MAP[rawBab.id] || (rawBab.id.length > 20 ? rawBab.id : undefined);
    const override = (babOverrides[rawBab.id] || (supabaseId ? babOverrides[supabaseId] : undefined)) as any;

    // Pastikan modul materi dari daftar bab ikut terbawa ke editor jika belum ada di override
    const fallbackModules =
      !override?.modules && Array.isArray(rawBab.materials)
        ? rawBab.materials
            .filter((m) => m.type !== "quiz")
            .map((m, idx) => ({
              id: m.id,
              judul: m.title.replace(/^Materi\s+\d+\s*:\s*/i, "").trim() || m.title,
              urutan: idx + 1,
              durasiMenit: 20,
              konten_markdown: "",
            }))
        : override?.modules;

    setEditBabInitialTab(initialTab);
    setEditingBab({
      id: rawBab.id,
      nomor: rawBab.nomor,
      judul: data.judul,
      deskripsi: data.deskripsi || "",
      isOpen: data.isOpen !== false,
      supabaseId,
      dueSoonDate: override?.dueSoonDate,
      isScheduled: override?.isScheduled,
      modules: fallbackModules,
      features: override?.features,
      quiz: override?.quiz,
    });
    setIsEditBabNormalScreenOpen(true);
  };

  // Hapus Bab dari kelas aktif
  const handleDeleteBab = (rawBab: ClassroomSubject["babs"][number]) => {
    const data = getBabData(rawBab);
    if (!window.confirm(`Hapus "${data.judul}" beserta seluruh materi & kuis di dalamnya?`)) {
      return;
    }
    const classId = currentSubject.id;
    setClassBabsMap((prev) => {
      const currentList = prev[classId] || [];
      const nextList = currentList.filter((b) => b.id !== rawBab.id);
      try {
        localStorage.setItem(`thinksy_class_babs_${classId}`, JSON.stringify(nextList));
      } catch {}
      return { ...prev, [classId]: nextList };
    });
    showToast(`Bab "${data.judul}" berhasil dihapus.`);
  };

  // Ganti judul cepat 1 item materi/kuis
  const handleQuickRenameMaterial = (
    rawBab: ClassroomSubject["babs"][number],
    matId: string,
    currentTitle: string
  ) => {
    const nextTitle = window.prompt("Ubah judul materi / tugas:", currentTitle);
    if (!nextTitle || !nextTitle.trim() || nextTitle.trim() === currentTitle) return;
    const classId = currentSubject.id;
    setClassBabsMap((prev) => {
      const currentList = prev[classId] || [];
      const nextList = currentList.map((b) =>
        b.id !== rawBab.id
          ? b
          : {
              ...b,
              materials: (b.materials || []).map((m) =>
                m.id === matId ? { ...m, title: nextTitle.trim() } : m
              ),
            }
      );
      try {
        localStorage.setItem(`thinksy_class_babs_${classId}`, JSON.stringify(nextList));
      } catch {}
      return { ...prev, [classId]: nextList };
    });
    showToast("Judul materi berhasil diperbarui.");
  };

  // Hapus 1 item materi/kuis dari Bab
  const handleDeleteMaterial = (
    rawBab: ClassroomSubject["babs"][number],
    matId: string,
    matTitle: string
  ) => {
    if (!window.confirm(`Hapus "${matTitle}" dari bab ini?`)) return;
    const classId = currentSubject.id;
    setClassBabsMap((prev) => {
      const currentList = prev[classId] || [];
      const nextList = currentList.map((b) =>
        b.id !== rawBab.id
          ? b
          : {
              ...b,
              materials: (b.materials || []).filter((m) => m.id !== matId),
            }
      );
      try {
        localStorage.setItem(`thinksy_class_babs_${classId}`, JSON.stringify(nextList));
      } catch {}
      return { ...prev, [classId]: nextList };
    });
    showToast(`"${matTitle}" berhasil dihapus.`);
  };

  // Toggle Bab Status (Terbuka / Terkunci)
  const handleToggleBabStatus = (rawBab: ClassroomSubject["babs"][number]) => {
    const data = getBabData(rawBab);
    const nextStatus = !data.isOpen;
    const supabaseId = SUPABASE_BAB_MAP[rawBab.id];

    const updated = {
      ...babOverrides,
      [rawBab.id]: {
        ...babOverrides[rawBab.id],
        judul: data.judul,
        deskripsi: data.deskripsi,
        isOpen: nextStatus,
      },
      ...(supabaseId
        ? {
          [supabaseId]: {
            ...babOverrides[supabaseId],
            judul: data.judul,
            deskripsi: data.deskripsi,
            isOpen: nextStatus,
          },
        }
        : {}),
    };

    setBabOverrides(updated);
    try {
      localStorage.setItem("thinksy_custom_babs", JSON.stringify(updated));
    } catch { }

    // Update classBabsMap if present in any class
    setClassBabsMap((prevMap) => {
      const nextMap = { ...prevMap };
      let changed = false;
      Object.entries(nextMap).forEach(([classId, babs]) => {
        const foundIdx = babs.findIndex((b) => b.id === rawBab.id);
        if (foundIdx !== -1) {
          const nextBabs = [...babs];
          nextBabs[foundIdx] = { ...nextBabs[foundIdx], isOpen: nextStatus };
          nextMap[classId] = nextBabs;
          try {
            localStorage.setItem(`thinksy_class_babs_${classId}`, JSON.stringify(nextBabs));
          } catch { }
          changed = true;
        }
      });
      return changed ? nextMap : prevMap;
    });

    try {
      window.dispatchEvent(
        new CustomEvent("thinksy_bab_updated", {
          detail: {
            id: rawBab.id,
            judul: data.judul,
            deskripsi: data.deskripsi,
            isOpen: nextStatus,
          },
        })
      );
    } catch { }

    showToast(
      `Status bab "${data.judul}" diubah menjadi: ${nextStatus ? "Terbuka (Dapat Diakses Siswa)" : "Terkunci"
      }.`
    );
  };

  // Save Edit Bab to Supabase & localStorage


  // ─── ANNOUNCEMENT HANDLERS (STREAM FEED) ───
  const handleOpenCreateAnnouncement = () => {
    setEditingAnnouncement(null);
    setIsComposerModalOpen(true);
  };

  const handleOpenEditAnnouncement = (post: StreamAnnouncement) => {
    setEditingAnnouncement(post);
    setIsComposerModalOpen(true);
  };

  const handlePostOrUpdateAnnouncement = async (data: {
    text: string;
    subjectTag: string;
    className: string;
    attachments: AnnouncementAttachment[];
    id?: string;
  }) => {
    if (editingAnnouncement) {
      // Edit existing post
      const updatedList = announcements.map((p) =>
        p.id === editingAnnouncement.id
          ? {
            ...p,
            text: data.text,
            subjectTag: data.subjectTag,
            className: data.className,
            attachments: data.attachments,
          }
          : p
      );
      setAnnouncements(updatedList);
      try {
        localStorage.setItem("thinksy_class_announcements", JSON.stringify(updatedList));
      } catch { }

      fetch("/api/classroom/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          id: editingAnnouncement.id,
          text: data.text,
          attachments: data.attachments,
          subjectTag: data.subjectTag,
          className: data.className,
        }),
      }).catch(console.warn);

      broadcastEvent("ANNOUNCEMENT_UPDATED", {
        id: editingAnnouncement.id,
        text: data.text,
      });

      showToast("Pengumuman berhasil diperbarui!");
      setIsComposerModalOpen(false);
      setEditingAnnouncement(null);
      return;
    }

    // Create new post
    const newId = `post-${Date.now()}`;
    const newPost: StreamAnnouncement = {
      id: newId,
      authorName: currentSubject.teacher.name,
      authorAvatarText: currentSubject.teacher.avatarText,
      authorAvatarColor: currentSubject.teacher.avatarColor,
      timeAgo: "Baru saja",
      text: data.text,
      subjectTag: data.subjectTag || currentSubject.id,
      className: data.className || currentSubject.name,
      isPinned: false,
      attachments: data.attachments || [],
      comments: [],
      createdAt: new Date().toISOString(),
    };

    const updatedList = [newPost, ...announcements];
    setAnnouncements(updatedList);
    try {
      localStorage.setItem("thinksy_class_announcements", JSON.stringify(updatedList));
    } catch { }

    // Call API: creates post & immediately inserts notification into Supabase for all students
    try {
      await fetch("/api/classroom/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          id: newId,
          text: data.text,
          authorName: currentSubject.teacher.name,
          authorAvatarText: currentSubject.teacher.avatarText,
          authorAvatarColor: currentSubject.teacher.avatarColor,
          subjectTag: data.subjectTag || currentSubject.id,
          className: data.className || currentSubject.name,
          attachments: data.attachments || [],
        }),
      });
    } catch (err) {
      console.warn("[POST ANNOUNCEMENT API ERROR]", err);
    }

    // Realtime broadcast to student dashboard
    broadcastEvent("ANNOUNCEMENT_POSTED", {
      id: newId,
      authorName: currentSubject.teacher.name,
      text: data.text,
      timeAgo: "Baru saja",
      subjectTag: data.subjectTag || currentSubject.id,
    });

    window.dispatchEvent(
      new CustomEvent("thinksy_announcement_event", {
        detail: { action: "create", post: newPost },
      })
    );

    showToast("📢 Pengumuman berhasil disiarkan & masuk ke notifikasi dashboard siswa!");
    setIsComposerModalOpen(false);
  };

  const handleMoveToTop = (postId: string) => {
    const postIndex = announcements.findIndex((p) => p.id === postId);
    if (postIndex <= 0) {
      showToast("Pengumuman sudah berada di paling atas.");
      return;
    }
    const targetPost = announcements[postIndex];
    const rest = announcements.filter((p) => p.id !== postId);
    const updatedList = [targetPost, ...rest];
    setAnnouncements(updatedList);
    try {
      localStorage.setItem("thinksy_class_announcements", JSON.stringify(updatedList));
    } catch { }

    fetch("/api/classroom/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "move_to_top", id: postId }),
    }).catch(console.warn);

    showToast("Pengumuman berhasil dipindahkan ke posisi teratas!");
  };

  const handlePinAnnouncement = (postId: string) => {
    const post = announcements.find((p) => p.id === postId);
    if (!post) return;
    const nextPinned = !post.isPinned;
    const updatedList = announcements.map((p) =>
      p.id === postId ? { ...p, isPinned: nextPinned } : p
    );
    updatedList.sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0));
    setAnnouncements(updatedList);
    try {
      localStorage.setItem("thinksy_class_announcements", JSON.stringify(updatedList));
    } catch { }

    fetch("/api/classroom/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "pin", id: postId }),
    }).catch(console.warn);

    showToast(
      nextPinned
        ? "Pengumuman disematkan di paling atas."
        : "Sematkan pengumuman dibatalkan."
    );
  };

  const handleDeleteAnnouncement = (postId: string) => {
    const updatedList = announcements.filter((p) => p.id !== postId);
    setAnnouncements(updatedList);
    try {
      localStorage.setItem("thinksy_class_announcements", JSON.stringify(updatedList));
    } catch { }

    fetch("/api/classroom/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id: postId }),
    }).catch(console.warn);

    showToast("Pengumuman berhasil dihapus.");
  };

  const handleAddComment = (postId: string, text: string) => {
    if (!text.trim()) return;
    const newComment: AnnouncementComment = {
      id: `c-${Date.now()}`,
      authorName: currentSubject.teacher.name,
      authorRole: "Guru",
      text: text.trim(),
      timeAgo: "Baru saja",
      avatarText: currentSubject.teacher.avatarText,
      avatarColor: currentSubject.teacher.avatarColor,
    };

    const updatedList = announcements.map((p) => {
      if (p.id === postId) {
        return {
          ...p,
          comments: [...p.comments, newComment],
        };
      }
      return p;
    });

    setAnnouncements(updatedList);
    try {
      localStorage.setItem("thinksy_class_announcements", JSON.stringify(updatedList));
    } catch { }

    fetch("/api/classroom/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "comment",
        id: postId,
        comment: newComment,
      }),
    }).catch(console.warn);

    showToast("Komentar berhasil dikirim.");
  };

  // ─── CLASS CODE HANDLERS ───
  const handleSaveCustomClassCode = (newCode: string) => {
    const clean = newCode.trim().toUpperCase() || "7X9Q2K";
    currentSubject.subjectCode = clean;
    setCustomClassCodeInput(clean);
    setIsEditingClassCode(false);
    setClassCodeMenuOpen(false);

    try {
      const saved = localStorage.getItem("thinksy_guru_classes");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const updated = parsed.map((c: any) =>
            c.id === currentSubject.id ? { ...c, subjectCode: clean } : c
          );
          localStorage.setItem("thinksy_guru_classes", JSON.stringify(updated));
        }
      }
    } catch { }

    notifyClassUpdated();
    showToast(`✓ Kode kelas berhasil diubah menjadi: ${clean}`);
  };

  const handleResetClassCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let randomCode = "";
    for (let i = 0; i < 7; i++) {
      randomCode += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    handleSaveCustomClassCode(randomCode);
  };

  // ─── UPCOMING TASK HANDLERS ───
  const handleSaveUpcomingTask = async (taskData: {
    title: string;
    babNomor: number;
    babJudul: string;
    dueDate: string;
    dueTime: string;
    alsoScheduleCalendar?: boolean;
    calendarDate?: string;
  }) => {
    setUpcomingTask(taskData);
    try {
      localStorage.setItem("thinksy_upcoming_task_mat", JSON.stringify(taskData));
    } catch { }

    if (taskData.alsoScheduleCalendar && taskData.calendarDate) {
      try {
        await fetch("/api/guru/agenda", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            judul: `Tugas: ${taskData.title}`,
            deskripsi: `Bab ${taskData.babNomor}: ${taskData.babJudul}`,
            kategori: "tugas",
            tanggal: taskData.calendarDate,
            jam_mulai: `${taskData.dueTime || "23:59"} WIB`,
            jam: `${taskData.dueTime || "23:59"} WIB`,
            lokasi: currentSubject.room || "Ruang Kelas",
            target_type: "class",
            target_class_ids: [currentSubject.id],
            target_class_names: [currentSubject.name],
          }),
        });
      } catch {}
    }

    broadcastEvent("UPCOMING_TASK_UPDATED", taskData);
    window.dispatchEvent(
      new CustomEvent("thinksy_upcoming_task_event", { detail: taskData })
    );

    setIsUpcomingModalOpen(false);
    showToast(`✓ Tugas mendatang berhasil diatur: ${taskData.title}`);
  };

  const handleDeleteUpcomingTask = () => {
    setUpcomingTask(null);
    try {
      localStorage.removeItem("thinksy_upcoming_task_mat");
    } catch { }
    broadcastEvent("UPCOMING_TASK_DELETED", {});
    showToast("Tugas mendatang dihapus.");
  };


  // Copy Class Code
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    showToast(`Kode kelas "${code}" disalin ke clipboard!`);
  };

  // Dynamic Banner Artwork by Illustration
  const renderBannerGraphic = (type: string) => {
    if (type === "tech") {
      return (
        <div className="absolute right-0 top-0 bottom-0 w-2/3 pointer-events-none opacity-90 overflow-hidden flex items-center justify-end pr-6">
          <svg viewBox="0 0 600 240" className="h-full max-h-[220px] w-auto">
            {/* Tablet Mockup */}
            <rect x="180" y="20" width="170" height="130" rx="12" fill="#1E293B" stroke="#60A5FA" strokeWidth="4" />
            <rect x="195" y="35" width="140" height="100" rx="6" fill="#38BDF8" opacity="0.85" />
            <line x1="210" y1="55" x2="280" y2="55" stroke="#F97316" strokeWidth="4" strokeLinecap="round" />
            <line x1="210" y1="70" x2="310" y2="70" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
            <line x1="210" y1="85" x2="260" y2="85" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />

            {/* Laptop Mockup */}
            <rect x="330" y="40" width="230" height="150" rx="10" fill="#0F172A" stroke="#93C5FD" strokeWidth="5" />
            <rect x="345" y="55" width="200" height="110" rx="6" fill="#3B82F6" opacity="0.9" />
            {/* Keyboard base */}
            <path d="M300 195 L590 195 L570 215 L320 215 Z" fill="#CBD5E1" />
            {/* Laptop screen code bars */}
            <rect x="360" y="70" width="170" height="14" rx="3" fill="#1D4ED8" />
            <rect x="360" y="92" width="130" height="10" rx="2" fill="#93C5FD" />
            <rect x="360" y="108" width="150" height="10" rx="2" fill="#93C5FD" />
            <rect x="360" y="124" width="100" height="10" rx="2" fill="#93C5FD" />

            {/* Smartphone Mockup */}
            <rect x="250" y="110" width="85" height="120" rx="10" fill="#0F172A" stroke="#38BDF8" strokeWidth="3" />
            <rect x="260" y="122" width="65" height="95" rx="4" fill="#0284C7" />
          </svg>
        </div>
      );
    }

    if (type === "math") {
      return (
        <div className="absolute right-0 top-0 bottom-0 w-2/3 pointer-events-none opacity-85 overflow-hidden flex items-center justify-end pr-8">
          <svg viewBox="0 0 500 240" className="h-full max-h-[220px] w-auto">
            <circle cx="380" cy="110" r="85" fill="#2563EB" opacity="0.3" />
            <polygon points="260,180 430,180 430,50" fill="none" stroke="#60A5FA" strokeWidth="5" />
            <text x="320" y="210" fill="#93C5FD" fontSize="24" fontWeight="bold">a² + b² = c²</text>
            <text x="445" y="120" fill="#FBBF24" fontSize="26" fontWeight="bold">f(x)</text>
            <text x="230" y="80" fill="#34D399" fontSize="28" fontWeight="bold">√x</text>
            {/* Compass / Ruler */}
            <line x1="280" y1="30" x2="350" y2="180" stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
            <line x1="420" y1="30" x2="350" y2="180" stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
          </svg>
        </div>
      );
    }

    if (type === "literature") {
      return (
        <div className="absolute right-0 top-0 bottom-0 w-2/3 pointer-events-none opacity-85 overflow-hidden flex items-center justify-end pr-8">
          <svg viewBox="0 0 500 240" className="h-full max-h-[220px] w-auto">
            {/* Open Book */}
            <path d="M220 180 Q290 160 360 180 L360 80 Q290 60 220 80 Z" fill="#047857" stroke="#34D399" strokeWidth="4" />
            <path d="M360 180 Q430 160 500 180 L500 80 Q430 60 360 80 Z" fill="#065F46" stroke="#34D399" strokeWidth="4" />
            {/* Quill / Pen */}
            <path d="M240 60 Q270 20 310 10 Q300 40 270 80 Z" fill="#FBBF24" />
            <line x1="270" y1="80" x2="250" y2="110" stroke="#F59E0B" strokeWidth="3" />
            <text x="250" y="220" fill="#A7F3D0" fontSize="20" fontWeight="bold">Teks LHO & Puisi</text>
          </svg>
        </div>
      );
    }

    // Default English
    return (
      <div className="absolute right-0 top-0 bottom-0 w-2/3 pointer-events-none opacity-85 overflow-hidden flex items-center justify-end pr-8">
        <svg viewBox="0 0 500 240" className="h-full max-h-[220px] w-auto">
          {/* Globe & Speech Bubbles */}
          <circle cx="390" cy="120" r="75" fill="#B45309" opacity="0.35" stroke="#FBBF24" strokeWidth="4" />
          <path d="M260 60 Q290 40 330 60 Q370 80 340 100 L320 120 L315 100 Q260 100 260 60 Z" fill="#F59E0B" />
          <text x="280" y="80" fill="#1E293B" fontSize="16" fontWeight="bold">Hello!</text>
          <path d="M370 140 Q400 120 440 140 Q470 160 440 180 L430 200 L420 180 Q370 180 370 140 Z" fill="#60A5FA" />
          <text x="390" y="160" fill="#FFFFFF" fontSize="16" fontWeight="bold">Great!</text>
        </svg>
      </div>
    );
  };

  // JIKA SEDANG EDIT BAB: TAMPILKAN NORMAL SCREEN (Layar Mandiri, Luas, Profesional)
  if (isEditBabNormalScreenOpen && editingBab) {
    return (
      <EditBabNormalScreen
        bab={editingBab}
        subjectName={currentSubject.name}
        classNameTitle={`${currentSubject.name} (${currentSubject.section})`}
        initialTab={editBabInitialTab}
        onBack={() => setIsEditBabNormalScreenOpen(false)}
        onSaveSuccess={(updatedBab) => {
          setIsEditBabNormalScreenOpen(false);
          const supabaseId = updatedBab.supabaseId || SUPABASE_BAB_MAP[updatedBab.id];
          const updated = {
            ...babOverrides,
            [updatedBab.id]: {
              judul: updatedBab.judul,
              deskripsi: updatedBab.deskripsi,
              isOpen: updatedBab.isOpen,
              dueSoonDate: updatedBab.dueSoonDate,
              isScheduled: updatedBab.isScheduled,
              modules: updatedBab.modules,
              features: updatedBab.features,
              quiz: updatedBab.quiz,
            },
            ...(supabaseId
              ? {
                [supabaseId]: {
                  judul: updatedBab.judul,
                  deskripsi: updatedBab.deskripsi,
                  isOpen: updatedBab.isOpen,
                  dueSoonDate: updatedBab.dueSoonDate,
                  isScheduled: updatedBab.isScheduled,
                  modules: updatedBab.modules,
                  features: updatedBab.features,
                  quiz: updatedBab.quiz,
                },
              }
              : {}),
          };
          setBabOverrides(updated);

          // Update in classBabsMap as well if present
          setClassBabsMap((prevMap) => {
            const nextMap = { ...prevMap };
            let changed = false;
            Object.entries(nextMap).forEach(([classId, babs]) => {
              const foundIdx = babs.findIndex((b) => b.id === updatedBab.id);
              if (foundIdx !== -1) {
                const nextBabs = [...babs];
                nextBabs[foundIdx] = {
                  ...nextBabs[foundIdx],
                  judul: updatedBab.judul,
                  deskripsi: updatedBab.deskripsi,
                  isOpen: updatedBab.isOpen,
                  nomor: updatedBab.nomor,
                };
                nextMap[classId] = nextBabs;
                try {
                  localStorage.setItem(`thinksy_class_babs_${classId}`, JSON.stringify(nextBabs));
                } catch { }
                changed = true;
              }
            });
            return changed ? nextMap : prevMap;
          });

          showToast(`Bab "${updatedBab.judul}" berhasil diperbarui & disimpan!`);
        }}
      />
    );
  }

  return (
    <div className="space-y-6 w-full animate-in fade-in duration-150">
      {/* ════════════════════════════════════════════════════════════════════════════
          1. CLASSROOM MAIN TAB NAVIGATION (DI ATAS HEADER MATEMATIKA)
          Sesuai permintaan: Diletakkan di atas header matematika agar profesional
         ════════════════════════════════════════════════════════════════════════════ */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        {/* Tab-tab Navigasi Kelas (Stream, Classwork, People, Grades) */}
        <nav className="inline-flex items-center gap-1 bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs overflow-x-auto max-w-full">
          {[
            { id: "stream", label: "Stream", icon: Layers },
            { id: "classwork", label: "Classwork", icon: BookOpen },
            { id: "people", label: "People", icon: Users },
            { id: "grades", label: "Grades", icon: Award },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer select-none ${isActive
                    ? "bg-white text-[#1967D2] shadow-xs border border-slate-200/80"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                  }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-[#1967D2]" : "text-slate-400"}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Status Indikator Kelas Aktif */}
        <div className="hidden sm:flex items-center gap-2 text-xs">
          <span className="px-3.5 py-1.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold shadow-2xs flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Kelas Aktif • Semester Ganjil</span>
          </span>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-3 bg-[#0F172A] text-white px-5 py-3 rounded-2xl shadow-xl border border-slate-700 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-white ml-2">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          2. TAB 1: STREAM (SESUAI DENGAN SCREENSHOT 1 DARI PENGGUNA)
          Hero Banner + Class Code & Upcoming + Announcement Stream Feed + Bab-bab
         ════════════════════════════════════════════════════════════════════════════ */}
      {activeTab === "stream" && (
        <div className="space-y-6 w-full">
          {/* A. HERO BANNER PERSIS DENGAN GAMBAR 1 */}
          <div
            className={`relative rounded-3xl bg-gradient-to-r ${currentSubject.bgGradient} text-white p-6 sm:p-8 overflow-hidden shadow-sm min-h-[170px] sm:min-h-[210px] flex flex-col justify-between`}
            style={{ backgroundColor: currentSubject.themeColor }}
          >
            {/* Banner Background Graphic (Photo or Classroom-style SVG Illustration) */}
            <ClassBannerGraphic
              bannerType={currentSubject.bannerType || (currentSubject.bannerPhotoUrl ? "photo" : "illustration")}
              bannerIllustration={currentSubject.bannerIllustration}
              bannerPhotoUrl={currentSubject.bannerPhotoUrl}
              subjectName={currentSubject.name}
              isCompact={false}
            />

            {/* Top row: Subject Title & Customize Button */}
            <div className="flex items-start justify-between gap-4 relative z-10">
              <div className="space-y-1 max-w-md sm:max-w-xl">
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
                  {currentSubject.name}
                </h1>
                <p className="text-xs sm:text-sm text-slate-200 font-medium opacity-90">
                  {currentSubject.section} • {currentSubject.room}
                </p>
              </div>

              {/* Customize Button (Matches Screenshot 1) */}
              <button
                type="button"
                onClick={() => setIsCustomizeBannerModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-slate-900 text-xs font-bold hover:bg-slate-100 shadow-sm transition cursor-pointer shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                <span>Customize</span>
              </button>
            </div>

            {/* Bottom info icon */}
            <div className="flex items-center justify-between pt-4 relative z-10">
              <div className="flex items-center gap-2 text-[11px] text-slate-200">
                <span className="bg-white/20 px-2.5 py-0.5 rounded-full backdrop-blur-xs font-semibold">
                  Pengajar: {currentSubject.teacher.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => showToast(`Info Kelas: ${currentSubject.name} - ${currentSubject.section}`)}
                className="w-7 h-7 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition cursor-pointer"
                title="Informasi Kelas"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* B. DUA KOLOM: KIRI (Class code & Upcoming) + KANAN (Stream Feed & Bab) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* KOLOM KIRI (3/12): Class Code & Upcoming */}
            <div className="lg:col-span-4 space-y-4">
              {/* Card 1: Class code (Matches Screenshot 1 & 3) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3 relative">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Class code</span>
                  <div className="relative" ref={classCodeMenuRef}>
                    <button
                      type="button"
                      onClick={() => setClassCodeMenuOpen(!classCodeMenuOpen)}
                      className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                      title="Opsi kode kelas"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {/* Kebab Dropdown Menu (Matches Screenshot 3) */}
                    {classCodeMenuOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-30 animate-in fade-in zoom-in-95 duration-100 text-xs font-medium text-slate-700">
                        <button
                          type="button"
                          onClick={() => {
                            handleCopyCode(currentSubject.subjectCode);
                            setClassCodeMenuOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition text-slate-800"
                        >
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>Copy class code</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const inviteUrl = `${window.location.origin}/dashboard?joinCode=${currentSubject.subjectCode}`;
                            navigator.clipboard.writeText(inviteUrl);
                            showToast("Link undangan kelas berhasil disalin!");
                            setClassCodeMenuOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition text-slate-800"
                        >
                          <Link2 className="w-3.5 h-3.5 text-slate-500" />
                          <span>Copy invite link</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCustomClassCodeInput(currentSubject.subjectCode);
                            setIsEditingClassCode(true);
                            setClassCodeMenuOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition text-blue-600 font-bold"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                          <span>Edit class code</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            handleResetClassCode();
                            setClassCodeMenuOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer transition text-amber-600"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-amber-500" />
                          <span>Reset code</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Class Code Display or Inline Edit */}
                {!isEditingClassCode ? (
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-black text-[#1967D2] tracking-wider select-all font-mono">
                      {currentSubject.subjectCode}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(currentSubject.subjectCode)}
                        className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition cursor-pointer"
                        title="Salin kode kelas"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsClassCodeModalOpen(true)}
                        className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition cursor-pointer"
                        title="Perbesar kode kelas ke layar penuh"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1 animate-in fade-in">
                    <input
                      type="text"
                      maxLength={10}
                      value={customClassCodeInput}
                      onChange={(e) => setCustomClassCodeInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: MATRPL"
                      className="w-full text-sm font-mono font-bold px-3 py-1.5 rounded-xl border border-blue-400 bg-blue-50/50 text-blue-900 focus:outline-none uppercase"
                    />
                    <div className="flex items-center justify-end gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setIsEditingClassCode(false)}
                        className="px-2.5 py-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveCustomClassCode(customClassCodeInput)}
                        className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Card 2: Upcoming with "+" Button (Matches Screenshot 1 & User Request) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-slate-700">Upcoming</div>
                  <button
                    type="button"
                    onClick={() => setIsUpcomingModalOpen(true)}
                    className="w-6 h-6 rounded-full hover:bg-blue-50 text-slate-500 hover:text-[#1967D2] flex items-center justify-center transition cursor-pointer border border-transparent hover:border-blue-200"
                    title="Atur / Tambah Tugas Mendatang Matematika"
                  >
                    <Plus className="w-4 h-4 font-bold" />
                  </button>
                </div>

                {upcomingTask ? (
                  <div className="space-y-2 bg-blue-50/60 p-3 rounded-xl border border-blue-100">
                    <div className="flex items-start justify-between gap-1.5">
                      <h4 className="text-xs font-bold text-blue-950 leading-tight">
                        {upcomingTask.title}
                      </h4>
                      <button
                        type="button"
                        onClick={handleDeleteUpcomingTask}
                        className="text-slate-400 hover:text-rose-600 p-0.5"
                        title="Hapus tugas mendatang"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 text-[10px] text-blue-700 font-semibold">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded-md bg-white border border-blue-200">
                          Bab {upcomingTask.babNomor}
                        </span>
                        <span>Due {upcomingTask.dueDate}, {upcomingTask.dueTime}</span>
                      </div>
                      <ScheduleToCalendarButton
                        defaults={{
                          judul: `Tugas: ${upcomingTask.title}`,
                          deskripsi: `Bab ${upcomingTask.babNomor}: ${upcomingTask.babJudul}`,
                          kategori: "tugas",
                          jam: `${upcomingTask.dueTime || "23:59"} WIB`,
                          lokasi: currentSubject.room || "Ruang Kelas",
                          target_type: "class",
                          target_class_ids: [currentSubject.id],
                        }}
                        className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-50 border border-blue-200 text-[#0B57D0] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 font-medium">
                    No work due soon
                  </p>
                )}

                <div className="pt-1 text-right flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setIsUpcomingModalOpen(true)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-blue-600 cursor-pointer"
                  >
                    + Atur tugas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("classwork")}
                    className="text-xs font-bold text-[#1967D2] hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
              </div>
            </div>

            {/* KOLOM KANAN (8/12): Announcement Buttons + Post Stream Feed + Bab Bab */}
            <div className="lg:col-span-8 space-y-5">
              {/* Quick Announcement Row (Matches Screenshot 1) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-2xs flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleOpenCreateAnnouncement}
                  className="flex-1 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-blue-50/80 hover:bg-blue-100 text-[#1967D2] text-xs font-bold transition cursor-pointer text-left border border-blue-200/60"
                >
                  <Edit3 className="w-4 h-4 text-[#1967D2]" />
                  <span>New announcement</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (announcements.length > 0) {
                      handleOpenEditAnnouncement(announcements[0]);
                    } else {
                      handleOpenCreateAnnouncement();
                    }
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  <RepeatIcon className="w-4 h-4 text-slate-500" />
                  <span>Repost</span>
                </button>
              </div>

              {/* STREAM POSTS FEED */}
              <div className="space-y-4">
                {/* Real Class Announcement Cards with 3-Dots (Move to top, Pin, Edit, Delete, Copy link) */}
                {announcements
                  .filter((a) => a.subjectTag === currentSubject.id || !a.subjectTag || a.subjectTag === "all")
                  .map((post) => (
                    <ClassAnnouncementCard
                      key={post.id}
                      post={post}
                      currentUserName={currentSubject.teacher.name}
                      currentUserRole="Guru"
                      isTeacher={true}
                      onMoveToTop={handleMoveToTop}
                      onPin={handlePinAnnouncement}
                      onEdit={handleOpenEditAnnouncement}
                      onDelete={handleDeleteAnnouncement}
                      onAddComment={handleAddComment}
                      onShowToast={showToast}
                    />
                  ))}

                {/* 2. DAFTAR ISI BAB PEMBELAJARAN KELAS AKTIF DI STREAM */}
                <div className="pt-4 space-y-4">
                  {/* Single Active Class Bab Section */}
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                    {/* Subject Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold text-sm text-white shrink-0 shadow-2xs ${currentSubject.id === "mat-8"
                              ? "bg-blue-600"
                              : currentSubject.id === "ipa-8"
                                ? "bg-emerald-600"
                                : "bg-slate-800"
                            }`}
                        >
                          {currentSubject.name.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                              {currentSubject.name}
                            </h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 text-slate-600">
                              {currentSubject.babs.length} Bab
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 font-medium">
                            {currentSubject.section} • Pengajar: {currentSubject.teacher.name}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenCreateBab(currentSubject.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-2xs"
                          title="Tambah Bab Baru ke Kelas Ini"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Bab</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTab("classwork")}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer shadow-2xs"
                        >
                          <span>Buka Classwork</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Bab Cards Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {currentSubject.babs.length === 0 ? (
                        <div className="col-span-full py-10 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center flex flex-col items-center justify-center space-y-3">
                          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#1967D2] flex items-center justify-center shadow-inner">
                            <Layers className="w-6 h-6" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-slate-800">
                              Belum ada bab yang dibuat untuk kelas {currentSubject.name}
                            </p>
                            <p className="text-xs text-slate-500 max-w-md">
                              Kelas baru dimulai tanpa bab awal. Klik tombol di bawah untuk membuat bab dan menyusun modul pembelajaran pertama Anda.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenCreateBab(currentSubject.id)}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs cursor-pointer mt-1"
                          >
                            <Plus className="w-4 h-4" />
                            <span> Buat Bab Pertama</span>
                          </button>
                        </div>
                      ) : (
                        currentSubject.babs.map((rawBab) => {
                          const bab = getBabData(rawBab);
                          return (
                            <div
                              key={bab.id}
                              className="bg-slate-50/70 hover:bg-white rounded-2xl border border-slate-200 p-4 transition hover:shadow-xs hover:border-blue-300 space-y-3 flex flex-col justify-between"
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${currentSubject.id === "mat-8"
                                          ? "bg-blue-100 text-blue-700"
                                          : currentSubject.id === "ipa-8"
                                            ? "bg-emerald-100 text-emerald-700"
                                            : "bg-slate-200 text-slate-800"
                                        }`}
                                    >
                                      {bab.nomor}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleBabStatus(rawBab)}
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition cursor-pointer flex items-center gap-1 ${bab.isOpen
                                          ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                                          : "bg-slate-200 text-slate-600 border-slate-300 hover:bg-slate-300"
                                        }`}
                                      title="Klik untuk membuka/mengunci akses siswa ke bab ini"
                                    >
                                      {bab.isOpen ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                                      <span>{bab.isOpen ? "Akses Terbuka" : "Terkunci"}</span>
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <span className="text-[10px] font-semibold text-slate-400 mr-1">
                                      {bab.materials.length} Item
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditBab(rawBab)}
                                      className="p-1.5 text-slate-400 hover:text-[#1967D2] hover:bg-blue-50 rounded-lg transition cursor-pointer"
                                      title="Edit Bab Ini"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <h5 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                                  {bab.judul}
                                </h5>

                                <p className="text-[11px] text-slate-500 font-medium leading-relaxed line-clamp-2">
                                  {bab.deskripsi}
                                </p>
                              </div>

                              {/* Materials Preview */}
                              {bab.materials.length > 0 && (
                                <div className="pt-2 border-t border-slate-200/80 space-y-1">
                                  {bab.materials.slice(0, 2).map((mat) => (
                                    <div
                                      key={mat.id}
                                      onClick={() => setActiveTab("classwork")}
                                      className="flex items-center justify-between p-1.5 rounded-lg hover:bg-blue-50 transition cursor-pointer text-[11px]"
                                    >
                                      <div className="flex items-center gap-2 truncate pr-2">
                                        {mat.type === "quiz" ? (
                                          <CheckSquare className="w-3 h-3 text-amber-600 shrink-0" />
                                        ) : mat.type === "assignment" ? (
                                          <FileText className="w-3 h-3 text-blue-600 shrink-0" />
                                        ) : (
                                          <BookOpen className="w-3 h-3 text-emerald-600 shrink-0" />
                                        )}
                                        <span className="font-semibold text-slate-700 truncate">
                                          {mat.title}
                                        </span>
                                      </div>
                                      <span className="text-[10px] text-slate-400 font-medium shrink-0">
                                        {mat.dueDate ? `Due: ${mat.dueDate}` : mat.postedDate}
                                      </span>
                                    </div>
                                  ))}
                                  {bab.materials.length > 2 && (
                                    <div className="text-right pt-0.5">
                                      <button
                                        type="button"
                                        onClick={() => setActiveTab("classwork")}
                                        className="text-[10px] font-bold text-[#1967D2] hover:underline cursor-pointer"
                                      >
                                        +{bab.materials.length - 2} materi lainnya di Classwork
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          3. TAB 2: CLASSWORK (SESUAI DENGAN SCREENSHOT 2 DARI PENGGUNA)
          Tombol "+ Create" + Dropdown (Assignment, Quiz, Question, Material, Topic)
         ════════════════════════════════════════════════════════════════════════════ */}
      {activeTab === "classwork" && (
        <div className="space-y-6 w-full">
          {/* Top Classwork Bar: + Create Button & + Tambah Bab Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              {/* + Create Button with Dropdown */}
              <div className="relative" ref={createDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsCreateDropdownOpen(!isCreateDropdownOpen)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1967D2] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-white" />
                  <span>Create</span>
                  <ChevronDown className="w-3.5 h-3.5 text-blue-100 ml-1" />
                </button>

                {/* Dropdown Menu (Matches Screenshot 2 exact 6 options) */}
                {isCreateDropdownOpen && (
                  <div className="absolute left-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-40 animate-in fade-in zoom-in-95 duration-100">
                    {[
                      { type: "assignment", label: "Assignment", icon: FileText, desc: "Tugas pekerjaan rumah/proyek" },
                      { type: "quiz", label: "Quiz assignment", icon: CheckSquare, desc: "Kuis evaluasi pilihan ganda" },
                      { type: "question", label: "Question", icon: HelpCircle, desc: "Pertanyaan diskusi kelas" },
                      { type: "material", label: "Material", icon: BookOpen, desc: "Modul bacaan & rangkuman materi" },
                      { type: "reuse", label: "Reuse post", icon: RepeatIcon, desc: "Gunakan kembali postingan tugas" },
                      { type: "topic", label: "Topic (Bab Baru)", icon: Layers, desc: "Buat Bab / Topik baru" },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.type}
                          type="button"
                          onClick={() => {
                            if (opt.type === "reuse") {
                              showToast("Pilih tugas sebelumnya untuk digunakan kembali.");
                            } else if (opt.type === "topic") {
                              handleOpenCreateBab(currentSubject.id);
                            } else {
                              setCreateModalType((opt.type === "question" ? "assignment" : opt.type) as any);
                              setIsCreateModalOpen(true);
                            }
                            setIsCreateDropdownOpen(false);
                          }}
                          className="w-full px-4 py-2.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-50 flex items-center gap-3 transition cursor-pointer"
                        >
                          <Icon className="w-4 h-4 text-[#1967D2]" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Tombol Langsung: + Tambah Bab Baru */}
              <button
                type="button"
                onClick={() => handleOpenCreateBab(currentSubject.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
                title="Tambah Bab Baru ke Kelas Ini"
              >
                <Plus className="w-4 h-4 text-white" />
                <span>Tambah Bab</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-medium hidden md:inline">
                Mata Pelajaran: <strong className="text-slate-800">{currentSubject.name}</strong>
              </span>
            </div>
          </div>

          {currentSubject.babs.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-2xs">
              <ClassworkEmptyGraphic onAddBab={() => handleOpenCreateBab(currentSubject.id)} />
            </div>
          ) : (
            /* Bab-bab & Material List organized by Topic */
            <div className="space-y-6">
              {currentSubject.babs.map((rawBab) => {
                const bab = getBabData(rawBab);
                return (
                  <div key={bab.id} className="space-y-3">
                    {/* Topic Header Bar */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-blue-100 text-blue-700 font-extrabold text-xs flex items-center justify-center shrink-0">
                          {bab.nomor}
                        </span>
                        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                          <span>{bab.judul}</span>
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleBabStatus(rawBab)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${bab.isOpen
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                            }`}
                          title="Klik untuk membuka/mengunci akses bab ini bagi siswa"
                        >
                          {bab.isOpen ? <Unlock className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3.5 h-3.5 text-slate-400" />}
                          <span>{bab.isOpen ? "Terbuka" : "Terkunci"}</span>
                        </button>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const key = `bab:${rawBab.id}`;
                              setOpenClassworkMenuKey((prev) => (prev === key ? null : key));
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                            title="Menu aksi bab"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {openClassworkMenuKey === `bab:${rawBab.id}` && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 mt-1.5 w-52 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-30 text-xs font-semibold text-slate-700"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenClassworkMenuKey(null);
                                  handleOpenEditBab(rawBab, "info");
                                }}
                                className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                                <span>Edit Info &amp; Jadwal Bab</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenClassworkMenuKey(null);
                                  handleOpenEditBab(rawBab, "materi");
                                }}
                                className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                              >
                                <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Kelola &amp; Edit Materi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenClassworkMenuKey(null);
                                  handleOpenEditBab(rawBab, "quiz");
                                }}
                                className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                              >
                                <CheckSquare className="w-3.5 h-3.5 text-amber-600" />
                                <span>Kelola Soal Kuis Bab</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenClassworkMenuKey(null);
                                  handleToggleBabStatus(rawBab);
                                }}
                                className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                              >
                                {bab.isOpen ? (
                                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                                )}
                                <span>{bab.isOpen ? "Kunci Akses Bab" : "Buka Akses Bab"}</span>
                              </button>
                              <div className="my-1 border-t border-slate-100" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenClassworkMenuKey(null);
                                  handleDeleteBab(rawBab);
                                }}
                                className="w-full px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus Bab</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Items in this Topic */}
                    {bab.materials.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 text-xs font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                        Belum ada materi atau tugas yang ditambahkan ke topik ini. Klik <strong>+ Create</strong> untuk menambahkan.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {bab.materials.map((mat) => {
                          const matMenuKey = `mat:${rawBab.id}:${mat.id}`;
                          const isQuiz = mat.type === "quiz";
                          return (
                          <div
                            key={mat.id}
                            onClick={() =>
                              handleOpenEditBab(rawBab, isQuiz ? "quiz" : "materi")
                            }
                            className="bg-white rounded-2xl border border-slate-200 p-4 hover:shadow-xs hover:border-blue-200 transition flex items-center justify-between gap-4 cursor-pointer group"
                          >
                            <div className="flex items-center gap-3.5">
                              <div
                                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${mat.type === "quiz"
                                    ? "bg-amber-50 text-amber-600 border border-amber-200"
                                    : mat.type === "assignment"
                                      ? "bg-blue-50 text-blue-600 border border-blue-200"
                                      : "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                  }`}
                              >
                                {mat.type === "quiz" ? (
                                  <CheckSquare className="w-5 h-5" />
                                ) : mat.type === "assignment" ? (
                                  <FileText className="w-5 h-5" />
                                ) : (
                                  <BookOpen className="w-5 h-5" />
                                )}
                              </div>
                              <div>
                                <h4 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#1967D2] transition">
                                  {mat.title}
                                </h4>
                                <span className="text-[11px] text-slate-400 font-medium">
                                  {mat.dueDate ? `Batas waktu: ${mat.dueDate}` : `Diposting: ${mat.postedDate}`}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {mat.points && (
                                <span className="text-xs font-bold text-slate-600 px-2.5 py-1 bg-slate-100 rounded-lg">
                                  {mat.points} Poin
                                </span>
                              )}
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenClassworkMenuKey((prev) =>
                                      prev === matMenuKey ? null : matMenuKey
                                    );
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                                  title="Menu aksi materi"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>

                                {openClassworkMenuKey === matMenuKey && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute right-0 mt-1.5 w-48 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-30 text-xs font-semibold text-slate-700"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenClassworkMenuKey(null);
                                        handleOpenEditBab(
                                          rawBab,
                                          isQuiz ? "quiz" : "materi"
                                        );
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                                      <span>
                                        {isQuiz ? "Edit Soal Kuis" : "Edit Isi Materi"}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenClassworkMenuKey(null);
                                        handleQuickRenameMaterial(
                                          rawBab,
                                          mat.id,
                                          mat.title
                                        );
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                                      <span>Ganti Judul</span>
                                    </button>
                                    <div className="my-1 border-t border-slate-100" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenClassworkMenuKey(null);
                                        handleDeleteMaterial(
                                          rawBab,
                                          mat.id,
                                          mat.title
                                        );
                                      }}
                                      className="w-full px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Hapus</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          4. TAB 3: PEOPLE (SESUAI DENGAN SCREENSHOT 3 DARI PENGGUNA)
          Teachers section + Students section (data Supabase)
         ════════════════════════════════════════════════════════════════════════════ */}
      {activeTab === "people" && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 space-y-8 shadow-2xs w-full">
          {/* TEACHERS SECTION (Matches Screenshot 3) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#1967D2]">
              <h2 className="text-2xl font-normal text-[#1967D2] font-sans">
                Teachers
              </h2>
              <button
                type="button"
                onClick={() => showToast("Buka dialog undang guru kolaborator.")}
                className="p-2 text-[#1967D2] hover:bg-blue-50 rounded-full transition cursor-pointer"
                title="Invite teacher"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {(teachersList.length > 0
                ? teachersList
                : [
                    {
                      id: "owner",
                      name: currentSubject.teacher?.name || "Guru Pengampu",
                      role: "Guru Pengampu",
                    },
                  ]
              ).map((teacher) => (
                <div key={teacher.id} className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                      {(teacher.name || "G").trim().charAt(0).toUpperCase()}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs sm:text-sm font-semibold text-slate-800">
                        {teacher.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {teacher.role || "Guru Pengampu"}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* STUDENTS SECTION (Matches Screenshot 3 + Real Data Supabase) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#1967D2]">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-normal text-[#1967D2] font-sans">
                  Students
                </h2>
                <span className="text-xs text-slate-400 font-bold">
                  {studentsList.length} students
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => showToast("Dialog undang siswa via email/kode kelas.")}
                  className="p-2 text-[#1967D2] hover:bg-blue-50 rounded-full transition cursor-pointer"
                  title="Invite students"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            {studentsList.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-2xs">
                <PeopleEmptyGraphic onInvite={() => showToast("Dialog undang siswa via email atau kode kelas dibuka.")} />
              </div>
            ) : (
              /* Student List */
              <div className="divide-y divide-slate-100">
                {studentsList.map((st) => (
                  <div key={st.id} className="py-3 flex items-center justify-between hover:bg-slate-50 px-2 rounded-xl transition">
                    <div className="flex items-center gap-3.5">
                      <div className="relative w-9 h-9 rounded-full overflow-hidden bg-slate-200 border border-slate-300 shrink-0">
                        <Image
                          src={resolveStudentPhoto(st)}
                          alt={st.name}
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                      <div>
                        <span className="text-xs sm:text-sm font-semibold text-slate-900 block">
                          {st.name}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          NISN {st.nisn} • Rombel {st.kelas}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                        {st.points} Poin
                      </span>
                      <button className="p-1 text-slate-400 hover:text-slate-600">
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          5. TAB 4: GRADES (SESUAI DENGAN SCREENSHOT 4 DARI PENGGUNA)
          Buku Nilai Gradebook Siswa
         ════════════════════════════════════════════════════════════════════════════ */}
      {activeTab === "grades" && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 space-y-6 shadow-2xs w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Buku Nilai & Rekap Hasil Belajar</h2>
              <p className="text-xs text-slate-500 font-medium">
                Rekap perolehan nilai siswa untuk {currentSubject.name}.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-blue-50 text-[#1967D2] border border-blue-200">
                Passing Grade (KKM): 75
              </span>
            </div>
          </div>

          {studentsList.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-2xs">
              <GradesEmptyGraphic onInvite={() => showToast("Dialog undang siswa via email atau kode kelas dibuka.")} />
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Nama Siswa</th>
                    <th className="py-3 px-3 text-center">Bab 1 Quiz</th>
                    <th className="py-3 px-3 text-center">Bab 2 Tugas</th>
                    <th className="py-3 px-3 text-center">Kuis Sokratik</th>
                    <th className="py-3 px-3 text-center">PTS Asesmen</th>
                    <th className="py-3 px-4 text-center">Rata-rata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {studentsList.map((st) => {
                    return (
                      <tr key={st.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{st.name}</div>
                          <div className="text-[10px] text-slate-400">NISN {st.nisn}</div>
                        </td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-400">-</td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-400">-</td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-400">-</td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-400">-</td>
                        <td className="py-3 px-4 text-center">
                          <span className="font-bold text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-500">
                            Belum Ada Nilai
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          MODAL 1: FULLSCREEN CLASS CODE DISPLAY (Ketika icon [ ] diklik di banner)
         ════════════════════════════════════════════════════════════════════════════ */}
      {isClassCodeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-8 max-w-lg w-full text-center space-y-6 shadow-2xl relative">
            <button
              onClick={() => setIsClassCodeModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Kode Gabung Kelas Siswa
              </span>
              <h3 className="text-lg font-black text-slate-900">{currentSubject.name}</h3>
            </div>

            <div className="p-8 bg-blue-50/70 rounded-3xl border-2 border-blue-200">
              <span className="text-5xl sm:text-6xl font-black text-[#1967D2] tracking-widest font-mono select-all">
                {currentSubject.subjectCode}
              </span>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  handleCopyCode(currentSubject.subjectCode);
                  setIsClassCodeModalOpen(false);
                }}
                className="px-6 py-2.5 rounded-full bg-[#1967D2] hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Copy className="w-4 h-4" />
                <span>Salin Kode Kelas</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          MODAL 2: CUSTOMIZE BANNER TEMA KELAS
         ════════════════════════════════════════════════════════════════════════════ */}
      {isCustomizeBannerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-base">Customize Class Theme</h3>
              <button onClick={() => setIsCustomizeBannerModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-700">Pilih Ilustrasi Tema Banner</label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: "tech", label: "Technology & Code", color: "bg-slate-800" },
                  { id: "math", label: "Mathematics & Geometri", color: "bg-blue-800" },
                  { id: "literature", label: "Bahasa & Sastra", color: "bg-emerald-800" },
                  { id: "english", label: "English & World", color: "bg-amber-800" },
                ].map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => {
                      showToast(`Tema banner ${th.label} diterapkan.`);
                      setIsCustomizeBannerModalOpen(false);
                    }}
                    className={`p-3 rounded-2xl text-left border transition cursor-pointer ${currentSubject.bannerIllustration === th.id
                        ? "border-[#1967D2] ring-2 ring-blue-500/20"
                        : "border-slate-200 hover:border-slate-300"
                      }`}
                  >
                    <div className={`w-full h-12 rounded-xl ${th.color} mb-2`} />
                    <span className="text-xs font-bold text-slate-800 block">{th.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          MODAL 3: CREATE ASSIGNMENT / MATERIAL MODAL
         ════════════════════════════════════════════════════════════════════════════ */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-base">
                {createModalType === "assignment"
                  ? "Buat Tugas Baru"
                  : createModalType === "quiz"
                    ? "Buat Kuis Evaluasi"
                    : createModalType === "topic"
                      ? "Tambah Topik / Bab Baru"
                      : "Tambah Modul Materi"}
              </h3>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                showToast("Berhasil diterbitkan ke daftar tugas kelas!");
                setIsCreateModalOpen(false);
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Judul *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bab 4: Latihan Mandiri SPLDV"
                  className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#1967D2]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Deskripsi / Petunjuk</label>
                <textarea
                  rows={3}
                  placeholder="Petunjuk pengerjaan tugas atau rangkuman materi..."
                  className="w-full text-xs font-medium p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#1967D2]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#1967D2] text-white text-xs font-bold hover:bg-blue-600 cursor-pointer"
                >
                  Terbitkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════════
          MODAL: CREATE NEW BAB (TERINTEGRASI KE KELAS GURU & DASHBOARD SISWA)
         ════════════════════════════════════════════════════════════════════════════ */}
      {isCreateBabModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full space-y-4 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg flex items-center gap-2">
                  <Layers className="w-5 h-5 text-emerald-600" />
                  <span>Tambah Bab Baru</span>
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Mata Pelajaran: <strong className="text-slate-700">{allSubjects.find((s) => s.id === newBabTargetClassId)?.name || currentSubject.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateBabModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewBab} className="space-y-4">
              <div className="grid grid-cols-4 gap-3">
                <div className="col-span-1">
                  <label className="text-xs font-bold text-slate-700 mb-1 block">Nomor Bab</label>
                  <input
                    type="number"
                    min={1}
                    value={newBabNomor}
                    onChange={(e) => setNewBabNomor(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full text-xs font-bold px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 text-center"
                  />
                </div>
                <div className="col-span-3">
                  <label className="text-xs font-bold text-slate-700 mb-1 block">Judul Bab *</label>
                  <input
                    type="text"
                    required
                    value={newBabJudul}
                    onChange={(e) => setNewBabJudul(e.target.value)}
                    placeholder="Contoh: Bab 1: Eksplorasi Keanekaragaman Hayati"
                    className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Deskripsi / Capaian Pembelajaran</label>
                <textarea
                  rows={2}
                  value={newBabDeskripsi}
                  onChange={(e) => setNewBabDeskripsi(e.target.value)}
                  placeholder="Ringkasan apa yang akan dipelajari siswa di bab ini..."
                  className="w-full text-xs font-medium p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Daftar Sub-Materi Awal</span>
                  <span className="text-[10px] text-slate-400 font-normal">Satu judul per baris</span>
                </label>
                <textarea
                  rows={3}
                  value={newBabModulesInput}
                  onChange={(e) => setNewBabModulesInput(e.target.value)}
                  placeholder="Pengenalan Konsep & Tujuan Pembelajaran&#10;Pendalaman Materi & Diskusi&#10;Latihan Mandiri & Evaluasi"
                  className="w-full text-xs font-mono p-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-600 bg-slate-50/50"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-slate-800 block">Status Akses Siswa</span>
                  <span className="text-[11px] text-slate-500 block">
                    {newBabIsOpen ? "Terbuka — Siswa dapat langsung mengakses bab ini" : "Terkunci — Siswa belum dapat membuka materi bab"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setNewBabIsOpen(!newBabIsOpen)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${newBabIsOpen ? "bg-emerald-100 text-emerald-800 border border-emerald-300" : "bg-slate-200 text-slate-700"
                    }`}
                >
                  {newBabIsOpen ? <Unlock className="w-3.5 h-3.5 text-emerald-700" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{newBabIsOpen ? "Terbuka" : "Terkunci"}</span>
                </button>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateBabModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-sm flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 text-white" />
                  <span>Buat & Terbitkan Bab</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 3: CLASS CODE FULLSCREEN / PROJECTOR POPUP                     */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {isClassCodeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setIsClassCodeModalOpen(false)}
        >
          <div
            className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden text-slate-900 animate-in zoom-in-95 duration-150 flex flex-col p-6 sm:p-8 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Title and Close Button */}
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-900 font-sans tracking-tight">
                  {currentSubject.name}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  {currentSubject.section} • {currentSubject.room}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsClassCodeModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Huge Class Code Display */}
            <div className="py-8 sm:py-10 px-6 rounded-2xl bg-blue-50/60 border-2 border-dashed border-blue-200 flex flex-col items-center justify-center text-center space-y-2 select-all">
              <span className="text-xs font-bold text-blue-700 uppercase tracking-widest">
                Kode Kelas Resmi
              </span>
              <span className="text-5xl sm:text-6xl font-black font-mono tracking-widest text-[#1967D2]">
                {currentSubject.subjectCode}
              </span>
              <p className="text-xs text-slate-500 font-medium pt-1">
                Berikan kode ini kepada siswa untuk bergabung ke kelas melalui menu (+) di atas dashboard siswa.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyCode(currentSubject.subjectCode)}
                  className="px-4 py-2.5 rounded-xl bg-[#1967D2] text-white text-xs font-bold hover:bg-blue-700 transition cursor-pointer shadow-xs flex items-center gap-2"
                >
                  <Copy className="w-4 h-4" />
                  <span>Salin Kode Kelas</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      navigator.clipboard.writeText(
                        `${window.location.origin}/dashboard?join=${currentSubject.subjectCode}`
                      );
                    }
                    showToast("Link undangan kelas disalin ke clipboard!");
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 transition cursor-pointer flex items-center gap-2"
                >
                  <Link2 className="w-4 h-4" />
                  <span>Salin Link Undangan</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsClassCodeModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-bold transition cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}



      {/* MODAL SESUAIKAN BANNER & FOTO KELAS */}
      <CustomizeBannerModal
        isOpen={isCustomizeBannerModalOpen}
        onClose={() => setIsCustomizeBannerModalOpen(false)}
        classNameTitle={currentSubject.name}
        sectionTitle={currentSubject.section}
        roomTitle={currentSubject.room}
        tokenCode={currentSubject.subjectCode}
        initialType={currentSubject.bannerType || (currentSubject.bannerPhotoUrl ? "photo" : "illustration")}
        initialIllustration={currentSubject.bannerIllustration}
        initialPhotoUrl={currentSubject.bannerPhotoUrl}
        initialThemeColor={currentSubject.themeColor}
        initialBgGradient={currentSubject.bgGradient}
        onSave={(data) => {
          const updatedSubject = {
            ...currentSubject,
            bannerType: data.bannerType,
            bannerIllustration: data.bannerIllustration,
            bannerPhotoUrl: data.bannerPhotoUrl,
            themeColor: data.themeColor,
            bgGradient: data.bgGradient,
          };
          if (onUpdateClass) {
            onUpdateClass(updatedSubject);
          }
          try {
            const stored = localStorage.getItem("thinksy_guru_classes");
            if (stored) {
              const parsed = JSON.parse(stored);
              if (Array.isArray(parsed)) {
                const updatedList = parsed.map((c: any) =>
                  c.id === currentSubject.id ? { ...c, ...data } : c
                );
                localStorage.setItem("thinksy_guru_classes", JSON.stringify(updatedList));
              }
            } else {
              localStorage.setItem("thinksy_guru_classes", JSON.stringify([updatedSubject]));
            }
          } catch { }
          notifyClassUpdated();
          showToast("Tampilan banner dan foto kelas berhasil diperbarui!");
          setIsCustomizeBannerModalOpen(false);
        }}
      />

      {/* MODAL COMPOSER ANNOUNCEMENT (SESUAI SCREENSHOT 2 DENGAN TOOLBAR FORMAT B, I, U, LIST & ATTACHMENT) */}
      <AnnouncementComposerModal
        isOpen={isComposerModalOpen}
        onClose={() => {
          setIsComposerModalOpen(false);
          setEditingAnnouncement(null);
        }}
        onSubmit={handlePostOrUpdateAnnouncement}
        editingPost={editingAnnouncement}
        availableClasses={allSubjects.map((s) => ({ id: s.id, name: s.name }))}
        currentClassId={currentSubject.id}
      />

      {/* MODAL SETTING TUGAS UPCOMING MATEMATIKA (SESUAI REQUEST USER) */}
      {isUpcomingModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
          onClick={() => setIsUpcomingModalOpen(false)}
        >
          <div
            className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden p-6 space-y-5 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Atur Tugas Mendatang (Upcoming) - {currentSubject.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Tugas ini akan muncul di card Upcoming Guru dan disiarkan ke dashboard seluruh siswa
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUpcomingModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const title = (form.elements.namedItem("taskTitle") as HTMLInputElement).value;
                const babIndex = Number((form.elements.namedItem("taskBab") as HTMLSelectElement).value);
                const dueDate = (form.elements.namedItem("taskDueDate") as HTMLInputElement).value;
                const dueTime = (form.elements.namedItem("taskDueTime") as HTMLInputElement).value;
                const alsoSchedule = (form.elements.namedItem("alsoScheduleCalendar") as HTMLInputElement)?.checked;
                const calendarDate = (form.elements.namedItem("calendarDate") as HTMLInputElement)?.value;
                const selectedBab = currentSubject.babs[babIndex] || currentSubject.babs[0];

                handleSaveUpcomingTask({
                  title,
                  babNomor: selectedBab ? selectedBab.nomor : 1,
                  babJudul: selectedBab ? selectedBab.judul : "Materi Pembelajaran",
                  dueDate: dueDate || "Besok",
                  dueTime: dueTime || "23:59",
                  alsoScheduleCalendar: alsoSchedule,
                  calendarDate,
                });
              }}
              className="space-y-4"
            >
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  Judul Tugas / Instruksi Singkat
                </label>
                <input
                  type="text"
                  name="taskTitle"
                  required
                  defaultValue={upcomingTask?.title || "Latihan Mandiri Bab 1 & 2"}
                  placeholder="Contoh: Latihan Mandiri Bab 1: Bilangan Berpangkat"
                  className="w-full text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#1967D2]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  Pilih Bab Pembelajaran Matematika
                </label>
                <select
                  name="taskBab"
                  className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#1967D2] bg-white cursor-pointer"
                >
                  {currentSubject.babs.map((b, idx) => (
                    <option key={b.id || idx} value={idx}>
                      Bab {b.nomor}: {b.judul}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    Batas Waktu (Tanggal / Hari)
                  </label>
                  <input
                    type="text"
                    name="taskDueDate"
                    defaultValue={upcomingTask?.dueDate || "Besok"}
                    placeholder="Contoh: Besok, 24 Okt, dst."
                    className="w-full text-xs font-semibold px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#1967D2]"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    Jam Batas Pengumpulan
                  </label>
                  <input
                    type="text"
                    name="taskDueTime"
                    defaultValue={upcomingTask?.dueTime || "23:59"}
                    placeholder="Contoh: 23:59"
                    className="w-full text-xs font-semibold px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#1967D2]"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="alsoScheduleCalendar"
                    defaultChecked
                    className="rounded border-slate-300 text-[#0B57D0]"
                  />
                  <span>Agendakan juga ke Kalender Akademik kelas ini</span>
                </label>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 mb-1 block">
                    Tanggal Kalender
                  </label>
                  <input
                    type="date"
                    name="calendarDate"
                    defaultValue={new Date().toISOString().split("T")[0]}
                    className="w-full text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                {upcomingTask ? (
                  <button
                    type="button"
                    onClick={handleDeleteUpcomingTask}
                    className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Hapus Tugas Ini
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsUpcomingModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#1967D2] hover:bg-blue-600 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Simpan Tugas
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}



// Authentic Google Classroom empty state graphics matching Screenshots 2, 3, 4
function ClassworkEmptyGraphic({ onAddBab }: { onAddBab?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center select-none animate-in fade-in duration-150">
      <svg width="220" height="150" viewBox="0 0 220 150" fill="none" xmlns="http://www.w3.org/2000/svg" className="max-w-full">
        {/* Books stack */}
        <rect x="50" y="115" width="100" height="14" rx="2" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2" />
        <rect x="42" y="129" width="120" height="15" rx="2" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="2" />
        {/* Laptop */}
        <rect x="52" y="65" width="85" height="52" rx="4" fill="#FFFFFF" stroke="#64748B" strokeWidth="2.5" />
        <line x1="50" y1="117" x2="139" y2="117" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
        {/* Cute dog/animal character looking at screen */}
        <path d="M142 80 C140 68 152 58 162 64 C167 56 179 60 178 70 C186 72 189 82 184 89 C190 95 186 108 175 110 C165 112 142 110 142 98 Z" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2.5" />
        {/* Ears */}
        <polygon points="144,65 150,50 156,62" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="2" />
        <polygon points="168,62 176,52 179,66" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="2" />
        {/* Eyes & nose */}
        <circle cx="156" cy="74" r="2" fill="#475569" />
        <circle cx="168" cy="74" r="2" fill="#475569" />
        <ellipse cx="162" cy="80" rx="3" ry="2" fill="#475569" />
        {/* Coffee mug */}
        <rect x="130" y="96" width="12" height="16" rx="2" fill="#93C5FD" stroke="#3B82F6" strokeWidth="1.5" />
        {/* Tail */}
        <path d="M182 98 Q196 95 198 106 Q194 112 184 108" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="2" />
      </svg>
      <h3 className="mt-4 text-base font-bold text-slate-800">Kelas Ini Belum Memiliki Bab</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-sm">
        Belum ada materi atau bab yang ditambahkan ke kelas ini. Mulai dengan membuat bab pertama untuk menyusun alur belajar siswa.
      </p>
      {onAddBab && (
        <button
          type="button"
          onClick={onAddBab}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition cursor-pointer"
        >
          <Plus className="w-4 h-4 text-white" />
          <span>+ Buat Bab Pertama</span>
        </button>
      )}
    </div>
  );
}

function PeopleEmptyGraphic({ onInvite }: { onInvite?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center select-none animate-in fade-in duration-150">
      <svg width="220" height="150" viewBox="0 0 220 150" fill="none" xmlns="http://www.w3.org/2000/svg" className="max-w-full">
        {/* Notebook pages */}
        <path d="M50 110 L140 85 L160 115 L70 140 Z" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2" />
        <path d="M52 118 L142 93 L162 123 L72 148 Z" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="2" />
        {/* Sleeping Cat / mouse */}
        <path d="M78 95 C68 85 75 68 90 68 C100 68 105 74 110 74 C116 74 122 68 132 72 C140 76 142 88 138 98 C132 108 100 110 88 106 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2.5" />
        {/* Ears */}
        <polygon points="80,72 85,60 92,70" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2" />
        <polygon points="122,70 128,58 134,70" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2" />
        {/* Closed Eyes */}
        <path d="M88 80 Q92 84 96 80" stroke="#64748B" strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M118 80 Q122 84 126 80" stroke="#64748B" strokeWidth="2" strokeLinecap="round" fill="none" />
        {/* Whiskers */}
        <line x1="80" y1="83" x2="72" y2="82" stroke="#94A3B8" strokeWidth="1.5" />
        <line x1="80" y1="86" x2="73" y2="88" stroke="#94A3B8" strokeWidth="1.5" />
        {/* Tail */}
        <path d="M136 94 Q152 92 150 104 Q142 108 134 102" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
        {/* Pencil in front */}
        <rect x="75" y="125" width="55" height="7" rx="2" transform="rotate(-15 75 125)" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
        <polygon points="68,131 75,127 75,133" fill="#64748B" />
        {/* Leaf sprig */}
        <path d="M45 110 Q40 85 45 70" stroke="#CBD5E1" strokeWidth="2" fill="none" />
        <ellipse cx="40" cy="78" rx="6" ry="3" transform="rotate(-30 40 78)" fill="#E2E8F0" stroke="#CBD5E1" />
        <ellipse cx="46" cy="90" rx="6" ry="3" transform="rotate(30 46 90)" fill="#E2E8F0" stroke="#CBD5E1" />
      </svg>
      <h3 className="mt-4 text-base font-bold text-slate-800">Add students to this class</h3>
      <button
        type="button"
        onClick={onInvite}
        className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold text-[#1967D2] hover:bg-blue-50 transition border border-transparent hover:border-blue-200 cursor-pointer"
      >
        <UserPlus className="w-4 h-4" />
        <span>Invite students</span>
      </button>
    </div>
  );
}

function GradesEmptyGraphic({ onInvite }: { onInvite?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center select-none animate-in fade-in duration-150">
      <svg width="220" height="170" viewBox="0 0 220 170" fill="none" xmlns="http://www.w3.org/2000/svg" className="max-w-full">
        {/* Fishbowl Glass */}
        <path d="M70 45 C50 70 50 115 80 135 C95 145 125 145 140 135 C170 115 170 70 150 45 Z" fill="#F8FAFC" stroke="#64748B" strokeWidth="2.5" />
        <ellipse cx="110" cy="45" rx="40" ry="10" fill="#FFFFFF" stroke="#64748B" strokeWidth="2.5" />
        {/* Water Level */}
        <path d="M60 90 Q85 85 110 90 Q135 95 160 90 C165 105 160 125 140 135 C125 145 95 145 80 135 C65 125 58 105 60 90 Z" fill="#E2E8F0" opacity="0.6" />
        {/* Calculator inside bowl */}
        <rect x="78" y="70" width="34" height="48" rx="4" fill="#FFFFFF" stroke="#475569" strokeWidth="2" />
        <rect x="83" y="75" width="24" height="10" rx="1.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        {/* Calculator keypad dots */}
        <circle cx="87" cy="92" r="2" fill="#64748B" />
        <circle cx="95" cy="92" r="2" fill="#64748B" />
        <circle cx="103" cy="92" r="2" fill="#64748B" />
        <circle cx="87" cy="100" r="2" fill="#64748B" />
        <circle cx="95" cy="100" r="2" fill="#64748B" />
        <circle cx="103" cy="100" r="2" fill="#64748B" />
        <circle cx="87" cy="108" r="2" fill="#64748B" />
        <circle cx="95" cy="108" r="2" fill="#64748B" />
        <circle cx="103" cy="108" r="2" fill="#64748B" />
        {/* Cute Fish */}
        <path d="M125 96 C135 92 142 96 145 99 L152 94 L150 102 L152 110 L145 105 C142 108 135 112 125 108 C120 104 120 100 125 96 Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
        <circle cx="130" cy="100" r="1" fill="#1E293B" />
        {/* Seaweed / Plant */}
        <path d="M148 135 Q145 115 150 100 Q155 85 152 75" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M150 100 Q158 95 162 98" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <path d="M148 115 Q140 110 138 114" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        {/* Bubbles */}
        <circle cx="118" cy="80" r="2.5" fill="none" stroke="#94A3B8" strokeWidth="1.2" />
        <circle cx="123" cy="70" r="3.5" fill="none" stroke="#94A3B8" strokeWidth="1.2" />
        <circle cx="120" cy="60" r="2" fill="none" stroke="#94A3B8" strokeWidth="1.2" />
      </svg>
      <h3 className="mt-4 text-base font-bold text-slate-800">This is where you&apos;ll view and manage grades</h3>
      <button
        type="button"
        onClick={onInvite}
        className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold text-[#1967D2] hover:bg-blue-50 transition border border-transparent hover:border-blue-200 cursor-pointer"
      >
        <UserPlus className="w-4 h-4" />
        <span>Invite students</span>
      </button>
    </div>
  );
}
