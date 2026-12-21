"use client";

import { useState, useEffect, useMemo } from "react";
import { CalendarPlus, Check, ChevronDown, Loader2, Plus, Search, X } from "lucide-react";
import { useRealtimeDashboard } from "@/hooks/useRealtimeDashboard";

export interface TargetClassOption {
  id: string;
  name: string;
  mapel?: string;
  code?: string;
}

export interface TargetKelasOption {
  id: string;
  name: string;
}

export interface TargetStudentOption {
  id: string;
  nama_lengkap: string;
  nisn?: string | null;
  nama_kelas?: string | null;
}

export interface TargetCategoryOption {
  slug: string;
  nama: string;
}

export interface TargetRoomOption {
  id: string;
  nama: string;
  kode?: string | null;
  gedung?: string | null;
  lantai?: string | null;
  kapasitas?: number | null;
}

const DEFAULT_CATEGORY_OPTIONS: TargetCategoryOption[] = [
  { slug: "agenda", nama: "Agenda Umum / Event Sekolah" },
  { slug: "tugas", nama: "Tugas / Pembinaan" },
  { slug: "ujian", nama: "Ujian / Ulangan" },
];

export interface AcademicAgendaItem {
  id: string;
  judul: string;
  deskripsi?: string | null;
  kategori: string;
  tanggal: string; // YYYY-MM-DD
  jam: string;
  lokasi: string;
  badgeLabel?: string;
  siswaCount?: number;
  target_type?: "all" | "class" | "kelas" | "student";
  target_class_ids?: string[];
  target_class_names?: string[];
  target_kelas_ids?: string[];
  target_kelas_names?: string[];
  target_student_ids?: string[];
  target_student_names?: string[];
}

export interface ScheduleAgendaDefaults {
  judul?: string;
  deskripsi?: string;
  kategori?: string;
  tanggal?: string;
  jam?: string;
  lokasi?: string;
  target_type?: "all" | "class" | "kelas" | "student";
  target_class_ids?: string[];
  target_kelas_ids?: string[];
  target_student_ids?: string[];
}

interface ScheduleAgendaFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingAgenda?: AcademicAgendaItem | null;
  defaults?: ScheduleAgendaDefaults;
  availableClassesProp?: TargetClassOption[];
  availableKelasProp?: TargetKelasOption[];
  availableStudentsProp?: TargetStudentOption[];
  teacherNameProp?: string;
  allowKbmCategory?: boolean;
  onSaved?: (agenda: AcademicAgendaItem, isNew: boolean) => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatIndonesianDate(dateStr: string): string {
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
}

const formatCleanMapelName = (rawName?: string, rawMapel?: string) => {
  const base = (rawMapel || rawName || "").trim();
  const stripped = base.replace(/\s*\([^)]*\)/g, "").trim();
  return stripped || base;
};

/**
 * Form modal sederhana dan netral untuk membuat / mengubah jadwal di Kalender Akademik Guru,
 * serta untuk aksi "Agendakan" dari fitur Tugas, Ujian, dan Rilis Materi.
 */
export function ScheduleAgendaFormModal({
  isOpen,
  onClose,
  editingAgenda = null,
  defaults,
  availableClassesProp = [],
  availableKelasProp = [],
  availableStudentsProp = [],
  teacherNameProp = "",
  allowKbmCategory = false,
  onSaved,
}: ScheduleAgendaFormModalProps) {
  const { broadcastEvent } = useRealtimeDashboard();
  const todayStr = useMemo(() => getTodayIso(), []);

  const [availableClasses, setAvailableClasses] = useState<TargetClassOption[]>(() =>
    availableClassesProp.map((c) => {
      const cleanName = formatCleanMapelName(c.name, c.mapel);
      return { ...c, name: cleanName, mapel: cleanName };
    })
  );
  const [availableKelas, setAvailableKelas] = useState<TargetKelasOption[]>(
    availableKelasProp
  );
  const [availableStudents, setAvailableStudents] = useState<TargetStudentOption[]>(
    availableStudentsProp
  );
  const [searchedStudents, setSearchedStudents] = useState<TargetStudentOption[]>(
    availableStudentsProp
  );
  const [availableCategories, setAvailableCategories] = useState<TargetCategoryOption[]>(
    DEFAULT_CATEGORY_OPTIONS
  );
  const [availableRooms, setAvailableRooms] = useState<TargetRoomOption[]>([]);
  const [isSearchingStudents, setIsSearchingStudents] = useState(false);

  const [judul, setJudul] = useState("");
  const [tanggal, setTanggal] = useState(todayStr);
  const [jam, setJam] = useState("08:00 - 09:30 WIB");
  const [kategori, setKategori] = useState<string>("agenda");
  const [categoryInput, setCategoryInput] = useState<string>("Agenda Umum / Event Sekolah");
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [lokasi, setLokasi] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [targetType, setTargetType] = useState<"all" | "class" | "kelas" | "student">("all");
  const [targetClassIds, setTargetClassIds] = useState<string[]>([]);
  const [targetKelasIds, setTargetKelasIds] = useState<string[]>([]);
  const [targetStudentIds, setTargetStudentIds] = useState<string[]>([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [currentTeacherName, setCurrentTeacherName] = useState(teacherNameProp);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const resolveCategoryLabel = (val: string, list: TargetCategoryOption[]) => {
    const clean = (val || "").trim();
    if (!clean) return "";
    const found = list.find(
      (c) =>
        c.slug.toLowerCase() === clean.toLowerCase() ||
        c.nama.toLowerCase() === clean.toLowerCase()
    );
    return found ? found.nama : clean;
  };

  // Sinkronkan form setiap kali modal dibuka
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setStudentQuery("");
    setCategoryDropdownOpen(false);

    if (editingAgenda) {
      setJudul(editingAgenda.judul || "");
      setTanggal(editingAgenda.tanggal || todayStr);
      setJam(editingAgenda.jam || "08:00 - 09:30 WIB");
      const rawKat = (editingAgenda.kategori || "agenda").trim();
      const nextKat = rawKat === "ulangan" ? "ujian" : rawKat || "agenda";
      setKategori(nextKat);
      setCategoryInput(resolveCategoryLabel(nextKat, availableCategories));
      setLokasi(editingAgenda.lokasi || "");
      setDeskripsi(editingAgenda.deskripsi || "");
      setTargetType(editingAgenda.target_type || "all");
      setTargetClassIds(editingAgenda.target_class_ids || []);
      setTargetKelasIds(editingAgenda.target_kelas_ids || []);
      setTargetStudentIds(editingAgenda.target_student_ids || []);
    } else {
      setJudul(defaults?.judul || "");
      setTanggal(defaults?.tanggal || todayStr);
      setJam(defaults?.jam || "08:00 - 09:30 WIB");
      const defKat = (defaults?.kategori || "agenda").trim();
      const nextKat = !allowKbmCategory && defKat === "kbm" ? "agenda" : defKat;
      setKategori(nextKat);
      setCategoryInput(resolveCategoryLabel(nextKat, availableCategories));
      setLokasi(defaults?.lokasi || "");
      setDeskripsi(defaults?.deskripsi || "");
      setTargetType(defaults?.target_type || "all");
      setTargetClassIds(defaults?.target_class_ids || []);
      setTargetKelasIds(defaults?.target_kelas_ids || []);
      setTargetStudentIds(defaults?.target_student_ids || []);
    }
  }, [isOpen, editingAgenda, defaults, todayStr, allowKbmCategory]);

  // Muat daftar kelas & siswa terbaru dari server saat modal dibuka atau saat ada tambah/hapus kelas
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    async function loadTargets() {
      try {
        const res = await fetch("/api/guru/agenda?includeTargets=1", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (Array.isArray(data.availableClasses)) {
          const normalized: TargetClassOption[] = data.availableClasses.map(
            (c: TargetClassOption) => {
              const cleanName = formatCleanMapelName(c.name, c.mapel);
              return { ...c, name: cleanName, mapel: cleanName };
            }
          );
          setAvailableClasses(normalized);
          const validIds = new Set(normalized.map((c) => c.id));
          setTargetClassIds((prev) => prev.filter((id) => validIds.has(id)));
        }

        if (Array.isArray(data.availableKelas)) {
          setAvailableKelas(data.availableKelas);
        }

        if (Array.isArray(data.availableStudents)) {
          setAvailableStudents(data.availableStudents);
          setSearchedStudents(data.availableStudents);
        }

        if (Array.isArray(data.availableCategories) && data.availableCategories.length > 0) {
          const filteredCats: TargetCategoryOption[] = data.availableCategories.filter(
            (c: TargetCategoryOption) => allowKbmCategory || c.slug !== "kbm"
          );
          if (filteredCats.length > 0) {
            setAvailableCategories(filteredCats);
            setCategoryInput((prev) => {
              const matched = filteredCats.find(
                (c) => c.slug.toLowerCase() === prev.toLowerCase()
              );
              return matched ? matched.nama : prev;
            });
          }
        }

        if (Array.isArray(data.availableRooms)) {
          setAvailableRooms(data.availableRooms);
        }

        if (data.teacherName) {
          setCurrentTeacherName(String(data.teacherName));
        }
      } catch {}
    }
    loadTargets();

    const handleClassesChanged = () => {
      loadTargets();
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
  }, [isOpen]);

  // Pencarian siswa otomatis saat guru mengetik nama atau ID siswa
  useEffect(() => {
    if (!isOpen || targetType !== "student") return;
    const q = studentQuery.trim();
    if (!q) {
      setIsSearchingStudents(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingStudents(true);
      try {
        const params = new URLSearchParams({
          includeTargets: "1",
          studentQuery: q,
        });
        const res = await fetch(`/api/guru/agenda?${params.toString()}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.availableStudents)) {
          setSearchedStudents(data.availableStudents);
          setAvailableStudents((prev) => {
            const byId = new Map<string, TargetStudentOption>();
            prev.forEach((s) => byId.set(s.id, s));
            data.availableStudents.forEach((s: TargetStudentOption) =>
              byId.set(s.id, s)
            );
            return Array.from(byId.values());
          });
        }
      } catch {
      } finally {
        if (!cancelled) setIsSearchingStudents(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, targetType, studentQuery]);

  if (!isOpen) return null;

  const toggleClassId = (classId: string) => {
    setTargetClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const toggleKelasId = (kelasId: string) => {
    setTargetKelasIds((prev) =>
      prev.includes(kelasId) ? prev.filter((id) => id !== kelasId) : [...prev, kelasId]
    );
  };

  const toggleStudentId = (studentId: string) => {
    setTargetStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const getMatchedStudentsForDropdown = () => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return [];
    const byId = new Map<string, TargetStudentOption>();
    [...availableStudents, ...searchedStudents].forEach((s) => {
      if (s?.id) byId.set(s.id, s);
    });
    return Array.from(byId.values()).filter(
      (s) =>
        s.nama_lengkap.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.nisn && s.nisn.toLowerCase().includes(q))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!judul.trim()) {
      setErrorMsg("Judul jadwal wajib diisi.");
      return;
    }
    if (!tanggal) {
      setErrorMsg("Tanggal pelaksanaan wajib dipilih.");
      return;
    }
    if (targetType === "class" && targetClassIds.length === 0) {
      setErrorMsg("Pilih minimal satu Mapel (mata pelajaran) target.");
      return;
    }
    if (targetType === "kelas" && targetKelasIds.length === 0) {
      setErrorMsg("Pilih minimal satu Jurusan target.");
      return;
    }
    if (targetType === "student" && targetStudentIds.length === 0) {
      setErrorMsg("Pilih minimal satu siswa target.");
      return;
    }

    setIsSaving(true);
    const isNew = !editingAgenda?.id;
    const selectedClassNames = targetClassIds.map(
      (cid) => availableClasses.find((c) => c.id === cid)?.name || cid
    );
    const selectedKelasNames = targetKelasIds.map(
      (kid) => availableKelas.find((k) => k.id === kid)?.name || kid
    );
    const selectedStudentNames = targetStudentIds.map(
      (sid) => availableStudents.find((s) => s.id === sid)?.nama_lengkap || sid
    );

    const payload = {
      id: editingAgenda?.id,
      judul: judul.trim(),
      deskripsi: deskripsi.trim() || `Agenda ${judul.trim()}`,
      kategori,
      tanggal,
      jam_mulai: jam.trim() || "08:00 - 09:30 WIB",
      jam: jam.trim() || "08:00 - 09:30 WIB",
      lokasi: lokasi.trim() || "Ruang Kelas",
      target_type: targetType,
      target_class_ids: targetType === "class" ? targetClassIds : [],
      target_class_names: targetType === "class" ? selectedClassNames : [],
      target_kelas_ids: targetType === "kelas" ? targetKelasIds : [],
      target_kelas_names: targetType === "kelas" ? selectedKelasNames : [],
      target_student_ids: targetType === "student" ? targetStudentIds : [],
      target_student_names: targetType === "student" ? selectedStudentNames : [],
    };

    try {
      const res = await fetch("/api/guru/agenda", {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || "Gagal menyimpan agenda ke server.");
        setIsSaving(false);
        return;
      }

      const savedAgenda: AcademicAgendaItem = {
        id: data?.agenda?.id || editingAgenda?.id || `acad-${Date.now()}`,
        judul: data?.agenda?.judul || payload.judul,
        deskripsi: data?.agenda?.deskripsi ?? payload.deskripsi,
        kategori: (data?.agenda?.kategori || payload.kategori) as AcademicAgendaItem["kategori"],
        tanggal: data?.agenda?.tanggal || payload.tanggal,
        jam: data?.agenda?.jam || data?.agenda?.jam_mulai || payload.jam,
        lokasi: data?.agenda?.lokasi || payload.lokasi,
        target_type: data?.agenda?.target_type || payload.target_type,
        target_class_ids: data?.agenda?.target_class_ids || payload.target_class_ids,
        target_class_names: data?.agenda?.target_class_names || payload.target_class_names,
        target_kelas_ids: data?.agenda?.target_kelas_ids || payload.target_kelas_ids,
        target_kelas_names: data?.agenda?.target_kelas_names || payload.target_kelas_names,
        target_student_ids: data?.agenda?.target_student_ids || payload.target_student_ids,
        target_student_names: data?.agenda?.target_student_names || payload.target_student_names,
      };

      const dateFormatted = formatIndonesianDate(savedAgenda.tanggal);
      const actorName = data?.teacherName || currentTeacherName || "Guru Pengampu";
      const notifMessage = `${actorName} ${isNew ? "menambahkan jadwal baru" : "memperbarui jadwal"}: "${savedAgenda.judul}" pada ${dateFormatted} (${savedAgenda.jam}).`;

      try {
        await broadcastEvent("ACADEMIC_CALENDAR_UPDATED", {
          agenda: savedAgenda,
          teacherName: actorName,
          judul: savedAgenda.judul,
          deskripsi: savedAgenda.deskripsi,
          tanggal: savedAgenda.tanggal,
          tanggalFormatted: dateFormatted,
          jam: savedAgenda.jam,
          message: notifMessage,
        });
      } catch {}

      try {
        localStorage.setItem(
          "thinksy_realtime_calendar_event",
          JSON.stringify({
            agenda: savedAgenda,
            teacherName: actorName,
            judul: savedAgenda.judul,
            deskripsi: savedAgenda.deskripsi,
            tanggal: savedAgenda.tanggal,
            tanggalFormatted: dateFormatted,
            jam: savedAgenda.jam,
            message: notifMessage,
            timestamp: Date.now(),
          })
        );
      } catch {}

      onSaved?.(savedAgenda, isNew);
      onClose();
    } catch {
      setErrorMsg("Gangguan koneksi saat menyimpan agenda.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header polos & bersih */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingAgenda ? "Ubah Jadwal Kalender" : "Agendakan ke Kalender"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tanggal ? formatIndonesianDate(tanggal) : "Pilih tanggal dan target penerima"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body ringkas & netral */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs sm:text-sm">
            {errorMsg && (
              <div className="p-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium">
                {errorMsg}
              </div>
            )}

            {/* 1. Judul */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Judul Jadwal <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                autoFocus
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                placeholder="Misal: Tenggat Latihan Soal / Ulangan Bab 1"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
              />
            </div>

            {/* 2. Tanggal & Jam */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Waktu / Jam
                </label>
                <input
                  type="text"
                  value={jam}
                  onChange={(e) => setJam(e.target.value)}
                  placeholder="08:00 - 09:30 WIB"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
                />
              </div>
            </div>

            {/* 3. Kategori (Dropdown + Manual Baru) & Lokasi (Dropdown Ruangan DB) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kategori (Pilih atau Ketik Baru)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={categoryInput}
                    onFocus={() => setCategoryDropdownOpen(true)}
                    onBlur={() => {
                      setTimeout(() => setCategoryDropdownOpen(false), 160);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCategoryInput(val);
                      setCategoryDropdownOpen(true);
                      const exact = availableCategories.find(
                        (c) =>
                          c.nama.toLowerCase() === val.trim().toLowerCase() ||
                          c.slug.toLowerCase() === val.trim().toLowerCase()
                      );
                      setKategori(exact ? exact.slug : val.trim() || "agenda");
                    }}
                    placeholder="Pilih kategori atau ketik baru..."
                    className="w-full pl-3 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setCategoryDropdownOpen((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>

                {categoryDropdownOpen && (() => {
                  const q = categoryInput.trim().toLowerCase();
                  const filtered = availableCategories.filter(
                    (c) =>
                      !q ||
                      c.nama.toLowerCase().includes(q) ||
                      c.slug.toLowerCase().includes(q)
                  );
                  const hasExactMatch = availableCategories.some(
                    (c) =>
                      c.nama.toLowerCase() === q || c.slug.toLowerCase() === q
                  );
                  return (
                    <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg max-h-48 overflow-y-auto py-1">
                      {filtered.map((cat) => {
                        const selected =
                          kategori.toLowerCase() === cat.slug.toLowerCase() ||
                          kategori.toLowerCase() === cat.nama.toLowerCase();
                        return (
                          <button
                            key={cat.slug}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setKategori(cat.slug);
                              setCategoryInput(cat.nama);
                              setCategoryDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                              selected
                                ? "bg-slate-100 font-semibold text-slate-900"
                                : "text-slate-700"
                            }`}
                          >
                            <span className="truncate">{cat.nama}</span>
                            {selected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          </button>
                        );
                      })}
                      {categoryInput.trim() && !hasExactMatch && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            const customName = categoryInput.trim();
                            setKategori(customName);
                            setCategoryInput(customName);
                            setCategoryDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50/70 hover:bg-blue-100/70 flex items-center gap-1.5 border-t border-slate-100 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            Tambah kategori baru &ldquo;{categoryInput.trim()}&rdquo;
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lokasi / Ruang
                </label>
                <select
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500 cursor-pointer"
                >
                  <option value="">-- Pilih Ruangan / Lokasi --</option>
                  {lokasi &&
                    lokasi !== "Online / Daring" &&
                    !availableRooms.some((r) => r.nama === lokasi) && (
                      <option value={lokasi}>{lokasi}</option>
                    )}
                  {availableRooms.map((room) => (
                    <option key={room.id} value={room.nama}>
                      {room.nama}
                      {room.gedung ? ` (${room.gedung})` : ""}
                      {room.kapasitas ? ` • Kap. ${room.kapasitas}` : ""}
                    </option>
                  ))}
                  <option value="Online / Daring">Online / Daring</option>
                </select>
              </div>
            </div>

            {/* 4. Target Penerima (Semua / Mapel / Kelas / Siswa Khusus) */}
            <div className="space-y-2.5 pt-1 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700">
                Target Penerima Event <span className="text-rose-500">*</span>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "all", label: "Semua Siswa" },
                  { id: "class", label: "Mapel (Mata Pelajaran)" },
                  { id: "kelas", label: "Jurusan" },
                  { id: "student", label: "Siswa Khusus" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetType(opt.id as any)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      targetType === opt.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {targetType === "class" && (
                <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div className="text-[11px] text-slate-600 font-medium">
                    Pilih mata pelajaran (mapel) yang melihat event ini ({targetClassIds.length} dipilih):
                  </div>
                  {availableClasses.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada mapel terdaftar.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {availableClasses.map((cls) => {
                        const selected = targetClassIds.includes(cls.id);
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() => toggleClassId(cls.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition flex items-center gap-1.5 cursor-pointer ${
                              selected
                                ? "bg-slate-900 text-white border-slate-900"
                                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                            }`}
                          >
                            {selected && <Check className="w-3 h-3" />}
                            <span>{cls.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {targetType === "kelas" && (
                <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div className="text-[11px] text-slate-600 font-medium">
                    Pilih Jurusan (TKR / TSM / DPIB / RPL / ANIMASI / PBS) yang melihat event ini ({targetKelasIds.length} dipilih):
                  </div>
                  {availableKelas.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada jurusan terdaftar.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {availableKelas.map((kls) => {
                        const selected = targetKelasIds.includes(kls.id);
                        return (
                          <button
                            key={kls.id}
                            type="button"
                            onClick={() => toggleKelasId(kls.id)}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                              selected
                                ? "bg-slate-900 text-white border-slate-900"
                                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                            }`}
                          >
                            {selected && <Check className="w-3 h-3" />}
                            <span>{kls.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {targetType === "student" && (
                <div className="space-y-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  {targetStudentIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {targetStudentIds.map((sid, idx) => {
                        const st = availableStudents.find((s) => s.id === sid);
                        const fallbackName = editingAgenda?.target_student_names?.[idx];
                        const displayName = st?.nama_lengkap || fallbackName || "Siswa terpilih";
                        return (
                          <span
                            key={sid}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-medium"
                          >
                            <span>{displayName}</span>
                            <button
                              type="button"
                              onClick={() => toggleStudentId(sid)}
                              title={`Hapus ${displayName}`}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="relative">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const matches = getMatchedStudentsForDropdown();
                            const q = studentQuery.trim().toLowerCase();
                            const exact =
                              matches.find(
                                (s) =>
                                  s.id.toLowerCase() === q ||
                                  (s.nisn && s.nisn.toLowerCase() === q) ||
                                  s.nama_lengkap.toLowerCase() === q
                              ) || (matches.length === 1 ? matches[0] : undefined);
                            if (exact) {
                              if (!targetStudentIds.includes(exact.id)) {
                                setTargetStudentIds((prev) => [...prev, exact.id]);
                              }
                              setStudentQuery("");
                            }
                          }
                        }}
                        placeholder="Cari nama atau ID siswa..."
                        className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-slate-500"
                      />
                      {studentQuery && (
                        <button
                          type="button"
                          onClick={() => setStudentQuery("")}
                          title="Hapus kata kunci"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {studentQuery.trim().length > 0 && (
                      <div className="mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg max-h-44 overflow-y-auto divide-y divide-slate-100">
                        {(() => {
                          const displayed = getMatchedStudentsForDropdown();

                          if (isSearchingStudents && displayed.length === 0) {
                            return (
                              <div className="py-3 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Mencari siswa...</span>
                              </div>
                            );
                          }

                          if (displayed.length === 0) {
                            return (
                              <div className="py-3 px-3 text-center text-xs text-slate-500">
                                Siswa tidak ditemukan.
                              </div>
                            );
                          }

                          return displayed.map((s) => {
                            const picked = targetStudentIds.includes(s.id);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  toggleStudentId(s.id);
                                  if (!picked) {
                                    setStudentQuery("");
                                  }
                                }}
                                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                                  picked
                                    ? "bg-slate-900 text-white"
                                    : "text-slate-800 hover:bg-slate-100"
                                }`}
                              >
                                <span className="truncate font-medium">
                                  {s.nama_lengkap}
                                </span>
                                {picked && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            );
                          });
                        })()}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 5. Catatan / Deskripsi (Opsional) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan / Keterangan (Opsional)
              </label>
              <textarea
                rows={3}
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                placeholder="Tambahkan keterangan materi, instruksi, atau detail singkat..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500 resize-y"
              />
            </div>
          </div>

          {/* Footer aksi polos */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold shadow-2xs transition cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingAgenda ? "Simpan Perubahan" : "Simpan Jadwal"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ScheduleToCalendarButtonProps {
  defaults: ScheduleAgendaDefaults;
  label?: string;
  className?: string;
  onScheduled?: (agenda: AcademicAgendaItem) => void;
}

/**
 * Tombol reusable "Agendakan" untuk ditempatkan di fitur Tugas, Ujian/Ulangan, dan Rilis Materi.
 */
export function ScheduleToCalendarButton({
  defaults,
  label = "Agendakan",
  className = "",
  onScheduled,
}: ScheduleToCalendarButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [justScheduled, setJustScheduled] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen(true);
        }}
        title="Masukkan jadwal ini ke Kalender Akademik siswa"
        className={
          className ||
          `inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
            justScheduled
              ? "bg-emerald-50 border-emerald-300 text-emerald-700"
              : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
          }`
        }
      >
        {justScheduled ? (
          <>
            <Check className="w-3.5 h-3.5" />
            <span>Diagendakan</span>
          </>
        ) : (
          <>
            <CalendarPlus className="w-3.5 h-3.5 text-[#0B57D0]" />
            <span>{label}</span>
          </>
        )}
      </button>

      <ScheduleAgendaFormModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        defaults={defaults}
        onSaved={(agenda) => {
          setJustScheduled(true);
          setTimeout(() => setJustScheduled(false), 3500);
          onScheduled?.(agenda);
        }}
      />
    </>
  );
}
