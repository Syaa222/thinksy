"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  Plus,
  CheckCircle2,
  Bell,
  X,
  BookOpen,
  Layers,
  Trash2,
  RefreshCw,
  Lock,
  MapPin,
  UserCheck,
} from "lucide-react";
import { FormattedNotesView } from "@/components/ui/FormattedNotesView";
import {
  KbmScheduleRecord,
  ProjectedKbmCalendarEvent,
  projectKbmSchedulesToDates,
} from "@/lib/jadwal-projection";
import {
  AcademicAgendaItem,
  ScheduleAgendaDefaults,
  ScheduleAgendaFormModal,
  TargetClassOption,
  TargetKelasOption,
  TargetStudentOption,
} from "./ScheduleToCalendarModal";

export type { AcademicAgendaItem };

interface GuruClassroomCalendarViewProps {
  classes?: any[];
  onBackToClass?: () => void;
}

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

const DAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const formatCleanMapelName = (rawName?: string, rawMapel?: string) => {
  const base = (rawMapel || rawName || "").trim();
  const stripped = base.replace(/\s*\([^)]*\)/g, "").trim();
  return stripped || base;
};

export default function GuruClassroomCalendarView({
  classes = [],
}: GuruClassroomCalendarViewProps) {
  const nowDate = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => {
    const y = nowDate.getFullYear();
    const m = String(nowDate.getMonth() + 1).padStart(2, "0");
    const d = String(nowDate.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [nowDate]);

  const [currentYear, setCurrentYear] = useState<number>(() => nowDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(() => nowDate.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => todayStr);

  // Daftar agenda murni dari server + jadwal KBM resmi dari Admin Sekolah (Read-only)
  const [agendas, setAgendas] = useState<AcademicAgendaItem[]>([]);
  const [kbmSchedules, setKbmSchedules] = useState<KbmScheduleRecord[]>([]);
  const [selectedReadOnlyKbm, setSelectedReadOnlyKbm] =
    useState<ProjectedKbmCalendarEvent | null>(null);
  const [isLoadingAgendas, setIsLoadingAgendas] = useState<boolean>(true);

  const [availableClasses, setAvailableClasses] = useState<TargetClassOption[]>(() =>
    (classes || []).map((c: any) => {
      const cleanName = formatCleanMapelName(
        c.name || c.nama_kelas || c.id,
        c.mapel || c.mata_pelajaran
      );
      return {
        id: c.id,
        name: cleanName,
        mapel: cleanName,
        code: c.subjectCode || c.kode_kelas,
      };
    })
  );
  const [availableKelas, setAvailableKelas] = useState<TargetKelasOption[]>([]);
  const [availableStudents, setAvailableStudents] = useState<TargetStudentOption[]>([]);

  // Modal Create / Edit State (memakai ScheduleAgendaFormModal sederhana)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAgenda, setEditingAgenda] = useState<AcademicAgendaItem | null>(null);
  const [modalDefaults, setModalDefaults] = useState<ScheduleAgendaDefaults>({
    tanggal: todayStr,
  });

  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: "success" | "info";
  } | null>(null);

  const showToast = (text: string, type: "success" | "info" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    let active = true;
    async function loadServerAgendas() {
      setIsLoadingAgendas(true);
      try {
        const res = await fetch("/api/guru/agenda?includeTargets=1", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (Array.isArray(data.agendas)) {
          const mappedServer: AcademicAgendaItem[] = data.agendas.map((a: any) => ({
            id: a.id,
            judul: a.judul,
            deskripsi: a.deskripsi || "",
            kategori: a.kategori || "agenda",
            tanggal: a.tanggal,
            jam: a.jam || a.jam_mulai || "08:00 - 09:30 WIB",
            lokasi: a.lokasi || "Ruang Kelas",
            target_type: a.target_type || "all",
            target_class_ids: Array.isArray(a.target_class_ids) ? a.target_class_ids : [],
            target_class_names: Array.isArray(a.target_class_names) ? a.target_class_names : [],
            target_kelas_ids: Array.isArray(a.target_kelas_ids) ? a.target_kelas_ids : [],
            target_kelas_names: Array.isArray(a.target_kelas_names) ? a.target_kelas_names : [],
            target_student_ids: Array.isArray(a.target_student_ids) ? a.target_student_ids : [],
            target_student_names: Array.isArray(a.target_student_names)
              ? a.target_student_names
              : [],
          }));
          setAgendas(mappedServer);
        }

        if (Array.isArray(data.kbmSchedules)) {
          setKbmSchedules(data.kbmSchedules);
        }

        if (Array.isArray(data.availableClasses)) {
          setAvailableClasses(
            data.availableClasses.map((c: TargetClassOption) => {
              const cleanName = formatCleanMapelName(c.name, c.mapel);
              return { ...c, name: cleanName, mapel: cleanName };
            })
          );
        }

        if (Array.isArray(data.availableKelas)) {
          setAvailableKelas(data.availableKelas);
        }

        if (Array.isArray(data.availableStudents)) {
          setAvailableStudents(data.availableStudents);
        }
      } catch (err) {
        console.warn("[GURU AGENDA LOAD ERROR]", err);
      } finally {
        if (active) setIsLoadingAgendas(false);
      }
    }
    loadServerAgendas();

    const handleClassesChanged = () => {
      loadServerAgendas();
    };
    window.addEventListener("thinksy_class_created", handleClassesChanged);
    window.addEventListener("thinksy_class_deleted", handleClassesChanged);
    window.addEventListener("thinksy_classes_updated", handleClassesChanged);
    window.addEventListener("thinksy_class_updated", handleClassesChanged);
    return () => {
      active = false;
      window.removeEventListener("thinksy_class_created", handleClassesChanged);
      window.removeEventListener("thinksy_class_deleted", handleClassesChanged);
      window.removeEventListener("thinksy_classes_updated", handleClassesChanged);
      window.removeEventListener("thinksy_class_updated", handleClassesChanged);
    };
  }, [classes]);

  const formatIndonesianDate = (dateStr: string) => {
    if (!dateStr) return "";
    try {
      const [y, m, d] = dateStr.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      if (currentYear > 2024) {
        setCurrentYear(currentYear - 1);
        setCurrentMonth(11);
      }
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      if (currentYear < 2030) {
        setCurrentYear(currentYear + 1);
        setCurrentMonth(0);
      }
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const handleJumpToToday = () => {
    setCurrentYear(nowDate.getFullYear());
    setCurrentMonth(nowDate.getMonth());
    setSelectedDateStr(todayStr);
  };

  // CREATE: Buka modal kosong sederhana pada tanggal terpilih
  const handleOpenCreateModal = (isoDate: string) => {
    setSelectedDateStr(isoDate);
    setEditingAgenda(null);
    setModalDefaults({
      tanggal: isoDate,
      jam: "08:00 - 09:30 WIB",
      kategori: "tugas",
      lokasi: "Ruang Kelas",
      target_type: "all",
    });
    setIsModalOpen(true);
  };

  // UPDATE: Buka modal edit pada agenda terpilih
  const handleOpenEditModal = (agenda: AcademicAgendaItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedDateStr(agenda.tanggal);
    setEditingAgenda(agenda);
    setIsModalOpen(true);
  };

  // DELETE: Hapus agenda dari server dan state
  const handleDeleteAgenda = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAgendas((prev) => prev.filter((a) => a.id !== id));
    showToast("Jadwal berhasil dihapus.", "info");

    try {
      await fetch(`/api/guru/agenda?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      localStorage.setItem(
        "thinksy_realtime_calendar_event",
        JSON.stringify({ action: "delete", deletedId: id, timestamp: Date.now() })
      );
    } catch {}
  };

  // Build Month Days Matrix (Senin s/d Minggu) + Proyeksi Jadwal KBM Admin (Senin-Jumat Read-Only)
  const calendarGrid = useMemo(() => {
    const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
    const startOffset = firstDayIndex === 0 ? 6 : firstDayIndex - 1;
    const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();

    const monthIsoDates: string[] = [];
    for (let d = 1; d <= totalDays; d++) {
      const monthStr = String(currentMonth + 1).padStart(2, "0");
      const dayStr = String(d).padStart(2, "0");
      monthIsoDates.push(`${currentYear}-${monthStr}-${dayStr}`);
    }
    if (selectedDateStr && !monthIsoDates.includes(selectedDateStr)) {
      monthIsoDates.push(selectedDateStr);
    }

    const kbmByDate = projectKbmSchedulesToDates(kbmSchedules, monthIsoDates);

    const days = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      days.push({
        dayNum: prevMonthDays - i,
        isCurrentMonth: false,
        isoDate: "",
        agendas: [] as AcademicAgendaItem[],
        kbmEvents: [] as ProjectedKbmCalendarEvent[],
      });
    }

    for (let d = 1; d <= totalDays; d++) {
      const monthStr = String(currentMonth + 1).padStart(2, "0");
      const dayStr = String(d).padStart(2, "0");
      const isoDate = `${currentYear}-${monthStr}-${dayStr}`;

      days.push({
        dayNum: d,
        isCurrentMonth: true,
        isoDate,
        agendas: agendas.filter((a) => a.tanggal === isoDate),
        kbmEvents: kbmByDate.get(isoDate) || [],
        isToday: isoDate === todayStr,
      });
    }

    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      for (let i = 1; i <= remaining; i++) {
        days.push({
          dayNum: i,
          isCurrentMonth: false,
          isoDate: "",
          agendas: [] as AcademicAgendaItem[],
          kbmEvents: [] as ProjectedKbmCalendarEvent[],
        });
      }
    }

    return days;
  }, [currentYear, currentMonth, agendas, kbmSchedules, selectedDateStr, todayStr]);

  const selectedDateKbmEvents = useMemo(() => {
    if (!selectedDateStr) return [];
    return projectKbmSchedulesToDates(kbmSchedules, [selectedDateStr]).get(
      selectedDateStr
    ) || [];
  }, [kbmSchedules, selectedDateStr]);

  const selectedDateAgendas = useMemo(
    () => agendas.filter((a) => a.tanggal === selectedDateStr),
    [agendas, selectedDateStr]
  );

  const currentMonthAgendas = useMemo(() => {
    const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;
    return agendas.filter((a) => String(a.tanggal || "").startsWith(monthPrefix));
  }, [agendas, currentYear, currentMonth]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Toast Notification Alert */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl text-xs sm:text-sm font-semibold transition-all animate-in slide-in-from-bottom-5 duration-200 ${
            toastMessage.type === "success"
              ? "bg-[#0B57D0] text-white border border-blue-400"
              : "bg-slate-900 text-white border border-slate-700"
          }`}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
          ) : (
            <Bell className="w-5 h-5 text-amber-300 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
          <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-80 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#0B57D0] text-white flex items-center justify-center font-bold shadow-xs">
            <CalendarIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-sans">
              Kalender Akademik
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Jadwal mapel KBM (Senin–Jumat) dikelola oleh Admin Sekolah (hanya lihat detail). Anda tetap bebas menjadwalkan event, tugas, atau agenda khusus siswa di hari Senin–Minggu.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleJumpToToday}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            Hari Ini
          </button>

          <button
            type="button"
            onClick={() => handleOpenCreateModal(selectedDateStr || todayStr)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Jadwal</span>
          </button>
        </div>
      </div>

      {/* MONTH & YEAR NAVIGATOR */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={currentYear === 2024 && currentMonth === 0}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 hover:bg-white hover:text-slate-900 transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              title="Bulan sebelumnya"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleNextMonth}
              disabled={currentYear === 2030 && currentMonth === 11}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 hover:bg-white hover:text-slate-900 transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              title="Bulan berikutnya"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900 font-sans tracking-tight">
                {MONTH_NAMES[currentMonth]} {currentYear}
              </h2>
              {isLoadingAgendas && (
                <RefreshCw className="w-4 h-4 text-slate-400 animate-spin" />
              )}
            </div>
            <p className="text-[11px] text-slate-400 font-medium">
              Tahun Ajaran 2026 / 2027 • {currentMonthAgendas.length} Agenda Bulan Ini
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              value={currentMonth}
              onChange={(e) => setCurrentMonth(Number(e.target.value))}
              aria-label="Pilih Bulan"
              className="text-xs bg-white hover:bg-slate-50 border border-slate-300 rounded-2xl pl-3.5 pr-8 py-2 font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer transition shadow-2xs appearance-none"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={currentYear}
              onChange={(e) => setCurrentYear(Number(e.target.value))}
              aria-label="Pilih Tahun"
              className="text-xs bg-white hover:bg-slate-50 border border-slate-300 rounded-2xl pl-3.5 pr-8 py-2 font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer transition shadow-2xs appearance-none"
            >
              {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* MONTHLY CALENDAR GRID */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/80 text-center py-2.5">
          {DAY_LABELS.map((label, idx) => (
            <div
              key={label}
              className={`text-xs font-bold uppercase tracking-wider ${
                idx >= 5 ? "text-rose-500" : "text-slate-500"
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {calendarGrid.map((cell, idx) => {
            if (!cell.isCurrentMonth) {
              return (
                <div
                  key={`pad-${idx}`}
                  className="min-h-[75px] sm:min-h-[90px] p-2 bg-slate-50/40 text-slate-300 font-bold text-xs select-none pointer-events-none"
                >
                  {cell.dayNum}
                </div>
              );
            }

            const isSelected = selectedDateStr === cell.isoDate;
            const totalCellItems = cell.kbmEvents.length + cell.agendas.length;

            return (
              <div
                key={cell.isoDate}
                onClick={() => setSelectedDateStr(cell.isoDate)}
                className={`min-h-[75px] sm:min-h-[95px] p-2 sm:p-2.5 transition-all cursor-pointer relative flex flex-col justify-between group ${
                  isSelected
                    ? "bg-blue-50/70 ring-2 ring-inset ring-[#0B57D0]"
                    : "hover:bg-slate-50 hover:shadow-2xs"
                }`}
                title={`Klik tanggal ${cell.dayNum} untuk melihat rincian atau menambah event`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black transition ${
                      cell.isToday
                        ? "bg-[#0B57D0] text-white shadow-xs"
                        : isSelected
                        ? "text-[#0B57D0] font-black"
                        : "text-slate-700 group-hover:text-[#0B57D0]"
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenCreateModal(cell.isoDate);
                    }}
                    className="opacity-0 group-hover:opacity-100 transition text-[10px] text-slate-700 hover:bg-blue-600 hover:text-white font-semibold bg-slate-100 px-1.5 py-0.5 rounded-md cursor-pointer"
                  >
                    + Event
                  </button>
                </div>

                <div className="space-y-1 mt-1 overflow-hidden">
                  {cell.kbmEvents.slice(0, 2).map((kbm) => (
                    <div
                      key={kbm.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDateStr(cell.isoDate);
                        setSelectedReadOnlyKbm(kbm);
                      }}
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-md truncate cursor-pointer transition bg-sky-100 text-sky-900 border border-sky-200 hover:bg-sky-200/80 flex items-center gap-1"
                      title={`[KBM Resmi] ${kbm.mata_pelajaran} • Kelas ${kbm.nama_kelas} (${kbm.jam})`}
                    >
                      <Lock className="w-2.5 h-2.5 shrink-0 text-sky-700" />
                      <span className="truncate">
                        {kbm.jam_mulai} {kbm.mata_pelajaran} ({kbm.nama_kelas})
                      </span>
                    </div>
                  ))}

                  {cell.agendas
                    .slice(0, Math.max(0, 2 - cell.kbmEvents.length))
                    .map((a) => (
                      <div
                        key={a.id}
                        onClick={(e) => handleOpenEditModal(a, e)}
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md truncate cursor-pointer transition shadow-3xs ${
                          a.kategori === "kbm"
                            ? "bg-blue-100 text-blue-900 hover:bg-blue-200"
                            : a.kategori === "tugas"
                            ? "bg-amber-100 text-amber-900 hover:bg-amber-200"
                            : "bg-indigo-100 text-indigo-900 hover:bg-indigo-200"
                        }`}
                        title={`${a.judul} (${a.jam})`}
                      >
                        {a.judul}
                      </div>
                    ))}

                  {totalCellItems > 2 && (
                    <div className="text-[9px] font-bold text-slate-400 pl-1">
                      +{totalCellItems - 2} jadwal lainnya
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* AGENDA SUMMARY SECTION */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Agenda {formatIndonesianDate(selectedDateStr)}
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              {selectedDateKbmEvents.length + selectedDateAgendas.length > 0
                ? `${selectedDateKbmEvents.length} jadwal mapel KBM & ${selectedDateAgendas.length} event kegiatan pada tanggal ini`
                : "Belum ada agenda pada tanggal ini. Klik tombol di samping untuk menambahkan event baru."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleOpenCreateModal(selectedDateStr)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 text-xs font-bold transition cursor-pointer self-start sm:self-center"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Event di Tanggal Ini</span>
          </button>
        </div>

        {/* READ-ONLY KBM LIST FROM ADMIN SEKOLAH */}
        {selectedDateKbmEvents.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-sky-800 uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-sky-600" />
                <span>Jadwal Mapel Resmi Sekolah (Hanya Lihat Detail)</span>
              </span>
            </div>
            {selectedDateKbmEvents.map((kbm) => (
              <div
                key={kbm.id}
                onClick={() => setSelectedReadOnlyKbm(kbm)}
                className="p-4 rounded-2xl border border-sky-200 bg-sky-50/70 hover:bg-sky-50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">
                        {kbm.mata_pelajaran}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-600 text-white">
                        Kelas {kbm.nama_kelas}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-600 border border-slate-200 inline-flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        <span>Dikelola Admin Sekolah</span>
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 font-medium">
                      {kbm.jam} • {kbm.lokasi} • Pengajar: {kbm.nama_guru}
                    </div>
                  </div>
                </div>

                <span className="px-3 py-1.5 rounded-lg bg-white border border-sky-200 text-xs font-bold text-sky-800 self-end sm:self-center shrink-0">
                  Lihat Detail
                </span>
              </div>
            ))}
          </div>
        )}

        {selectedDateAgendas.length > 0 ? (
          <div className="space-y-2.5">
            {selectedDateAgendas.map((item) => (
              <div
                key={item.id}
                onClick={() => handleOpenEditModal(item)}
                className="p-4 rounded-2xl border border-slate-200/90 hover:border-slate-300 hover:shadow-xs transition bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      item.kategori === "kbm"
                        ? "bg-blue-600 text-white"
                        : item.kategori === "tugas"
                        ? "bg-amber-500 text-white"
                        : "bg-indigo-600 text-white"
                    }`}
                  >
                    {item.kategori === "kbm" ? (
                      <BookOpen className="w-4 h-4" />
                    ) : item.kategori === "tugas" ? (
                      <Clock className="w-4 h-4" />
                    ) : (
                      <Layers className="w-4 h-4" />
                    )}
                  </div>

                  <div className="space-y-1">
                    <span className="font-bold text-slate-900 text-sm group-hover:text-[#0B57D0] transition block">
                      {item.judul}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-medium">
                      <span>
                        {item.jam} • {item.lokasi}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-white text-slate-600 border-slate-200">
                        {item.target_type === "student"
                          ? `Khusus ${(item.target_student_ids || []).length} Siswa`
                          : item.target_type === "kelas"
                          ? `Kelas: ${(item.target_kelas_names?.length
                              ? item.target_kelas_names
                              : item.target_kelas_ids || []
                            ).join(", ")}`
                          : item.target_type === "class"
                          ? `Mapel: ${(item.target_class_names?.length
                              ? item.target_class_names
                              : item.target_class_ids || []
                            ).join(", ")}`
                          : "Semua Siswa"}
                      </span>
                    </div>
                    {item.deskripsi && (
                      <div className="mt-1.5 p-2.5 rounded-xl bg-white/90 border border-slate-200/80 text-xs">
                        <FormattedNotesView content={item.deskripsi} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={(e) => handleOpenEditModal(item, e)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
                  >
                    Ubah
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleDeleteAgenda(item.id, e)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Hapus jadwal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : currentMonthAgendas.length > 0 ? (
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              Agenda Lain di Bulan {MONTH_NAMES[currentMonth]} {currentYear}:
            </div>
            {currentMonthAgendas.slice(0, 5).map((item) => (
              <div
                key={item.id}
                onClick={() => handleOpenEditModal(item)}
                className="p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 transition flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <span className="font-bold text-slate-800 text-xs block truncate">
                    {item.judul}
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    {formatIndonesianDate(item.tanggal)} • {item.jam}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                    Ubah
                  </span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteAgenda(item.id, e)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Hapus jadwal"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-400">
            Belum ada agenda akademik tersimpan pada bulan {MONTH_NAMES[currentMonth]} {currentYear}.
          </div>
        )}
      </div>

      {/* MODAL DETAIL JADWAL KBM RESMI (READ-ONLY BAGI GURU) */}
      {selectedReadOnlyKbm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedReadOnlyKbm(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-600 text-white">
                    Tatap Muka / KBM
                  </span>
                  <h3 className="text-base font-black text-slate-900 mt-1">
                    {selectedReadOnlyKbm.mata_pelajaran}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReadOnlyKbm(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Kelas / Jurusan</span>
                <span className="font-extrabold text-slate-900">
                  Kelas {selectedReadOnlyKbm.nama_kelas}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Tanggal & Waktu</span>
                <span className="font-bold text-slate-800">
                  {formatIndonesianDate(selectedReadOnlyKbm.tanggal)} •{" "}
                  {selectedReadOnlyKbm.jam}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Guru Pengajar</span>
                <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{selectedReadOnlyKbm.nama_guru}</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Ruangan</span>
                <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-sky-600" />
                  <span>{selectedReadOnlyKbm.lokasi}</span>
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/80">
                <span className="text-slate-500 font-medium">Periode Aktif</span>
                <span className="font-semibold text-slate-700">
                  T.A. {selectedReadOnlyKbm.tahun_ajaran} (
                  {selectedReadOnlyKbm.periode_mulai} s/d{" "}
                  {selectedReadOnlyKbm.periode_selesai})
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Jadwal mapel Senin–Jumat dikelola terpusat oleh{" "}
                <strong>Admin Sekolah</strong>. Hubungi Admin Sekolah apabila
                terdapat perubahan jam atau pergantian jadwal mengajar.
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedReadOnlyKbm(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              Tutup Detail
            </button>
          </div>
        </div>
      )}

      {/* REUSABLE SIMPLE NEUTRAL MODAL FOR CREATE / UPDATE */}
      <ScheduleAgendaFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingAgenda={editingAgenda}
        defaults={modalDefaults}
        availableClassesProp={availableClasses}
        availableKelasProp={availableKelas}
        availableStudentsProp={availableStudents}
        onSaved={(savedItem, isNew) => {
          setAgendas((prev) =>
            isNew
              ? [savedItem, ...prev]
              : prev.map((a) => (a.id === savedItem.id ? savedItem : a))
          );
          setSelectedDateStr(savedItem.tanggal);
          showToast(
            isNew
              ? "Jadwal berhasil ditambahkan ke Kalender Akademik."
              : "Perubahan jadwal berhasil disimpan.",
            "success"
          );
        }}
      />
    </div>
  );
}
