"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  CalendarX2,
  Clock,
  MapPin,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Tag,
  Users,
  UserCheck,
  Layers,
  Lock,
} from "lucide-react";
import {
  CalendarWeekItem,
  AgendaAkademikItem,
  UjianItem,
  ChapterItem,
  ClassroomCardItem,
  ScheduleItem,
} from "../../types";
import { FormattedNotesView } from "@/components/ui/FormattedNotesView";
import {
  KbmScheduleRecord,
  projectKbmSchedulesToDates,
} from "@/lib/jadwal-projection";

interface ClassroomCalendarViewProps {
  calendarWeeks?: CalendarWeekItem[];
  agendasData?: AgendaAkademikItem[];
  schedulesData?: ScheduleItem[];
  examsData?: UjianItem[];
  chapters?: ChapterItem[];
  enrolledClasses?: ClassroomCardItem[];
  studentId?: string;
  studentName?: string;
  studentKelasId?: string | null;
  studentClassName?: string | null;
  onBackToHome: () => void;
}

const CATEGORY_CONFIG: Record<
  string,
  {
    label: string;
    pillClass: string;
    selectedPillClass: string;
    dotClass: string;
    cardClass: string;
    badgeClass: string;
  }
> = {
  ujian: {
    label: "Ujian / Ulangan",
    pillClass: "bg-indigo-100 text-indigo-900 border border-indigo-300",
    selectedPillClass: "bg-indigo-300 text-indigo-950 font-bold",
    dotClass: "bg-indigo-600",
    cardClass: "bg-indigo-50/70 border-indigo-200/90",
    badgeClass: "bg-indigo-600 text-white",
  },
  ulangan: {
    label: "Ujian / Ulangan",
    pillClass: "bg-indigo-100 text-indigo-900 border border-indigo-300",
    selectedPillClass: "bg-indigo-300 text-indigo-950 font-bold",
    dotClass: "bg-indigo-600",
    cardClass: "bg-indigo-50/70 border-indigo-200/90",
    badgeClass: "bg-indigo-600 text-white",
  },
  tugas: {
    label: "Tugas & Tenggat",
    pillClass: "bg-amber-100 text-amber-900 border border-amber-300",
    selectedPillClass: "bg-amber-300 text-amber-950 font-bold",
    dotClass: "bg-amber-500",
    cardClass: "bg-amber-50/70 border-amber-200/90",
    badgeClass: "bg-amber-500 text-white",
  },
  kbm: {
    label: "Tatap Muka / KBM",
    pillClass: "bg-sky-100 text-sky-900 border border-sky-300",
    selectedPillClass: "bg-sky-300 text-slate-950 font-bold",
    dotClass: "bg-sky-500",
    cardClass: "bg-sky-50/80 border-sky-200",
    badgeClass: "bg-sky-600 text-white",
  },
  agenda: {
    label: "Agenda Sekolah",
    pillClass: "bg-emerald-100 text-emerald-900 border border-emerald-300",
    selectedPillClass: "bg-emerald-300 text-emerald-950 font-bold",
    dotClass: "bg-emerald-500",
    cardClass: "bg-emerald-50/70 border-emerald-200",
    badgeClass: "bg-emerald-600 text-white",
  },
};

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DAY_NAMES = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

interface CombinedCalendarEvent {
  id: string;
  source: "teacher_agenda" | "exam_deadline" | "admin_kbm";
  judul: string;
  deskripsi?: string | null;
  kategori: string;
  tanggal: string;
  jam?: string | null;
  lokasi?: string | null;
  target_type?: "all" | "class" | "kelas" | "student";
  target_class_names?: string[];
  target_class_ids?: string[];
  target_kelas_names?: string[];
  target_kelas_ids?: string[];
  mapel?: string;
  guruNama?: string;
  tahunAjaran?: string;
  passingGrade?: number;
  durasiMenit?: number;
}

export default function ClassroomCalendarView({
  agendasData = [],
  schedulesData = [],
  examsData = [],
  enrolledClasses = [],
  studentId = "",
  studentKelasId = null,
  studentClassName = null,
  onBackToHome,
}: ClassroomCalendarViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  }, [today]);

  const [currentYear, setCurrentYear] = useState<number>(() => today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(() => today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(() => todayIso);
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | "kbm" | "ujian" | "tugas" | "agenda"
  >("all");

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleJumpToToday = () => {
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
    setSelectedDate(todayIso);
  };

  // Token kelas aktif milik siswa untuk memvalidasi target kelas pada client
  const studentClassTokens = useMemo(() => {
    const set = new Set<string>();
    (enrolledClasses || []).forEach((cls: any) => {
      [
        cls.id,
        cls.kode_kelas,
        cls.subjectCode,
        cls.mata_pelajaran,
        cls.mapel,
        cls.nama_kelas,
        cls.name,
      ]
        .filter(Boolean)
        .forEach((v: any) => set.add(String(v).toLowerCase().trim()));
    });
    return set;
  }, [enrolledClasses]);

  // Token jurusan milik siswa (TKR, TSM, DPIB, RPL, ANIMASI, PBS) untuk target_type === "kelas"
  const studentKelasTokens = useMemo(() => {
    const set = new Set<string>();
    if (studentKelasId) set.add(String(studentKelasId).toLowerCase().trim());
    if (studentClassName) {
      const clean = String(studentClassName).toLowerCase().trim();
      set.add(clean);
      const stripped = clean.replace(/^(kelas|jurusan)\s+/i, "").trim();
      if (stripped) {
        set.add(stripped);
        set.add(`kelas ${stripped}`);
      }
    }
    return set;
  }, [studentKelasId, studentClassName]);

  // Filter agenda guru sesuai target (double-check di client selain filtering dari server)
  const visibleTeacherAgendas = useMemo<CombinedCalendarEvent[]>(() => {
    const cleanStudentId = (studentId || "").toLowerCase().trim();

    return (agendasData || [])
      .filter((ag) => {
        const targetType = ag.target_type || "all";
        if (targetType === "all") return true;
        if (targetType === "student") {
          if (!cleanStudentId) return false;
          const ids = (ag.target_student_ids || []).map((s) =>
            String(s).toLowerCase().trim()
          );
          return ids.includes(cleanStudentId);
        }
        if (targetType === "kelas") {
          if (studentKelasTokens.size === 0) return false;
          const kelasTokens = [
            ...(ag.target_kelas_ids || []),
            ...(ag.target_kelas_names || []),
          ].map((k) => String(k).toLowerCase().trim());
          return kelasTokens.some((kt) => studentKelasTokens.has(kt));
        }
        if (targetType === "class") {
          if (studentClassTokens.size === 0) return false;
          const classIds = [
            ...(ag.target_class_ids || []),
            ...(ag.target_class_names || []),
          ].map((c) => String(c).toLowerCase().trim());
          return classIds.some((cid) => studentClassTokens.has(cid));
        }
        return true;
      })
      .map((ag) => ({
        id: ag.id,
        source: "teacher_agenda" as const,
        judul: ag.judul,
        deskripsi: ag.deskripsi,
        kategori: ag.kategori || "agenda",
        tanggal: ag.tanggal,
        jam:
          ag.jam ||
          (ag.jam_mulai
            ? `${ag.jam_mulai.substring(0, 5)}${ag.jam_selesai ? ` - ${ag.jam_selesai.substring(0, 5)}` : ""} WIB`
            : null),
        lokasi: ag.lokasi,
        target_type: ag.target_type || "all",
        target_class_names: ag.target_class_names || [],
        target_class_ids: ag.target_class_ids || [],
        target_kelas_names: ag.target_kelas_names || [],
        target_kelas_ids: ag.target_kelas_ids || [],
      }));
  }, [agendasData, studentId, studentClassTokens, studentKelasTokens]);

  // Tenggat ujian/ulangan aktif hanya dari kelas yang sudah diikuti siswa (tanpa dummy hardcoded)
  const enrolledExamDeadlines = useMemo<CombinedCalendarEvent[]>(() => {
    if (!enrolledClasses || enrolledClasses.length === 0) return [];

    const enrolledSubjectLabels = (enrolledClasses || [])
      .map((c: any) => (c.mata_pelajaran || c.nama_kelas || "").toLowerCase().trim())
      .filter(Boolean);

    const list: CombinedCalendarEvent[] = [];
    (examsData || []).forEach((ex) => {
      const datePart = (ex.waktu_berakhir || ex.waktu_mulai || "").split("T")[0];
      if (!datePart) return;

      const exMapel = (ex.mapel || "").toLowerCase().trim();
      const matchesClass =
        !exMapel ||
        enrolledSubjectLabels.some(
          (subj) => subj.includes(exMapel) || exMapel.includes(subj)
        );
      if (!matchesClass) return;

      list.push({
        id: `exam-dl-${ex.id}`,
        source: "exam_deadline",
        judul: ex.judul,
        deskripsi: ex.deskripsi || null,
        kategori: ex.tipe === "ujian" ? "ujian" : "ulangan",
        tanggal: datePart,
        jam: ex.waktu_berakhir ? `${ex.waktu_berakhir.substring(11, 16)} WIB` : null,
        lokasi: "Ruang Ujian Online",
        target_type: "class",
        target_class_names: [ex.mapel || "Kelas Terdaftar"],
        mapel: ex.mapel,
        passingGrade: ex.passing_grade || 75,
        durasiMenit: ex.durasi_menit || 30,
      });
    });

    return list;
  }, [examsData, enrolledClasses]);

  // Build calendar grid (Senin - Minggu) terlebih dahulu agar tanggal-tanggal bulan aktif dapat diproyeksikan jadwal KBM-nya
  const calendarDays = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const firstDayInstance = new Date(currentYear, currentMonth, 1);
    const firstDayIndex = (firstDayInstance.getDay() + 6) % 7;
    const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    const days = [];

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = currentMonth === 0 ? 12 : currentMonth;
      const prevY = currentMonth === 0 ? currentYear - 1 : currentYear;
      const iso = `${prevY}-${pad(prevM)}-${pad(d)}`;
      days.push({
        day: d,
        isoDate: iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
      });
    }

    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const iso = `${currentYear}-${pad(currentMonth + 1)}-${pad(d)}`;
      days.push({
        day: d,
        isoDate: iso,
        isCurrentMonth: true,
        isToday: iso === todayIso,
      });
    }

    const remainingCells = (7 - (days.length % 7)) % 7;
    const totalCells =
      days.length + remainingCells < 35 ? 35 : days.length + remainingCells;
    const nextDaysNeeded = totalCells - days.length;

    for (let d = 1; d <= nextDaysNeeded; d++) {
      const nextM = currentMonth === 11 ? 1 : currentMonth + 2;
      const nextY = currentMonth === 11 ? currentYear + 1 : currentYear;
      const iso = `${nextY}-${pad(nextM)}-${pad(d)}`;
      days.push({
        day: d,
        isoDate: iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
      });
    }

    return days;
  }, [currentYear, currentMonth, todayIso]);

  // Proyeksi jadwal KBM Senin-Jumat dari Admin Sekolah khusus kelas siswa ini sesuai Periode Tahun Ajaran
  const projectedKbmEvents = useMemo<CombinedCalendarEvent[]>(() => {
    if (!Array.isArray(schedulesData) || schedulesData.length === 0) return [];

    const kbmRecords: KbmScheduleRecord[] = schedulesData.map((s) => {
      const parts = (s.time || "").replace("WIB", "").trim().split("-");
      const jMulai = s.jam_mulai || (parts[0] ? parts[0].trim() : "07:30");
      const jSelesai = s.jam_selesai || (parts[1] ? parts[1].trim() : "09:00");
      return {
        id: s.id,
        kelas_id: s.kelas_id || studentKelasId || "kelas",
        nama_kelas: s.nama_kelas || studentClassName || "Kelas",
        mata_pelajaran: s.subject,
        nama_guru: s.teacher,
        hari: s.day,
        jam_mulai: jMulai,
        jam_selesai: jSelesai,
        ruangan: s.room || "Ruang Kelas",
        tahun_ajaran: s.tahun_ajaran || "2026/2027",
        periode_mulai: s.periode_mulai || "2026-07-01",
        periode_selesai: s.periode_selesai || "2027-06-30",
        is_active: s.is_active !== false,
      };
    });

    const visibleIsoDates = calendarDays.map((d) => d.isoDate);
    if (selectedDate && !visibleIsoDates.includes(selectedDate)) {
      visibleIsoDates.push(selectedDate);
    }

    const projectedMap = projectKbmSchedulesToDates(kbmRecords, visibleIsoDates);
    const flat: CombinedCalendarEvent[] = [];
    projectedMap.forEach((items) => {
      items.forEach((k) => {
        flat.push({
          id: k.id,
          source: "admin_kbm",
          judul: `${k.mata_pelajaran}`,
          deskripsi: `Pengajar: ${k.nama_guru} • Tahun Ajaran ${k.tahun_ajaran}`,
          kategori: "kbm",
          tanggal: k.tanggal,
          jam: k.jam,
          lokasi: k.lokasi,
          target_type: "kelas",
          target_kelas_names: [k.nama_kelas],
          mapel: k.mata_pelajaran,
          guruNama: k.nama_guru,
          tahunAjaran: k.tahun_ajaran,
        });
      });
    });

    return flat;
  }, [schedulesData, calendarDays, selectedDate, studentKelasId, studentClassName]);

  // Gabungkan semua event per tanggal (dan terapkan filter kategori jika dipilih)
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CombinedCalendarEvent[]>();
    const matchesCategory = (kat: string) => {
      if (categoryFilter === "all") return true;
      if (categoryFilter === "ujian") return kat === "ujian" || kat === "ulangan";
      return kat === categoryFilter;
    };

    const addEvent = (ev: CombinedCalendarEvent) => {
      if (!ev.tanggal || !matchesCategory(ev.kategori)) return;
      const current = map.get(ev.tanggal) || [];
      const dup = current.some(
        (c) =>
          c.id === ev.id ||
          (c.source === ev.source &&
            c.judul.toLowerCase().trim() === ev.judul.toLowerCase().trim() &&
            c.tanggal === ev.tanggal &&
            c.jam === ev.jam)
      );
      if (!dup) {
        current.push(ev);
        map.set(ev.tanggal, current);
      }
    };

    projectedKbmEvents.forEach(addEvent);
    visibleTeacherAgendas.forEach(addEvent);
    enrolledExamDeadlines.forEach(addEvent);

    return map;
  }, [
    projectedKbmEvents,
    visibleTeacherAgendas,
    enrolledExamDeadlines,
    categoryFilter,
  ]);

  const selectedDateEvents = useMemo(() => {
    return eventsByDate.get(selectedDate) || [];
  }, [eventsByDate, selectedDate]);

  const selectedDateFormatted = useMemo(() => {
    if (!selectedDate) return "";
    const [y, m, d] = selectedDate.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    const daysIndo = [
      "Minggu",
      "Senin",
      "Selasa",
      "Rabu",
      "Kamis",
      "Jumat",
      "Sabtu",
    ];
    return `${daysIndo[dateObj.getDay()]}, ${d} ${MONTH_NAMES[m - 1]} ${y}`;
  }, [selectedDate]);

  const getStyle = (kategori: string) => {
    const key = (kategori || "agenda").toLowerCase();
    if (CATEGORY_CONFIG[key]) return CATEGORY_CONFIG[key];
    return {
      ...CATEGORY_CONFIG.agenda,
      label: kategori || "Agenda Sekolah",
    };
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. TOP HEADER (Read-Only View untuk Siswa) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-bold mb-1.5 transition cursor-pointer"
          >
            <span>← Kembali ke Home</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-heading">
              Agenda Akademik
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
              <Lock className="w-3 h-3" />
              <span>Dikelola Sekolah & Guru</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Lihat jadwal mapel Tatap Muka / KBM (Senin–Jumat) kelas Anda serta agenda, tugas, dan ujian dari sekolah maupun guru. Klik tanggal untuk melihat rincian lengkap.
          </p>
        </div>
      </div>

      {/* 2. PANDUAN & FILTER KATEGORI PENANDA WARNA */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-slate-700">
          <Tag className="w-4 h-4 text-blue-600" />
          <span>Filter Kategori Acara:</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
              categoryFilter === "all"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Semua
          </button>
          <button
            type="button"
            onClick={() =>
              setCategoryFilter((cur) => (cur === "kbm" ? "all" : "kbm"))
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
              categoryFilter === "kbm"
                ? "bg-sky-600 text-white border-sky-600"
                : "bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                categoryFilter === "kbm" ? "bg-white" : "bg-sky-500"
              }`}
            />
            <span>Tatap Muka / KBM</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setCategoryFilter((cur) => (cur === "ujian" ? "all" : "ujian"))
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
              categoryFilter === "ujian"
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                categoryFilter === "ujian" ? "bg-white" : "bg-indigo-600"
              }`}
            />
            <span>Ujian / Ulangan</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setCategoryFilter((cur) => (cur === "tugas" ? "all" : "tugas"))
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
              categoryFilter === "tugas"
                ? "bg-amber-500 text-white border-amber-500"
                : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                categoryFilter === "tugas" ? "bg-white" : "bg-amber-500"
              }`}
            />
            <span>Tugas &amp; Tenggat</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setCategoryFilter((cur) => (cur === "agenda" ? "all" : "agenda"))
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
              categoryFilter === "agenda"
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                categoryFilter === "agenda" ? "bg-white" : "bg-emerald-500"
              }`}
            />
            <span>Agenda Sekolah</span>
          </button>
        </div>
      </div>

      {/* 3. MAIN WORKSPACE: CALENDAR GRID (LEFT 2/3) + DETAIL PANEL (RIGHT 1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT COLUMN: INTERACTIVE MONTH CALENDAR */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-4 sm:p-7 shadow-xs space-y-5">
          {/* Month Switcher Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-black text-slate-900 tracking-tight font-heading">
                {MONTH_NAMES[currentMonth]} {currentYear}
              </h2>
              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-md">
                Kalender Akademik
              </span>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={handleJumpToToday}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                Hari Ini
              </button>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  title="Bulan Sebelumnya"
                  className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  title="Bulan Berikutnya"
                  className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Days of Week Header */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-extrabold text-slate-400 uppercase tracking-wider">
            {DAY_NAMES.map((name, i) => (
              <div
                key={name}
                className={`py-1 ${
                  i === 5 ? "text-amber-500" : i === 6 ? "text-rose-500" : ""
                }`}
              >
                {name}
              </div>
            ))}
          </div>

          {/* Calendar Grid Cells (Read-Only Click to Inspect) */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {calendarDays.map((d, idx) => {
              const dayEvents = eventsByDate.get(d.isoDate) || [];
              const isSelected = d.isoDate === selectedDate;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedDate(d.isoDate)}
                  className={`group relative p-2 sm:p-2.5 rounded-2xl min-h-[82px] sm:min-h-[100px] flex flex-col justify-between text-left transition-all border cursor-pointer ${
                    isSelected
                      ? "bg-slate-900 text-white shadow-md border-slate-900 ring-2 ring-slate-900/30 scale-[1.02] z-10"
                      : d.isToday
                      ? "bg-blue-50/70 border-blue-400 text-slate-900 ring-1 ring-blue-400/40"
                      : d.isCurrentMonth
                      ? "bg-white hover:bg-slate-50 border-slate-200/80 text-slate-800 hover:border-slate-300"
                      : "bg-slate-50/30 border-transparent text-slate-300 hover:bg-slate-50/60"
                  }`}
                >
                  {/* Day Number */}
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-black ${
                        isSelected
                          ? "text-white"
                          : d.isToday
                          ? "text-blue-600 font-extrabold"
                          : d.isCurrentMonth
                          ? "text-slate-800"
                          : "text-slate-300"
                      }`}
                    >
                      {d.day}
                    </span>

                    {dayEvents.length > 0 && (
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  {/* Event Preview Badges in Cell */}
                  <div className="space-y-1 my-1 w-full overflow-hidden">
                    {dayEvents.slice(0, 2).map((ev) => {
                      const st = getStyle(ev.kategori);
                      return (
                        <div
                          key={ev.id}
                          className={`text-[9px] px-1.5 py-0.5 rounded-md truncate flex items-center gap-1 ${
                            isSelected ? st.selectedPillClass : st.pillClass
                          }`}
                          title={ev.judul}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dotClass}`}
                          />
                          <span className="truncate font-semibold">{ev.judul}</span>
                        </div>
                      );
                    })}

                    {dayEvents.length > 2 && (
                      <div
                        className={`text-[9px] font-bold pl-1 ${
                          isSelected ? "text-slate-300" : "text-slate-500"
                        }`}
                      >
                        +{dayEvents.length - 2} acara lainnya
                      </div>
                    )}
                  </div>

                  {/* Bottom Dots */}
                  <div className="flex items-center gap-1 pt-0.5">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        className={`w-1.5 h-1.5 rounded-full ${getStyle(ev.kategori).dotClass}`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: DETAIL ACARA TANGGAL TERPILIH (READ-ONLY) */}
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-blue-600 uppercase tracking-wider">
                Rincian Agenda
              </div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 font-heading truncate">
                {selectedDateFormatted}
              </h3>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                selectedDateEvents.length > 0
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "bg-slate-100 text-slate-500 border-slate-200"
              }`}
            >
              {selectedDateEvents.length > 0
                ? `${selectedDateEvents.length} Acara`
                : "Kosong"}
            </span>
          </div>

          {selectedDateEvents.length === 0 ? (
            /* Empty state informatif ketika tanggal yang dipilih tidak memiliki event */
            <div className="py-10 px-4 rounded-2xl bg-slate-50/80 border border-dashed border-slate-200 text-center flex flex-col items-center justify-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center text-slate-400">
                <CalendarX2 className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-xs">
                <h4 className="text-sm font-bold text-slate-800">
                  Tidak Ada Agenda di Tanggal Ini
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Belum ada kegiatan, tugas, atau jadwal akademik dari guru pada tanggal {selectedDateFormatted}. Pilih tanggal lain yang memiliki penanda acara.
                </p>
              </div>
            </div>
          ) : (
            /* List Rincian Lengkap Acara pada Tanggal Terpilih */
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-0.5">
              {selectedDateEvents.map((ev) => {
                const st = getStyle(ev.kategori);

                return (
                  <div
                    key={ev.id}
                    className={`p-4 rounded-2xl border shadow-2xs space-y-2.5 ${st.cardClass}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 leading-snug">
                        {ev.judul}
                      </h4>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md shrink-0 ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
                    </div>

                    {/* Audience / Target Badge */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ev.target_type === "student" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                          <UserCheck className="w-3 h-3" />
                          <span>Agenda Khusus Anda</span>
                        </span>
                      ) : ev.target_type === "kelas" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <Layers className="w-3 h-3" />
                          <span>
                            Kelas:{" "}
                            {ev.target_kelas_names && ev.target_kelas_names.length > 0
                              ? ev.target_kelas_names.join(", ")
                              : ev.target_kelas_ids?.join(", ") || "Rombel"}
                          </span>
                        </span>
                      ) : ev.target_type === "class" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                          <Layers className="w-3 h-3" />
                          <span>
                            Mapel:{" "}
                            {ev.target_class_names && ev.target_class_names.length > 0
                              ? ev.target_class_names.join(", ")
                              : ev.target_class_ids?.join(", ") || ev.mapel || "Terdaftar"}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/80 text-slate-600 border border-slate-200">
                          <Users className="w-3 h-3" />
                          <span>Umum / Semua Siswa</span>
                        </span>
                      )}
                    </div>

                    {/* Deskripsi / Catatan Materi */}
                    {ev.deskripsi && (
                      <div className="p-2.5 rounded-xl bg-white/90 border border-slate-200/80 shadow-2xs text-xs">
                        <FormattedNotesView content={ev.deskripsi} />
                      </div>
                    )}

                    {/* Waktu & Lokasi */}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-700 pt-0.5">
                      {ev.jam && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-500" />
                          <span>{ev.jam}</span>
                        </span>
                      )}
                      {ev.lokasi && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-500" />
                          <span>{ev.lokasi}</span>
                        </span>
                      )}
                      {ev.source === "exam_deadline" && ev.passingGrade !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                          <span>KKM: {ev.passingGrade}</span>
                        </span>
                      )}
                    </div>

                    {ev.source === "exam_deadline" && (
                      <Link
                        href="/ujian"
                        className="w-full py-2 rounded-xl bg-white hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CalendarIcon className="w-3.5 h-3.5" />
                        <span>Buka Halaman Ujian →</span>
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
