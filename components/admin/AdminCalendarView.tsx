"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  MapPin,
  BookOpen,
  Edit3,
  Trash2,
  X,
  Check,
  Loader2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Search,
  DoorOpen,
} from "lucide-react";
import {
  AcademicAgendaItem,
  ScheduleAgendaDefaults,
  ScheduleAgendaFormModal,
  TargetClassOption,
  TargetKelasOption,
  TargetStudentOption,
} from "@/components/guru/classroom/ScheduleToCalendarModal";
import {
  getDefaultAcademicPeriod,
  getIndoDayFromIsoDate,
  isIsoDateMondayToFriday,
  KBM_DAYS,
  KbmDayName,
  KbmScheduleRecord,
  projectKbmSchedulesToDates,
} from "@/lib/jadwal-projection";
import { FormattedNotesView } from "@/components/ui/FormattedNotesView";
import { parseTingkatFromNamaKelas, tingkatToRoman } from "@/lib/jurusan-kelas-utils";

interface AdminClassItem {
  id: string;
  nama_kelas: string;
  tingkat?: number;
  wali_kelas_id: string | null;
  wali_kelas_nama: string | null;
  total_siswa: number;
}

interface AdminTeacherItem {
  id: string;
  nama_lengkap: string;
  email: string;
}

interface AdminMapelItem {
  id: string;
  nama_mapel: string;
  guru_id: string | null;
}

interface AdminRoomItem {
  id: string;
  nama_ruangan: string;
  kode_ruangan: string;
  gedung: string;
  kapasitas: number;
  status: string;
}

interface PeriodOption {
  tahun_ajaran: string;
  periode_mulai: string;
  periode_selesai: string;
}

interface KbmDraftRow {
  rowKey: string;
  guruId: string;
  guruSearch: string;
  isGuruDropdownOpen: boolean;
  mapelId: string;
  mataPelajaran: string;
  jamMulai: string;
  jamSelesai: string;
  ruangan: string;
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

const DAY_HEADERS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return "";
  try {
    const [y, m, d] = isoDate.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return isoDate;
  }
}

export default function AdminCalendarView({
  initialKelasId = "all",
}: {
  initialKelasId?: string;
}) {
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [now]);

  const defaultPeriod = useMemo(() => getDefaultAcademicPeriod(now), [now]);

  // Academic Year Period State (tanpa prefix "T.A.")
  const [periods, setPeriods] = useState<PeriodOption[]>([
    {
      tahun_ajaran: defaultPeriod.tahunAjaran,
      periode_mulai: defaultPeriod.periodeMulai,
      periode_selesai: defaultPeriod.periodeSelesai,
    },
  ]);
  const [selectedTahunAjaran, setSelectedTahunAjaran] = useState<string>(
    defaultPeriod.tahunAjaran
  );
  const [periodeMulai, setPeriodeMulai] = useState<string>(
    defaultPeriod.periodeMulai
  );
  const [periodeSelesai, setPeriodeSelesai] = useState<string>(
    defaultPeriod.periodeSelesai
  );
  const [isCustomTahunAjaran, setIsCustomTahunAjaran] = useState(false);
  const [savingPeriodDates, setSavingPeriodDates] = useState(false);

  // Filters
  const [selectedTingkat, setSelectedTingkat] = useState<10 | 11 | 12>(10);
  const [selectedKelasId, setSelectedKelasId] =
    useState<string>(initialKelasId);
  const [selectedGuruId, setSelectedGuruId] = useState<string>("all");

  useEffect(() => {
    if (initialKelasId) {
      setSelectedKelasId(initialKelasId);
    }
  }, [initialKelasId]);

  // Month Navigation State
  const [currentYear, setCurrentYear] = useState<number>(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(now.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayIso);

  // Master Data & Schedules State from Database
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [mapels, setMapels] = useState<AdminMapelItem[]>([]);
  const [rooms, setRooms] = useState<AdminRoomItem[]>([]);
  const [kbmSchedules, setKbmSchedules] = useState<KbmScheduleRecord[]>([]);
  const [agendas, setAgendas] = useState<AcademicAgendaItem[]>([]);
  const [availableClassesTarget, setAvailableClassesTarget] = useState<
    TargetClassOption[]
  >([]);
  const [availableKelasTarget, setAvailableKelasTarget] = useState<
    TargetKelasOption[]
  >([]);
  const [availableStudentsTarget, setAvailableStudentsTarget] = useState<
    TargetStudentOption[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Feedback Toast
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const showToast = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 4200);
    },
    []
  );

  // KBM Schedule Modal State (Senin - Jumat)
  const [isKbmModalOpen, setIsKbmModalOpen] = useState(false);
  const [editingKbmSlot, setEditingKbmSlot] =
    useState<KbmScheduleRecord | null>(null);
  const [kbmModalKelasId, setKbmModalKelasId] = useState<string>("");
  const [kbmModalHari, setKbmModalHari] = useState<KbmDayName>("Senin");
  const [kbmRows, setKbmRows] = useState<KbmDraftRow[]>([]);
  const [kbmModalError, setKbmModalError] = useState<string | null>(null);
  const [savingKbm, setSavingKbm] = useState(false);

  // Non-Mapel Event Modal State (Senin - Minggu)
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingAgenda, setEditingAgenda] =
    useState<AcademicAgendaItem | null>(null);
  const [eventDefaults, setEventDefaults] = useState<ScheduleAgendaDefaults>({
    tanggal: todayIso,
  });

  const loadAllCalendarData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [jadwalRes, agendaRes] = await Promise.all([
        fetch("/api/admin/jadwal", { cache: "no-store" }),
        fetch("/api/guru/agenda?includeTargets=1", { cache: "no-store" }),
      ]);

      const jData = await jadwalRes.json().catch(() => ({}));
      if (!jadwalRes.ok) {
        setLoadError(jData?.error || "Gagal memuat data jadwal dari database.");
      } else {
        if (Array.isArray(jData.classes)) setClasses(jData.classes);
        if (Array.isArray(jData.teachers)) setTeachers(jData.teachers);
        if (Array.isArray(jData.mapels)) setMapels(jData.mapels);
        if (Array.isArray(jData.rooms)) setRooms(jData.rooms);
        if (Array.isArray(jData.schedules)) setKbmSchedules(jData.schedules);
        if (Array.isArray(jData.periods) && jData.periods.length > 0) {
          setPeriods(jData.periods);
        }
      }

      if (agendaRes.ok) {
        const aData = await agendaRes.json().catch(() => ({}));
        if (Array.isArray(aData.agendas)) {
          setAgendas(
            aData.agendas.map((a: any) => ({
              id: a.id,
              judul: a.judul,
              deskripsi: a.deskripsi || "",
              kategori: a.kategori || "agenda",
              tanggal: a.tanggal,
              jam: a.jam || a.jam_mulai || "08:00 - 09:30 WIB",
              lokasi: a.lokasi || "",
              target_type: a.target_type || "all",
              target_class_ids: a.target_class_ids || [],
              target_class_names: a.target_class_names || [],
              target_kelas_ids: a.target_kelas_ids || [],
              target_kelas_names: a.target_kelas_names || [],
              target_student_ids: a.target_student_ids || [],
              target_student_names: a.target_student_names || [],
            }))
          );
        }
        if (Array.isArray(aData.availableClasses)) {
          setAvailableClassesTarget(aData.availableClasses);
        }
        if (Array.isArray(aData.availableKelas)) {
          setAvailableKelasTarget(aData.availableKelas);
        }
        if (Array.isArray(aData.availableStudents)) {
          setAvailableStudentsTarget(aData.availableStudents);
        }
      }
    } catch (err: any) {
      setLoadError(err?.message || "Gagal memuat data kalender.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllCalendarData();
  }, [loadAllCalendarData]);

  // Sinkronkan tanggal periode ketika tahun ajaran atau daftar periods berubah (tanpa re-fetch API)
  useEffect(() => {
    const matching = periods.find((p) => p.tahun_ajaran === selectedTahunAjaran);
    if (matching) {
      setPeriodeMulai(matching.periode_mulai);
      setPeriodeSelesai(matching.periode_selesai);
    }
  }, [periods, selectedTahunAjaran]);

  // Sinkronkan tingkat kelas (X / XI / XII) otomatis saat masuk via shortcut Management Class
  useEffect(() => {
    if (!initialKelasId || initialKelasId === "all" || classes.length === 0) return;
    const matched = classes.find((c) => c.id === initialKelasId);
    if (matched) {
      const t = Number(matched.tingkat || parseTingkatFromNamaKelas(matched.nama_kelas));
      if (t === 10 || t === 11 || t === 12) {
        setSelectedTingkat(t);
      }
      setSelectedKelasId(matched.id);
    }
  }, [initialKelasId, classes]);

  const handleSelectTahunAjaran = (ta: string) => {
    if (ta === "__custom__") {
      setIsCustomTahunAjaran(true);
      return;
    }
    setIsCustomTahunAjaran(false);
    setSelectedTahunAjaran(ta);
    const found = periods.find((p) => p.tahun_ajaran === ta);
    if (found) {
      setPeriodeMulai(found.periode_mulai);
      setPeriodeSelesai(found.periode_selesai);
    }
  };

  const handleSavePeriodRange = async () => {
    if (!selectedTahunAjaran.trim() || !periodeMulai || !periodeSelesai) return;
    if (periodeMulai > periodeSelesai) {
      showToast(
        "Tanggal mulai periode tidak boleh melebihi tanggal selesai.",
        "error"
      );
      return;
    }
    setSavingPeriodDates(true);
    try {
      const res = await fetch("/api/admin/jadwal", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_period_dates",
          tahunAjaran: selectedTahunAjaran.trim(),
          periodeMulai,
          periodeSelesai,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan periode.");

      setKbmSchedules((prev) =>
        prev.map((s) =>
          s.tahun_ajaran === selectedTahunAjaran.trim()
            ? {
                ...s,
                periode_mulai: periodeMulai,
                periode_selesai: periodeSelesai,
              }
            : s
        )
      );
      setPeriods((prev) => {
        const exists = prev.some(
          (p) => p.tahun_ajaran === selectedTahunAjaran.trim()
        );
        if (exists) {
          return prev.map((p) =>
            p.tahun_ajaran === selectedTahunAjaran.trim()
              ? {
                  ...p,
                  periode_mulai: periodeMulai,
                  periode_selesai: periodeSelesai,
                }
              : p
          );
        }
        return [
          {
            tahun_ajaran: selectedTahunAjaran.trim(),
            periode_mulai: periodeMulai,
            periode_selesai: periodeSelesai,
          },
          ...prev,
        ];
      });
      showToast(
        data.message ||
          `Rentang periode ${selectedTahunAjaran} berhasil diperbarui.`
      );
    } catch (err: any) {
      showToast(err?.message || "Gagal memperbarui periode.", "error");
    } finally {
      setSavingPeriodDates(false);
    }
  };

  // Hitung jumlah jadwal per kelas & per guru pada tahun ajaran aktif untuk ditampilkan di dropdown filter
  const schedulesInSelectedYear = useMemo(() => {
    return kbmSchedules.filter(
      (s) =>
        !selectedTahunAjaran ||
        (s.tahun_ajaran || "").trim() === selectedTahunAjaran.trim()
    );
  }, [kbmSchedules, selectedTahunAjaran]);

  const scheduleCountByKelas = useMemo(() => {
    const map = new Map<string, number>();
    schedulesInSelectedYear.forEach((s) => {
      map.set(s.kelas_id, (map.get(s.kelas_id) || 0) + 1);
    });
    return map;
  }, [schedulesInSelectedYear]);

  const scheduleCountByGuru = useMemo(() => {
    const map = new Map<string, number>();
    schedulesInSelectedYear.forEach((s) => {
      if (s.guru_id) {
        map.set(s.guru_id, (map.get(s.guru_id) || 0) + 1);
      }
    });
    return map;
  }, [schedulesInSelectedYear]);

  const classesInTingkat = useMemo(() => {
    return classes.filter(
      (c) =>
        Number(c.tingkat || parseTingkatFromNamaKelas(c.nama_kelas)) ===
        selectedTingkat
    );
  }, [classes, selectedTingkat]);

  // Filtered KBM Schedules according to Tahun Ajaran, Tingkat, Kelas, and Guru
  const filteredKbmSchedules = useMemo(() => {
    const allowedIds = new Set(classesInTingkat.map((c) => c.id));
    return schedulesInSelectedYear.filter((s) => {
      if (selectedKelasId === "all") {
        if (allowedIds.size > 0 && !allowedIds.has(s.kelas_id)) return false;
      } else if (s.kelas_id !== selectedKelasId) {
        return false;
      }
      if (selectedGuruId !== "all" && s.guru_id !== selectedGuruId) {
        return false;
      }
      return true;
    });
  }, [schedulesInSelectedYear, classesInTingkat, selectedKelasId, selectedGuruId]);

  // Filtered Non-Mapel Events (Senin - Minggu)
  const filteredAgendas = useMemo(() => {
    if (selectedKelasId === "all") return agendas;
    const selectedKelasObj = classes.find((c) => c.id === selectedKelasId);
    const kNameLower = (selectedKelasObj?.nama_kelas || "")
      .toLowerCase()
      .trim();
    return agendas.filter((ag) => {
      const tt = ag.target_type || "all";
      if (tt === "all") return true;
      if (tt === "kelas") {
        const ids = (ag.target_kelas_ids || []).map((v) =>
          v.toLowerCase().trim()
        );
        const names = (ag.target_kelas_names || []).map((v) =>
          v.toLowerCase().trim()
        );
        return (
          ids.includes(selectedKelasId.toLowerCase()) ||
          (kNameLower && names.includes(kNameLower))
        );
      }
      return true;
    });
  }, [agendas, classes, selectedKelasId]);

  // Build 7-day calendar cells (Senin - Minggu)
  const calendarCells = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const firstDay = new Date(currentYear, currentMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrev = new Date(currentYear, currentMonth, 0).getDate();

    const rawCells: Array<{
      dayNum: number;
      isoDate: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      isWeekdayKbm: boolean;
    }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = daysInPrev - i;
      const pm = currentMonth === 0 ? 12 : currentMonth;
      const py = currentMonth === 0 ? currentYear - 1 : currentYear;
      const iso = `${py}-${pad(pm)}-${pad(d)}`;
      rawCells.push({
        dayNum: d,
        isoDate: iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
        isWeekdayKbm: isIsoDateMondayToFriday(iso),
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${currentYear}-${pad(currentMonth + 1)}-${pad(d)}`;
      rawCells.push({
        dayNum: d,
        isoDate: iso,
        isCurrentMonth: true,
        isToday: iso === todayIso,
        isWeekdayKbm: isIsoDateMondayToFriday(iso),
      });
    }

    const rem = (7 - (rawCells.length % 7)) % 7;
    for (let d = 1; d <= rem; d++) {
      const nm = currentMonth === 11 ? 1 : currentMonth + 2;
      const ny = currentMonth === 11 ? currentYear + 1 : currentYear;
      const iso = `${ny}-${pad(nm)}-${pad(d)}`;
      rawCells.push({
        dayNum: d,
        isoDate: iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
        isWeekdayKbm: isIsoDateMondayToFriday(iso),
      });
    }

    return rawCells;
  }, [currentYear, currentMonth, todayIso]);

  // Project KBM Schedules onto visible 7-day calendar dates (looping otomatis di rentang periode)
  const projectedKbmByDate = useMemo(() => {
    const allDates = calendarCells.map((c) => c.isoDate);
    if (selectedDateStr && !allDates.includes(selectedDateStr)) {
      allDates.push(selectedDateStr);
    }
    return projectKbmSchedulesToDates(filteredKbmSchedules, allDates);
  }, [calendarCells, filteredKbmSchedules, selectedDateStr]);

  const agendasByDate = useMemo(() => {
    const map = new Map<string, AcademicAgendaItem[]>();
    filteredAgendas.forEach((ag) => {
      if (!ag.tanggal) return;
      const list = map.get(ag.tanggal) || [];
      list.push(ag);
      map.set(ag.tanggal, list);
    });
    return map;
  }, [filteredAgendas]);

  const selectedDateKbmList = projectedKbmByDate.get(selectedDateStr) || [];
  const selectedDateEventList = agendasByDate.get(selectedDateStr) || [];
  const isSelectedDateMondayToFriday = isIsoDateMondayToFriday(selectedDateStr);
  const selectedDateDayName = getIndoDayFromIsoDate(selectedDateStr);

  // Cek apakah ruangan sudah ditempati pada hari & jam terpilih di tahun ajaran ini
  const getRoomOccupiedInfo = useCallback(
    (roomName: string, hari: string, jamMulai: string, jamSelesai: string, excludeId?: string) => {
      const normRoom = roomName.trim().toLowerCase();
      if (!normRoom || !jamMulai || !jamSelesai) return null;
      const conflict = schedulesInSelectedYear.find((s) => {
        if (excludeId && s.id === excludeId) return false;
        if (s.hari.toLowerCase() !== hari.toLowerCase()) return false;
        if (s.ruangan.trim().toLowerCase() !== normRoom) return false;
        return s.jam_mulai < jamSelesai && s.jam_selesai > jamMulai;
      });
      return conflict || null;
    },
    [schedulesInSelectedYear]
  );

  // Open KBM Modal (Senin - Jumat)
  const openCreateKbmModal = (preferredDay?: KbmDayName) => {
    const resolvedKelasId =
      selectedKelasId !== "all" ? selectedKelasId : classes[0]?.id || "";
    const resolvedDay: KbmDayName =
      preferredDay ||
      ((KBM_DAYS as readonly string[]).includes(selectedDateDayName)
        ? (selectedDateDayName as KbmDayName)
        : "Senin");

    const preselectedTeacher =
      selectedGuruId !== "all"
        ? teachers.find((t) => t.id === selectedGuruId) || null
        : null;
    const teacherMapels = preselectedTeacher
      ? mapels.filter((m) => m.guru_id === preselectedTeacher.id)
      : [];

    setEditingKbmSlot(null);
    setKbmModalKelasId(resolvedKelasId);
    setKbmModalHari(resolvedDay);
    setKbmRows([
      {
        rowKey: `row-${Date.now()}`,
        guruId: preselectedTeacher?.id || "",
        guruSearch: preselectedTeacher?.nama_lengkap || "",
        isGuruDropdownOpen: false,
        mapelId: teacherMapels[0]?.id || "",
        mataPelajaran: teacherMapels[0]?.nama_mapel || "",
        jamMulai: "07:30",
        jamSelesai: "09:00",
        ruangan: rooms[0]?.nama_ruangan || "",
      },
    ]);
    setKbmModalError(null);
    setIsKbmModalOpen(true);
  };

  const openEditKbmModal = (slot: KbmScheduleRecord) => {
    const matchedTeacher = teachers.find((t) => t.id === slot.guru_id);
    setEditingKbmSlot(slot);
    setKbmModalKelasId(slot.kelas_id);
    setKbmModalHari((slot.hari as KbmDayName) || "Senin");
    setKbmRows([
      {
        rowKey: `edit-${slot.id}`,
        guruId: slot.guru_id || "",
        guruSearch: matchedTeacher?.nama_lengkap || slot.nama_guru || "",
        isGuruDropdownOpen: false,
        mapelId: slot.mapel_id || "",
        mataPelajaran: slot.mata_pelajaran,
        jamMulai: slot.jam_mulai.slice(0, 5),
        jamSelesai: slot.jam_selesai.slice(0, 5),
        ruangan: slot.ruangan || rooms[0]?.nama_ruangan || "",
      },
    ]);
    setKbmModalError(null);
    setIsKbmModalOpen(true);
  };

  const handleAddKbmRow = () => {
    const lastRow = kbmRows[kbmRows.length - 1];
    const nextStart = lastRow?.jamSelesai || "09:15";
    const [h, m] = nextStart.split(":").map(Number);
    const endMinutes = Math.min(23 * 60 + 45, (h || 9) * 60 + (m || 0) + 90);
    const nextEnd = `${String(Math.floor(endMinutes / 60)).padStart(
      2,
      "0"
    )}:${String(endMinutes % 60).padStart(2, "0")}`;

    setKbmRows((prev) => [
      ...prev,
      {
        rowKey: `row-${Date.now()}-${prev.length}`,
        guruId: "",
        guruSearch: "",
        isGuruDropdownOpen: false,
        mapelId: "",
        mataPelajaran: "",
        jamMulai: nextStart,
        jamSelesai: nextEnd,
        ruangan: lastRow?.ruangan || rooms[0]?.nama_ruangan || "",
      },
    ]);
  };

  const handleUpdateKbmRow = (
    rowKey: string,
    patch: Partial<KbmDraftRow>
  ) => {
    setKbmRows((prev) =>
      prev.map((row) => (row.rowKey === rowKey ? { ...row, ...patch } : row))
    );
  };

  const handleSelectTeacherForRow = (
    rowKey: string,
    teacher: AdminTeacherItem
  ) => {
    const teacherMapels = mapels.filter((m) => m.guru_id === teacher.id);
    setKbmRows((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey
          ? {
              ...row,
              guruId: teacher.id,
              guruSearch: teacher.nama_lengkap,
              isGuruDropdownOpen: false,
              mapelId: teacherMapels[0]?.id || "",
              mataPelajaran: teacherMapels[0]?.nama_mapel || "",
            }
          : row
      )
    );
  };

  const handleSubmitKbmModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setKbmModalError(null);

    if (!kbmModalKelasId) {
      setKbmModalError("Pilih Kelas / Jurusan terlebih dahulu.");
      return;
    }
    if (!selectedTahunAjaran.trim() || !periodeMulai || !periodeSelesai) {
      setKbmModalError("Tahun Ajaran dan rentang tanggal periode wajib diisi.");
      return;
    }

    for (let i = 0; i < kbmRows.length; i++) {
      const r = kbmRows[i];
      if (!r.guruId) {
        setKbmModalError(
          `Sesi #${i + 1}: Pilih Guru Pengajar dari daftar rekomendasi terlebih dahulu.`
        );
        return;
      }
      if (!r.mataPelajaran.trim()) {
        setKbmModalError(
          `Sesi #${i + 1}: Pilih Mata Pelajaran milik guru tersebut.`
        );
        return;
      }
      if (!r.ruangan.trim()) {
        setKbmModalError(`Sesi #${i + 1}: Pilih Ruangan terlebih dahulu.`);
        return;
      }
    }

    setSavingKbm(true);
    try {
      if (editingKbmSlot) {
        const row = kbmRows[0];
        const res = await fetch("/api/admin/jadwal", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editingKbmSlot.id,
            kelasId: kbmModalKelasId,
            guruId: row.guruId,
            mapelId: row.mapelId || null,
            mataPelajaran: row.mataPelajaran,
            hari: kbmModalHari,
            jamMulai: row.jamMulai,
            jamSelesai: row.jamSelesai,
            ruangan: row.ruangan,
            tahunAjaran: selectedTahunAjaran.trim(),
            periodeMulai,
            periodeSelesai,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memperbarui jadwal.");

        if (data.schedule) {
          setKbmSchedules((prev) =>
            prev.map((s) => (s.id === data.schedule.id ? data.schedule : s))
          );
        }
        showToast(data.message || "Jadwal mapel berhasil diperbarui.");
      } else {
        const res = await fetch("/api/admin/jadwal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kelasId: kbmModalKelasId,
            hari: kbmModalHari,
            tahunAjaran: selectedTahunAjaran.trim(),
            periodeMulai,
            periodeSelesai,
            entries: kbmRows.map((r) => ({
              guruId: r.guruId,
              mapelId: r.mapelId || null,
              mataPelajaran: r.mataPelajaran,
              jamMulai: r.jamMulai,
              jamSelesai: r.jamSelesai,
              ruangan: r.ruangan,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal menyimpan jadwal.");

        if (Array.isArray(data.schedules)) {
          setKbmSchedules((prev) => [...prev, ...data.schedules]);
        }
        showToast(data.message || "Jadwal mapel berhasil ditambahkan.");
      }
      setIsKbmModalOpen(false);
    } catch (err: any) {
      setKbmModalError(
        err?.message || "Terjadi kesalahan saat menyimpan jadwal."
      );
    } finally {
      setSavingKbm(false);
    }
  };

  const handleDeleteKbmSlot = async (scheduleId: string) => {
    const target = kbmSchedules.find((s) => s.id === scheduleId);
    setKbmSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
    try {
      const res = await fetch(
        `/api/admin/jadwal?id=${encodeURIComponent(scheduleId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        if (target) setKbmSchedules((prev) => [...prev, target]);
        showToast("Gagal menghapus jadwal mapel.", "error");
        return;
      }
      showToast("Jadwal mapel berhasil dihapus.");
    } catch {
      if (target) setKbmSchedules((prev) => [...prev, target]);
      showToast("Gagal menghapus jadwal mapel.", "error");
    }
  };

  // Event (Senin - Minggu) Handlers
  const openCreateEventModal = (isoDate: string) => {
    setSelectedDateStr(isoDate);
    setEditingAgenda(null);
    setEventDefaults({
      tanggal: isoDate,
      jam: "08:00 - 10:00 WIB",
      kategori: "agenda",
      lokasi: rooms[0]?.nama_ruangan || "",
      target_type: selectedKelasId !== "all" ? "kelas" : "all",
      target_kelas_ids: selectedKelasId !== "all" ? [selectedKelasId] : [],
    });
    setIsEventModalOpen(true);
  };

  const openEditEventModal = (item: AcademicAgendaItem) => {
    setSelectedDateStr(item.tanggal);
    setEditingAgenda(item);
    setIsEventModalOpen(true);
  };

  const handleDeleteEvent = async (id: string) => {
    const backup = agendas;
    setAgendas((prev) => prev.filter((a) => a.id !== id));
    try {
      const res = await fetch(
        `/api/guru/agenda?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setAgendas(backup);
        showToast("Gagal menghapus event.", "error");
        return;
      }
      showToast("Event kalender berhasil dihapus.");
    } catch {
      setAgendas(backup);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold border animate-in slide-in-from-bottom duration-200 ${
            toast.type === "error"
              ? "bg-rose-950 text-white border-rose-500/40"
              : "bg-[#041E49] text-white border-blue-400/30"
          }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. HEADER & PERIODE / FILTER CONTROLS (Bersih tanpa duplikasi tombol input) */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#0B57D0] text-white flex items-center justify-center shrink-0 shadow-xs">
              <CalendarIcon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
                Kalender Sekolah & Jadwal Mapel Guru
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5 max-w-2xl">
                Pilih tanggal pada kalender untuk menambahkan jadwal KBM
                (Senin–Jumat) sesuai periode tahun ajaran maupun event sekolah /
                siswa khusus (Senin–Minggu).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadAllCalendarData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer self-start sm:self-center shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                loading ? "animate-spin text-blue-600" : ""
              }`}
            />
            <span>Muat Ulang</span>
          </button>
        </div>

        {loadError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {/* Periode Tahun Ajaran (tanpa "T.A.") & Filter Kelas / Guru dari Database */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 items-end">
          {/* Tahun Ajaran */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Tahun Ajaran
            </label>
            {isCustomTahunAjaran ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={selectedTahunAjaran}
                  onChange={(e) => setSelectedTahunAjaran(e.target.value)}
                  placeholder="2026/2027"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setIsCustomTahunAjaran(false)}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  Pilih
                </button>
              </div>
            ) : (
              <select
                value={selectedTahunAjaran}
                onChange={(e) => handleSelectTahunAjaran(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {periods.map((p) => (
                  <option key={p.tahun_ajaran} value={p.tahun_ajaran}>
                    {p.tahun_ajaran}
                  </option>
                ))}
                <option value="__custom__">+ Ketik Tahun Ajaran Baru...</option>
              </select>
            )}
          </div>

          {/* Periode Mulai */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Periode Mulai
            </label>
            <input
              type="date"
              value={periodeMulai}
              onChange={(e) => setPeriodeMulai(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Periode Selesai + Simpan Periode */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Periode Selesai
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={periodeSelesai}
                onChange={(e) => setPeriodeSelesai(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handleSavePeriodRange}
                disabled={savingPeriodDates}
                title="Terapkan rentang tanggal ke seluruh jadwal pada Tahun Ajaran ini"
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shrink-0 transition cursor-pointer disabled:opacity-50"
              >
                {savingPeriodDates ? "..." : "Simpan"}
              </button>
            </div>
          </div>

          {/* Pemisah 3 Tingkat (X / XI / XII) + Filter Kelas */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Tingkat &amp; Kelas / Jurusan
            </label>
            <div className="grid grid-cols-3 gap-1.5 mb-2">
              {([10, 11, 12] as const).map((t) => {
                const active = selectedTingkat === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setSelectedTingkat(t);
                      setSelectedKelasId("all");
                    }}
                    className={`py-1.5 rounded-lg text-[11px] font-black border transition cursor-pointer ${
                      active
                        ? "bg-[#0B57D0] text-white border-[#0B57D0]"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Kelas {tingkatToRoman(t)}
                  </button>
                );
              })}
            </div>
            <select
              value={selectedKelasId}
              onChange={(e) => setSelectedKelasId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">
                Semua Kelas {tingkatToRoman(selectedTingkat)} ({classesInTingkat.length})
              </option>
              {classesInTingkat.map((k) => {
                const jml = scheduleCountByKelas.get(k.id) || 0;
                return (
                  <option key={k.id} value={k.id}>
                    {k.nama_kelas} ({jml} jadwal)
                  </option>
                );
              })}
            </select>
          </div>

          {/* Filter Guru Pengajar dari DB */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Filter Guru Pengajar
            </label>
            <select
              value={selectedGuruId}
              onChange={(e) => setSelectedGuruId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">Semua Guru ({teachers.length})</option>
              {teachers.map((t) => {
                const jml = scheduleCountByGuru.get(t.id) || 0;
                return (
                  <option key={t.id} value={t.id}>
                    {t.nama_lengkap} ({jml} jadwal)
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      {/* 2. SINGLE UNIFIED 7-DAY CALENDAR GRID (SENIN - MINGGU) + RINCIAN TANGGAL */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT 2/3: 7-DAY CALENDAR GRID */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-6 shadow-2xs space-y-4">
          {/* Month Navigator */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    if (currentMonth === 0) {
                      setCurrentMonth(11);
                      setCurrentYear((y) => y - 1);
                    } else {
                      setCurrentMonth((m) => m - 1);
                    }
                  }}
                  className="p-1.5 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentMonth === 11) {
                      setCurrentMonth(0);
                      setCurrentYear((y) => y + 1);
                    } else {
                      setCurrentMonth((m) => m + 1);
                    }
                  }}
                  className="p-1.5 rounded-lg hover:bg-white text-slate-600 hover:text-slate-900 transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
                  <span>
                    {MONTH_NAMES[currentMonth]} {currentYear}
                  </span>
                  {loading && (
                    <RefreshCw className="w-4 h-4 text-slate-400 animate-spin" />
                  )}
                </h2>
                <p className="text-[11px] text-slate-500 font-medium">
                  Periode {selectedTahunAjaran}: {periodeMulai} s/d{" "}
                  {periodeSelesai}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCurrentYear(now.getFullYear());
                setCurrentMonth(now.getMonth());
                setSelectedDateStr(todayIso);
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              Hari Ini
            </button>
          </div>

          {/* Color Legend */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              <span>Tatap Muka / KBM</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Event / Agenda Sekolah</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200">
              <span className="w-2 h-2 rounded-full bg-purple-600" />
              <span>Agenda Siswa Khusus</span>
            </span>
          </div>

          {/* Day Headers (Sen - Min) */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-extrabold uppercase tracking-wider">
            {DAY_HEADERS.map((d, idx) => (
              <div
                key={d}
                className={`py-1.5 rounded-lg ${
                  idx >= 5
                    ? "text-rose-500 bg-rose-50/60"
                    : "text-slate-500 bg-slate-50"
                }`}
              >
                {d}
              </div>
            ))}
          </div>

          {/* 7-Column Calendar Cells */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {calendarCells.map((cell) => {
              const dayKbm = projectedKbmByDate.get(cell.isoDate) || [];
              const dayEvents = agendasByDate.get(cell.isoDate) || [];
              const totalCount = dayKbm.length + dayEvents.length;
              const isSelected = cell.isoDate === selectedDateStr;

              const combinedPills = [
                ...dayKbm.map((k) => ({
                  id: k.id,
                  label:
                    selectedKelasId === "all"
                      ? `${k.nama_kelas}: ${k.mata_pelajaran}`
                      : `${k.jam_mulai} ${k.mata_pelajaran}`,
                  type: "kbm" as const,
                })),
                ...dayEvents.map((ev) => ({
                  id: ev.id,
                  label: ev.judul,
                  type:
                    ev.target_type === "student"
                      ? ("student" as const)
                      : ("event" as const),
                })),
              ];

              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => setSelectedDateStr(cell.isoDate)}
                  className={`min-h-[88px] sm:min-h-[106px] p-2 rounded-2xl border text-left flex flex-col justify-between transition cursor-pointer ${
                    isSelected
                      ? "bg-blue-50/80 border-[#0B57D0] ring-2 ring-[#0B57D0]/30 shadow-xs"
                      : cell.isToday
                      ? "bg-sky-50/50 border-blue-300"
                      : cell.isCurrentMonth
                      ? "bg-white hover:bg-slate-50 border-slate-200/80"
                      : "bg-slate-50/40 border-slate-100 text-slate-400"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${
                        cell.isToday
                          ? "bg-[#0B57D0] text-white"
                          : !cell.isCurrentMonth
                          ? "text-slate-300"
                          : !cell.isWeekdayKbm
                          ? "text-rose-500"
                          : "text-slate-800"
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {totalCount > 0 && (
                      <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {totalCount}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 my-1 w-full overflow-hidden">
                    {combinedPills.slice(0, 2).map((pill) => (
                      <div
                        key={pill.id}
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md truncate ${
                          pill.type === "kbm"
                            ? "bg-sky-100 text-sky-900 border border-sky-200"
                            : pill.type === "student"
                            ? "bg-purple-100 text-purple-900 border border-purple-200"
                            : "bg-emerald-100 text-emerald-900 border border-emerald-200"
                        }`}
                        title={pill.label}
                      >
                        {pill.label}
                      </div>
                    ))}
                    {combinedPills.length > 2 && (
                      <div className="text-[9px] font-bold text-slate-400 pl-0.5">
                        +{combinedPills.length - 2} lainnya
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT 1/3: SELECTED DATE DETAILS & PRIMARY ACTION BUTTONS */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="pb-3 border-b border-slate-100 space-y-2.5">
            <div className="text-[11px] font-extrabold text-[#0B57D0] uppercase tracking-wider">
              Rincian Tanggal Terpilih
            </div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              {formatIndonesianDate(selectedDateStr)}
            </h3>

            {/* Hanya 2 tombol di sini (di Sabtu/Minggu hanya tampil + Event / Agenda tanpa pesan kunci) */}
            <div className="flex flex-wrap gap-2 pt-1">
              {isSelectedDateMondayToFriday && (
                <button
                  type="button"
                  onClick={() =>
                    openCreateKbmModal(selectedDateDayName as KbmDayName)
                  }
                  className="flex-1 py-2 px-3 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Jadwal Mapel ({selectedDateDayName})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openCreateEventModal(selectedDateStr)}
                className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Event / Agenda</span>
              </button>
            </div>
          </div>

          <div className="space-y-4 max-h-[540px] overflow-y-auto pr-0.5">
            {/* Section A: Jadwal Mapel Tatap Muka / KBM (Senin-Jumat) */}
            {isSelectedDateMondayToFriday && (
              <div className="space-y-2.5">
                <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                  <span>Tatap Muka / KBM ({selectedDateKbmList.length})</span>
                </span>

                {selectedDateKbmList.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                    Belum ada jadwal mapel hari {selectedDateDayName} pada
                    periode ini.
                  </div>
                ) : (
                  selectedDateKbmList.map((kbm) => {
                    const rawSlot = kbmSchedules.find(
                      (s) => s.id === kbm.scheduleId
                    );
                    return (
                      <div
                        key={kbm.id}
                        className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-sky-600 text-white">
                                Kelas {kbm.nama_kelas}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white text-sky-800 border border-sky-200">
                                Tatap Muka / KBM
                              </span>
                            </div>
                            <h4 className="text-sm font-black text-slate-900 mt-1.5">
                              {kbm.mata_pelajaran}
                            </h4>
                            <p className="text-xs font-semibold text-slate-700">
                              Guru: {kbm.nama_guru}
                            </p>
                          </div>

                          {rawSlot && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditKbmModal(rawSlot)}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-blue-600 transition cursor-pointer"
                                title="Ubah jadwal mapel"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteKbmSlot(rawSlot.id)}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                                title="Hapus jadwal mapel"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 pt-1 border-t border-sky-200/60">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-sky-700" />
                            <span>{kbm.jam}</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-sky-700" />
                            <span>{kbm.lokasi}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Section B: Event / Agenda di Luar Mapel (Senin - Minggu) */}
            <div className="space-y-2.5 pt-1">
              <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  Event & Agenda Sekolah ({selectedDateEventList.length})
                </span>
              </span>

              {selectedDateEventList.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                  Belum ada event pada tanggal ini.
                </div>
              ) : (
                selectedDateEventList.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-600 text-white uppercase">
                            {ev.kategori}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200">
                            {ev.target_type === "student"
                              ? `Siswa Khusus (${
                                  (ev.target_student_ids || []).length
                                })`
                              : ev.target_type === "kelas"
                              ? `Kelas: ${(
                                  ev.target_kelas_names ||
                                  ev.target_kelas_ids ||
                                  []
                                ).join(", ")}`
                              : ev.target_type === "class"
                              ? `Mapel: ${(
                                  ev.target_class_names ||
                                  ev.target_class_ids ||
                                  []
                                ).join(", ")}`
                              : "Semua Siswa"}
                          </span>
                        </div>
                        <h4 className="text-sm font-black text-slate-900 mt-1.5">
                          {ev.judul}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEventModal(ev)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-blue-600 transition cursor-pointer"
                          title="Ubah event"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                          title="Hapus event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {ev.deskripsi && (
                      <div className="text-xs text-slate-600 bg-white/80 p-2.5 rounded-xl border border-emerald-100">
                        <FormattedNotesView content={ev.deskripsi} />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{ev.jam}</span>
                      </span>
                      {ev.lokasi && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          <span>{ev.lokasi}</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODAL INPUT / EDIT JADWAL MAPEL KBM (REALTIME DB SEARCH & DROPDOWNS)  */}
      {/* ===================================================================== */}
      {isKbmModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setIsKbmModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900">
                  {editingKbmSlot
                    ? "Ubah Jadwal Mapel Guru (KBM)"
                    : "Input Jadwal Mengajar Guru (Senin – Jumat)"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih kelas, hari (Senin–Jumat), cari guru pengajar, pilih
                  mata pelajaran milik guru tersebut, dan tentukan ruangan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsKbmModalOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form
              onSubmit={handleSubmitKbmModal}
              className="flex flex-col flex-1 overflow-hidden"
            >
              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {kbmModalError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{kbmModalError}</span>
                  </div>
                )}

                {/* Top Meta: Kelas (DB), Hari (Sen-Jum), Periode Mulai & Selesai */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Pilih Kelas *
                    </label>
                    <select
                      required
                      value={kbmModalKelasId}
                      onChange={(e) => setKbmModalKelasId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 cursor-pointer"
                    >
                      <option value="" disabled>
                        Pilih Kelas...
                      </option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nama_kelas}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Hari (Senin–Jumat) *
                    </label>
                    <select
                      required
                      value={kbmModalHari}
                      onChange={(e) =>
                        setKbmModalHari(e.target.value as KbmDayName)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 cursor-pointer"
                    >
                      {KBM_DAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Periode Mulai *
                    </label>
                    <input
                      type="date"
                      required
                      value={periodeMulai}
                      onChange={(e) => setPeriodeMulai(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Periode Selesai *
                    </label>
                    <input
                      type="date"
                      required
                      value={periodeSelesai}
                      onChange={(e) => setPeriodeSelesai(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                    />
                  </div>
                </div>

                {/* Dynamic Rows: Searchable Guru -> Guru's Mapels -> Jam -> DB Ruangan */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Daftar Guru & Mapel Hari {kbmModalHari} (
                      {selectedTahunAjaran})
                    </span>
                    {!editingKbmSlot && (
                      <button
                        type="button"
                        onClick={handleAddKbmRow}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0B57D0] hover:text-blue-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Baris Guru & Mapel</span>
                      </button>
                    )}
                  </div>

                  {kbmRows.map((row, idx) => {
                    const searchLower = row.guruSearch.trim().toLowerCase();
                    const matchedTeachers = teachers.filter(
                      (t) =>
                        !searchLower ||
                        t.nama_lengkap.toLowerCase().includes(searchLower) ||
                        t.email.toLowerCase().includes(searchLower)
                    );
                    const mapelsBySelectedGuru = row.guruId
                      ? mapels.filter((m) => m.guru_id === row.guruId)
                      : [];

                    return (
                      <div
                        key={row.rowKey}
                        className="p-4 rounded-2xl border border-slate-200 bg-white shadow-3xs space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-slate-500">
                            Sesi Pelajaran #{idx + 1}
                          </span>
                          {!editingKbmSlot && kbmRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setKbmRows((prev) =>
                                  prev.filter((r) => r.rowKey !== row.rowKey)
                                )
                              }
                              className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                            >
                              Hapus Baris
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Guru Pengajar: Realtime Searchable Autocomplete Dropdown */}
                          <div className="relative">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Guru Mengajar (Cari Nama) *
                            </label>
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={row.guruSearch}
                                onFocus={() =>
                                  handleUpdateKbmRow(row.rowKey, {
                                    isGuruDropdownOpen: true,
                                  })
                                }
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateKbmRow(row.rowKey, {
                                    guruSearch: val,
                                    guruId: "",
                                    mapelId: "",
                                    mataPelajaran: "",
                                    isGuruDropdownOpen: true,
                                  });
                                }}
                                onBlur={() => {
                                  setTimeout(() => {
                                    handleUpdateKbmRow(row.rowKey, {
                                      isGuruDropdownOpen: false,
                                    });
                                  }, 160);
                                }}
                                placeholder="Ketik nama guru..."
                                className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              {row.guruId && (
                                <Check className="w-3.5 h-3.5 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
                              )}
                            </div>

                            {row.isGuruDropdownOpen && (
                              <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-xl max-h-48 overflow-y-auto z-30 divide-y divide-slate-100">
                                {matchedTeachers.length === 0 ? (
                                  <div className="px-3 py-2.5 text-xs text-slate-400 italic">
                                    Guru tidak ditemukan di database.
                                  </div>
                                ) : (
                                  matchedTeachers.map((t) => {
                                    const countM = mapels.filter(
                                      (m) => m.guru_id === t.id
                                    ).length;
                                    return (
                                      <button
                                        key={t.id}
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          handleSelectTeacherForRow(
                                            row.rowKey,
                                            t
                                          );
                                        }}
                                        className="w-full px-3 py-2 text-left hover:bg-blue-50 transition flex items-center justify-between gap-2 cursor-pointer"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-slate-900 truncate">
                                            {t.nama_lengkap}
                                          </div>
                                          {t.email && (
                                            <div className="text-[10px] text-slate-400 truncate">
                                              {t.email}
                                            </div>
                                          )}
                                        </div>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                                          {countM} mapel
                                        </span>
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>

                          {/* Mata Pelajaran: Strictly Mapels created by Selected Guru */}
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Mata Pelajaran (Milik Guru Terpilih) *
                            </label>
                            <select
                              required
                              disabled={
                                !row.guruId ||
                                mapelsBySelectedGuru.length === 0
                              }
                              value={row.mapelId || row.mataPelajaran}
                              onChange={(e) => {
                                const selectedM = mapelsBySelectedGuru.find(
                                  (m) => m.id === e.target.value
                                );
                                handleUpdateKbmRow(row.rowKey, {
                                  mapelId: selectedM?.id || "",
                                  mataPelajaran:
                                    selectedM?.nama_mapel || e.target.value,
                                });
                              }}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
                            >
                              {!row.guruId ? (
                                <option value="">
                                  Pilih guru pengajar terlebih dahulu...
                                </option>
                              ) : mapelsBySelectedGuru.length === 0 ? (
                                <option value="">
                                  Guru ini belum membuat mapel di database
                                </option>
                              ) : (
                                <>
                                  <option value="" disabled>
                                    Pilih mata pelajaran...
                                  </option>
                                  {mapelsBySelectedGuru.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.nama_mapel}
                                    </option>
                                  ))}
                                </>
                              )}
                            </select>
                            {row.guruId &&
                              mapelsBySelectedGuru.length === 0 && (
                                <p className="text-[10px] text-amber-700 font-medium mt-1">
                                  Guru terpilih belum memiliki mapel aktif di
                                  tabel kelas_aktif_mapel.
                                </p>
                              )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Jam Mulai *
                            </label>
                            <input
                              type="time"
                              required
                              value={row.jamMulai}
                              onChange={(e) =>
                                handleUpdateKbmRow(row.rowKey, {
                                  jamMulai: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Jam Selesai *
                            </label>
                            <input
                              type="time"
                              required
                              value={row.jamSelesai}
                              onChange={(e) =>
                                handleUpdateKbmRow(row.rowKey, {
                                  jamSelesai: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                            />
                          </div>

                          {/* Ruangan Dropdown from DB public.ruangan */}
                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                              <DoorOpen className="w-3 h-3 text-slate-500" />
                              <span>Ruangan *</span>
                            </label>
                            <select
                              required
                              value={row.ruangan}
                              onChange={(e) =>
                                handleUpdateKbmRow(row.rowKey, {
                                  ruangan: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 cursor-pointer"
                            >
                              <option value="" disabled>
                                Pilih Ruangan...
                              </option>
                              {rooms.map((rm) => {
                                const busy = getRoomOccupiedInfo(
                                  rm.nama_ruangan,
                                  kbmModalHari,
                                  row.jamMulai,
                                  row.jamSelesai,
                                  editingKbmSlot?.id
                                );
                                return (
                                  <option key={rm.id} value={rm.nama_ruangan}>
                                    {rm.nama_ruangan} ({rm.gedung})
                                    {busy
                                      ? ` — Ditempati ${busy.nama_kelas}`
                                      : ""}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsKbmModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingKbm}
                  className="px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold shadow-xs flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {savingKbm ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        {editingKbmSlot
                          ? "Simpan Perubahan"
                          : `Simpan Jadwal Hari ${kbmModalHari}`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL EVENT DI LUAR MAPEL / SISWA KHUSUS (SENIN - MINGGU)             */}
      {/* ===================================================================== */}
      <ScheduleAgendaFormModal
        isOpen={isEventModalOpen}
        onClose={() => setIsEventModalOpen(false)}
        editingAgenda={editingAgenda}
        defaults={eventDefaults}
        availableClassesProp={availableClassesTarget}
        availableKelasProp={availableKelasTarget}
        availableStudentsProp={availableStudentsTarget}
        teacherNameProp="Admin Sekolah"
        allowKbmCategory={false}
        onSaved={(savedItem, isNew) => {
          setAgendas((prev) =>
            isNew
              ? [savedItem, ...prev]
              : prev.map((a) => (a.id === savedItem.id ? savedItem : a))
          );
          setSelectedDateStr(savedItem.tanggal);
          showToast(
            isNew
              ? "Event berhasil dijadwalkan ke kalender."
              : "Event kalender berhasil diperbarui."
          );
        }}
      />
    </div>
  );
}
