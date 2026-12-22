"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Users,
  ClipboardCheck,
  Search,
  RefreshCw,
  Edit3,
  X,
  Check,
  Loader2,
  AlertCircle,
  Save,
  Clock,
} from "lucide-react";

interface AvailableJurusanOption {
  id: string;
  kode: string;
  nama_lengkap: string;
}

interface PenugasanAjarItem {
  id?: string;
  mapel: string;
  tingkat: number;
  jurusan_id: string | null;
  jurusan_kode: string;
}

interface AvailableKelasOption {
  id: string;
  nama_kelas: string;
  tingkat?: number;
  jurusan_kode?: string;
  wali_kelas_id: string | null;
  wali_kelas_nama: string | null;
}

interface TeacherRecord {
  id: string;
  nama_lengkap: string;
  email: string;
  nip_nisn: string;
  no_wa: string;
  jenis_kelamin: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  foto_url: string | null;
  sekolah_nama: string;
  wali_kelas: string[];
  wali_kelas_ids: string[];
  assigned_kelas: string[];
  mapel_list: string[];
  penugasan_ajar?: PenugasanAjarItem[];
  completeness: {
    filled: number;
    total: number;
    percent: number;
    missing: string[];
  };
}

interface StaffAttendanceRecord {
  pegawai_id: string;
  nama_lengkap: string;
  email: string;
  jabatan: string;
  peran: string;
  nip: string;
  foto_url: string | null;
  status: string;
  waktu_masuk: string | null;
  catatan: string;
}

interface PegawaiScheduleConfig {
  jam_masuk: string;
  jam_terlambat: string;
  jam_pulang: string;
  hari_aktif: string[];
}

const ALL_DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const STAFF_STATUSES = ["Hadir", "Terlambat", "Izin", "Sakit", "Dinas Luar", "Alpha"];

type GuruSubTab = "kelengkapan" | "absensi";

function getTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function AdminDataGuruView() {
  const [activeTab, setActiveTab] = useState<GuruSubTab>("kelengkapan");
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [availableKelas, setAvailableKelas] = useState<AvailableKelasOption[]>([]);
  const [availableJurusan, setAvailableJurusan] = useState<AvailableJurusanOption[]>([]);
  const [newAssignMapel, setNewAssignMapel] = useState("");
  const [newAssignTingkat, setNewAssignTingkat] = useState<10 | 11 | 12>(10);
  const [newAssignJurusanId, setNewAssignJurusanId] = useState("");
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [completenessFilter, setCompletenessFilter] = useState<"all" | "complete" | "incomplete">("all");
  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [editModalTab, setEditModalTab] = useState<"biodata" | "wali" | "penugasan">("biodata");
  const [editWaliTingkat, setEditWaliTingkat] = useState<10 | 11 | 12>(10);
  const [savingTeacher, setSavingTeacher] = useState(false);

  // Absensi Guru & Staf state
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIso());
  const [staffRecords, setStaffRecords] = useState<StaffAttendanceRecord[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [savingStaffId, setSavingStaffId] = useState<string | null>(null);
  const [staffSearch, setStaffSearch] = useState("");
  const [staffRoleFilter, setStaffRoleFilter] = useState<"all" | "guru" | "admin_sekolah">("all");

  // Schedule config for guru & staf
  const [pegawaiConfig, setPegawaiConfig] = useState<PegawaiScheduleConfig>({
    jam_masuk: "07:00",
    jam_terlambat: "07:15",
    jam_pulang: "15:00",
    hari_aktif: ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"],
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [showSchedulePanel, setShowSchedulePanel] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadTeachers = useCallback(async () => {
    setLoadingTeachers(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/guru", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Gagal memuat data guru.");
      setTeachers(Array.isArray(data.teachers) ? data.teachers : []);
      setAvailableKelas(Array.isArray(data.availableKelas) ? data.availableKelas : []);
      setAvailableJurusan(Array.isArray(data.availableJurusan) ? data.availableJurusan : []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat data guru.");
    } finally {
      setLoadingTeachers(false);
    }
  }, []);

  const loadStaffAttendance = useCallback(async (tanggal: string) => {
    setLoadingStaff(true);
    try {
      const res = await fetch(
        `/api/admin/absensi-pegawai?tanggal=${encodeURIComponent(tanggal)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.records)) {
        setStaffRecords(data.records);
      }
    } catch {
    } finally {
      setLoadingStaff(false);
    }
  }, []);

  const loadPegawaiConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/presensi-config", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.pegawai) {
        setPegawaiConfig({
          jam_masuk: data.pegawai.jam_masuk || "07:00",
          jam_terlambat: data.pegawai.jam_terlambat || "07:15",
          jam_pulang: data.pegawai.jam_pulang || "15:00",
          hari_aktif: Array.isArray(data.pegawai.hari_aktif)
            ? data.pegawai.hari_aktif
            : ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"],
        });
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadTeachers();
    loadPegawaiConfig();
  }, [loadTeachers, loadPegawaiConfig]);

  useEffect(() => {
    loadStaffAttendance(selectedDate);
  }, [selectedDate, loadStaffAttendance]);

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacher || savingTeacher) return;
    setSavingTeacher(true);
    try {
      const res = await fetch("/api/admin/guru", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingTeacher.id,
          nama_lengkap: editingTeacher.nama_lengkap,
          nip_nisn: editingTeacher.nip_nisn,
          no_wa: editingTeacher.no_wa,
          jenis_kelamin: editingTeacher.jenis_kelamin,
          tempat_lahir: editingTeacher.tempat_lahir,
          tanggal_lahir: editingTeacher.tanggal_lahir,
          wali_kelas_ids: editingTeacher.wali_kelas_ids || [],
          penugasan_ajar: editingTeacher.penugasan_ajar || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Gagal menyimpan data guru.");
        return;
      }
      showToast(data?.message || "Kelengkapan data guru diperbarui.");
      setEditingTeacher(null);
      await loadTeachers();
    } catch {
      showToast("Terjadi kesalahan jaringan.");
    } finally {
      setSavingTeacher(false);
    }
  };

  const handleUpdateStaffStatus = async (staff: StaffAttendanceRecord, status: string) => {
    if (savingStaffId) return;
    setSavingStaffId(staff.pegawai_id);
    const prev = staffRecords;
    setStaffRecords((list) =>
      list.map((r) => (r.pegawai_id === staff.pegawai_id ? { ...r, status } : r))
    );
    try {
      const res = await fetch("/api/admin/absensi-pegawai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pegawaiId: staff.pegawai_id,
          tanggal: selectedDate,
          status,
          catatan: staff.catatan || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Gagal memperbarui absensi.");
      if (data.record) {
        setStaffRecords((list) =>
          list.map((r) =>
            r.pegawai_id === staff.pegawai_id
              ? {
                  ...r,
                  status: data.record.status,
                  waktu_masuk: data.record.waktu_masuk,
                }
              : r
          )
        );
      }
      showToast(`${staff.nama_lengkap} ditandai ${status}.`);
    } catch (err: any) {
      setStaffRecords(prev);
      showToast(err?.message || "Gagal menyimpan absensi pegawai.");
    } finally {
      setSavingStaffId(null);
    }
  };

  const handleSavePegawaiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingConfig) return;
    setSavingConfig(true);
    try {
      const res = await fetch("/api/admin/presensi-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "pegawai",
          ...pegawaiConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Gagal menyimpan pengaturan absensi pegawai.");
        return;
      }
      showToast(data?.message || "Jadwal absensi guru & staf disimpan.");
    } catch {
      showToast("Gagal terhubung ke server.");
    } finally {
      setSavingConfig(false);
    }
  };

  const filteredTeachers = teachers.filter((t) => {
    if (completenessFilter === "complete" && t.completeness.percent < 100) return false;
    if (completenessFilter === "incomplete" && t.completeness.percent === 100) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      t.nama_lengkap.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q) ||
      t.nip_nisn.toLowerCase().includes(q)
    );
  });

  const filteredStaff = staffRecords.filter((s) => {
    if (staffRoleFilter !== "all" && s.peran !== staffRoleFilter) return false;
    const q = staffSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.nama_lengkap.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.jabatan.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-semibold">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header + Tombol Internal Data Guru */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Management Data
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
              Data Guru &amp; Staf
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau kelengkapan biodata guru serta kelola jadwal &amp; cek absensi harian guru, staf, dan karyawan.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              loadTeachers();
              loadStaffAttendance(selectedDate);
              loadPegawaiConfig();
            }}
            disabled={loadingTeachers || loadingStaff}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingTeachers || loadingStaff ? "animate-spin text-[#0B57D0]" : ""}`}
            />
            <span>Muat Ulang</span>
          </button>
        </div>

        {/* 2 Tombol Fungsi Internal Data Guru */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab("kelengkapan")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              activeTab === "kelengkapan"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Data &amp; Kelengkapan Guru ({teachers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("absensi")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              activeTab === "absensi"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Absensi Guru &amp; Staf</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: DATA & KELENGKAPAN GURU */}
      {activeTab === "kelengkapan" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={completenessFilter}
                onChange={(e) =>
                  setCompletenessFilter(e.target.value as "all" | "complete" | "incomplete")
                }
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none cursor-pointer"
              >
                <option value="all">Semua Guru ({teachers.length})</option>
                <option value="complete">Data Lengkap (100%)</option>
                <option value="incomplete">Belum Lengkap</option>
              </select>
              <span className="text-xs text-slate-500">
                Menampilkan {filteredTeachers.length} guru
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, email, atau NIP..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-400"
              />
            </div>
          </div>

          {loadingTeachers ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B57D0] mx-auto" />
              <p className="text-xs text-slate-500">Memuat data guru dari database...</p>
            </div>
          ) : filteredTeachers.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Tidak ada data guru yang sesuai filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Guru</th>
                    <th className="py-3 px-4">NIP / Kontak</th>
                    <th className="py-3 px-4">Mapel &amp; Perwalian</th>
                    <th className="py-3 px-4">Kelengkapan Data</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredTeachers.map((guru) => (
                    <tr key={guru.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                            {guru.foto_url ? (
                              <img
                                src={guru.foto_url}
                                alt={guru.nama_lengkap}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              guru.nama_lengkap.substring(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {guru.nama_lengkap}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {guru.email || "-"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        <div className="font-mono text-[11px]">{guru.nip_nisn || "NIP belum diisi"}</div>
                        <div className="text-[11px] text-slate-500">{guru.no_wa || "WA belum diisi"}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {guru.wali_kelas.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                              Wali {guru.wali_kelas.join(", ")}
                            </span>
                          )}
                          {guru.mapel_list.length > 0 ? (
                            guru.mapel_list.map((m) => (
                              <span
                                key={m}
                                className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold"
                              >
                                {m}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400">Belum buat mapel</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1 min-w-[150px]">
                          <div className="flex items-center justify-between text-[11px]">
                            <span
                              className={`font-semibold ${
                                guru.completeness.percent === 100
                                  ? "text-emerald-700"
                                  : "text-amber-700"
                              }`}
                            >
                              {guru.completeness.percent === 100
                                ? "Lengkap"
                                : `Kurang ${guru.completeness.missing.length} data`}
                            </span>
                            <span className="text-slate-500 font-semibold">
                              {guru.completeness.percent}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                guru.completeness.percent === 100
                                  ? "bg-emerald-600"
                                  : "bg-amber-500"
                              }`}
                              style={{ width: `${guru.completeness.percent}%` }}
                            />
                          </div>
                          {guru.completeness.missing.length > 0 && (
                            <p className="text-[10px] text-slate-500 truncate max-w-[200px]">
                              Belum ada: {guru.completeness.missing.join(", ")}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditModalTab("biodata");
                            setEditWaliTingkat(10);
                            setNewAssignMapel("");
                            setNewAssignTingkat(10);
                            setNewAssignJurusanId("");
                            setEditingTeacher({ ...guru });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Lengkapi</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ABSENSI GURU, STAF & KARYAWAN */}
      {activeTab === "absensi" && (
        <div className="space-y-4">
          {/* Panel Setting Jadwal Absensi Guru & Staf (Collapsible) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                <div>
                  <span className="font-bold text-slate-900">
                    Aturan Jam Kerja Guru &amp; Staf:
                  </span>{" "}
                  <span className="text-slate-600">
                    Masuk <strong>{pegawaiConfig.jam_masuk}</strong> • Batas Terlambat{" "}
                    <strong>{pegawaiConfig.jam_terlambat}</strong> • Pulang{" "}
                    <strong>{pegawaiConfig.jam_pulang}</strong> ({pegawaiConfig.hari_aktif.join(", ")})
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSchedulePanel((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer self-start sm:self-auto"
              >
                {showSchedulePanel ? "Tutup Pengaturan Jam" : "Atur Jam Absensi Pegawai"}
              </button>
            </div>

            {showSchedulePanel && (
              <form
                onSubmit={handleSavePegawaiConfig}
                className="px-5 pb-5 pt-4 border-t border-slate-100 space-y-4 bg-slate-50/40"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jam Masuk
                    </label>
                    <input
                      type="time"
                      value={pegawaiConfig.jam_masuk}
                      onChange={(e) =>
                        setPegawaiConfig((prev) => ({ ...prev, jam_masuk: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batas Terlambat
                    </label>
                    <input
                      type="time"
                      value={pegawaiConfig.jam_terlambat}
                      onChange={(e) =>
                        setPegawaiConfig((prev) => ({ ...prev, jam_terlambat: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jam Pulang
                    </label>
                    <input
                      type="time"
                      value={pegawaiConfig.jam_pulang}
                      onChange={(e) =>
                        setPegawaiConfig((prev) => ({ ...prev, jam_pulang: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_DAYS.map((day) => {
                      const active = pegawaiConfig.hari_aktif.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() =>
                            setPegawaiConfig((prev) => {
                              const has = prev.hari_aktif.includes(day);
                              if (has && prev.hari_aktif.length === 1) return prev;
                              return {
                                ...prev,
                                hari_aktif: has
                                  ? prev.hari_aktif.filter((d) => d !== day)
                                  : ALL_DAYS.filter((d) => prev.hari_aktif.includes(d) || d === day),
                              };
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            active
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-600 border-slate-200"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingConfig ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Simpan Jadwal</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Tabel Cek & Atur Absensi Harian Guru, Staf & Karyawan */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 sm:px-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none"
                />
                <select
                  value={staffRoleFilter}
                  onChange={(e) =>
                    setStaffRoleFilter(e.target.value as "all" | "guru" | "admin_sekolah")
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none cursor-pointer"
                >
                  <option value="all">Semua Pegawai ({staffRecords.length})</option>
                  <option value="guru">Guru</option>
                  <option value="admin_sekolah">Admin / Staf</option>
                </select>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="Cari nama guru atau staf..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-400"
                />
              </div>
            </div>

            {loadingStaff ? (
              <div className="py-12 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#0B57D0] mx-auto" />
              </div>
            ) : filteredStaff.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Tidak ada data pegawai yang cocok.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Pegawai</th>
                      <th className="py-3 px-4">Jabatan</th>
                      <th className="py-3 px-4">Status ({selectedDate})</th>
                      <th className="py-3 px-4 text-right">Ubah Status Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredStaff.map((st) => {
                      const isRowSaving = savingStaffId === st.pegawai_id;
                      return (
                        <tr key={st.pegawai_id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">{st.nama_lengkap}</div>
                            <div className="text-[11px] text-slate-500">
                              {st.waktu_masuk ? `Tercatat ${st.waktu_masuk}` : st.email || "-"}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{st.jabatan}</td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                st.status === "Hadir"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : st.status === "Terlambat" || st.status === "Sakit"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : st.status === "Izin" || st.status === "Dinas Luar"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : st.status === "Alpha"
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                              }`}
                            >
                              {st.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1 flex-wrap">
                              {isRowSaving && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B57D0] mr-1" />
                              )}
                              {STAFF_STATUSES.map((opt) => {
                                const active = st.status === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    disabled={isRowSaving}
                                    onClick={() => handleUpdateStaffStatus(st, opt)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer disabled:opacity-50 ${
                                      active
                                        ? "bg-slate-900 text-white border-slate-900"
                                        : "bg-white hover:bg-slate-100 text-slate-700 border-slate-200"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL EDIT KELENGKAPAN, WALI KELAS & PENUGASAN GURU */}
      {editingTeacher && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setEditingTeacher(null)}
        >
          <form
            onSubmit={handleSaveTeacher}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
          >
            {/* 1. FIXED HEADER */}
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#0B57D0] text-white font-black text-sm flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                  {editingTeacher.foto_url ? (
                    <img
                      src={editingTeacher.foto_url}
                      alt={editingTeacher.nama_lengkap}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (editingTeacher.nama_lengkap || "G")
                      .trim()
                      .slice(0, 2)
                      .toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-slate-900 truncate">
                    Kelola Data &amp; Penugasan Guru
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {editingTeacher.nama_lengkap} •{" "}
                    {editingTeacher.email || "Akun guru terdaftar"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 2. MODAL SECTION TABS */}
            <div className="px-6 pt-3 pb-2.5 border-b border-slate-100 bg-white flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditModalTab("biodata")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  editModalTab === "biodata"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                1. Biodata Guru
              </button>
              <button
                type="button"
                onClick={() => setEditModalTab("wali")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  editModalTab === "wali"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                <span>2. Wali Kelas</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    editModalTab === "wali"
                      ? "bg-white/20 text-white"
                      : "bg-white text-slate-700"
                  }`}
                >
                  {(editingTeacher.wali_kelas_ids || []).length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setEditModalTab("penugasan")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  editModalTab === "penugasan"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                <span>3. Penugasan Mengajar</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    editModalTab === "penugasan"
                      ? "bg-white/20 text-white"
                      : "bg-white text-slate-700"
                  }`}
                >
                  {(editingTeacher.penugasan_ajar || []).length}
                </span>
              </button>
            </div>

            {/* 3. SCROLLABLE BODY */}
            <div className="p-6 overflow-y-auto flex-1 text-xs space-y-5">
              {editModalTab === "biodata" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Nama Lengkap <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editingTeacher.nama_lengkap}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          nama_lengkap: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      NIP / Identitas
                    </label>
                    <input
                      type="text"
                      value={editingTeacher.nip_nisn}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          nip_nisn: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      No. WhatsApp
                    </label>
                    <input
                      type="text"
                      value={editingTeacher.no_wa}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          no_wa: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Jenis Kelamin
                    </label>
                    <select
                      value={editingTeacher.jenis_kelamin}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          jenis_kelamin: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 cursor-pointer"
                    >
                      <option value="">-- Pilih Jenis Kelamin --</option>
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Tempat Lahir
                    </label>
                    <input
                      type="text"
                      value={editingTeacher.tempat_lahir}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          tempat_lahir: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Tanggal Lahir
                    </label>
                    <input
                      type="date"
                      value={editingTeacher.tanggal_lahir}
                      onChange={(e) =>
                        setEditingTeacher({
                          ...editingTeacher,
                          tanggal_lahir: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                    />
                  </div>
                </div>
              )}

              {editModalTab === "wali" && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="font-bold text-slate-800">
                      Penetapan Wali Kelas (Tingkat X, XI, XII)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Nama guru ini akan otomatis tampil sebagai Wali Kelas di
                      Informasi Akademik siswa pada kelas yang dipilih.
                    </p>
                  </div>

                  {/* Switcher 3 Tingkat (X / XI / XII) */}
                  <div className="grid grid-cols-3 gap-2">
                    {([10, 11, 12] as const).map((t) => {
                      const roman = t === 12 ? "XII" : t === 11 ? "XI" : "X";
                      const countInT = availableKelas.filter(
                        (k) =>
                          Number(k.tingkat || 10) === t &&
                          (editingTeacher.wali_kelas_ids || []).includes(k.id)
                      ).length;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setEditWaliTingkat(t)}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            editWaliTingkat === t
                              ? "bg-[#0B57D0] text-white border-[#0B57D0] shadow-2xs"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <span>Kelas {roman}</span>
                          {countInT > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                                editWaliTingkat === t
                                  ? "bg-white/20 text-white"
                                  : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {countInT}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Daftar Kelas pada Tingkat Terpilih */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {availableKelas
                      .filter((k) => Number(k.tingkat || 10) === editWaliTingkat)
                      .map((kls) => {
                        const currentIds = editingTeacher.wali_kelas_ids || [];
                        const selected = currentIds.includes(kls.id);
                        const heldByOther =
                          !selected &&
                          Boolean(kls.wali_kelas_id) &&
                          kls.wali_kelas_id !== editingTeacher.id;
                        return (
                          <button
                            key={kls.id}
                            type="button"
                            onClick={() => {
                              const nextIds = selected
                                ? currentIds.filter((x) => x !== kls.id)
                                : [...currentIds, kls.id];
                              setEditingTeacher({
                                ...editingTeacher,
                                wali_kelas_ids: nextIds,
                              });
                            }}
                            title={
                              heldByOther && kls.wali_kelas_nama
                                ? `Saat ini Wali Kelas: ${kls.wali_kelas_nama} (klik untuk alihkan)`
                                : `Jadikan Wali Kelas ${kls.nama_kelas}`
                            }
                            className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                              selected
                                ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                                : heldByOther
                                ? "bg-amber-50/80 text-amber-950 border-amber-200 hover:bg-amber-100/70"
                                : "bg-white text-slate-800 border-slate-200 hover:border-slate-400 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-extrabold text-xs">
                                {kls.nama_kelas}
                              </span>
                              {selected && (
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              )}
                            </div>
                            <span
                              className={`text-[10px] truncate ${
                                selected
                                  ? "text-slate-300"
                                  : heldByOther
                                  ? "text-amber-700 font-semibold"
                                  : "text-slate-400"
                              }`}
                            >
                              {selected
                                ? "Dipilih sebagai Wali"
                                : heldByOther && kls.wali_kelas_nama
                                ? `Wali: ${kls.wali_kelas_nama}`
                                : "Belum ada wali"}
                            </span>
                          </button>
                        );
                      })}
                  </div>

                  {/* Legenda ringkas */}
                  <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
                      Dipilih untuk guru ini
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      Sudah dipegang guru lain
                    </span>
                  </div>
                </div>
              )}

              {editModalTab === "penugasan" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <div>
                      <div className="font-bold text-slate-800">
                        Tambah Penugasan Mengajar
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Menentukan Room Tingkat (X / XI / XII), Mapel, dan
                        Jurusan yang terbuka saat guru meng-upload soal ujian ke
                        Admin.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Nama Mata Pelajaran
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Matematika, Coding, Bahasa Inggris, TKR..."
                          value={newAssignMapel}
                          onChange={(e) => setNewAssignMapel(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Tingkat Kelas
                          </label>
                          <select
                            value={newAssignTingkat}
                            onChange={(e) =>
                              setNewAssignTingkat(
                                Number(e.target.value) as 10 | 11 | 12
                              )
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                          >
                            <option value={10}>Kelas X (10)</option>
                            <option value={11}>Kelas XI (11)</option>
                            <option value={12}>Kelas XII (12)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Jurusan
                          </label>
                          <select
                            value={newAssignJurusanId}
                            onChange={(e) =>
                              setNewAssignJurusanId(e.target.value)
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                          >
                            <option value="">Semua Jurusan</option>
                            {availableJurusan.map((j) => (
                              <option key={j.id} value={j.id}>
                                {j.kode}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const cleanMapel = newAssignMapel.trim();
                            if (!cleanMapel) return;
                            const foundJ = availableJurusan.find(
                              (j) => j.id === newAssignJurusanId
                            );
                            const nextList = [
                              ...(editingTeacher.penugasan_ajar || []),
                              {
                                mapel: cleanMapel,
                                tingkat: newAssignTingkat,
                                jurusan_id: foundJ ? foundJ.id : null,
                                jurusan_kode: foundJ ? foundJ.kode : "",
                              },
                            ];
                            setEditingTeacher({
                              ...editingTeacher,
                              penugasan_ajar: nextList,
                            });
                            setNewAssignMapel("");
                          }}
                          className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap transition cursor-pointer"
                        >
                          + Tambah Penugasan
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Daftar Penugasan Aktif */}
                  <div className="space-y-2">
                    <div className="font-bold text-slate-700">
                      Daftar Penugasan Guru (
                      {(editingTeacher.penugasan_ajar || []).length})
                    </div>
                    {(editingTeacher.penugasan_ajar || []).length === 0 ? (
                      <div className="p-5 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-[11px] text-slate-500">
                        Belum ada penugasan mengajar ditambahkan. Tambahkan
                        mapel &amp; tingkat di atas agar Room Ujian guru ini
                        otomatis terstruktur.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {(editingTeacher.penugasan_ajar || []).map(
                          (item, idx) => {
                            const roman =
                              item.tingkat === 12
                                ? "XII"
                                : item.tingkat === 11
                                ? "XI"
                                : "X";
                            return (
                              <div
                                key={`${item.mapel}-${item.tingkat}-${item.jurusan_kode}-${idx}`}
                                className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="px-2 py-0.5 rounded-lg bg-blue-100 text-blue-800 text-[10px] font-black">
                                    Kelas {roman}
                                  </span>
                                  <span className="font-bold text-slate-900">
                                    {item.mapel}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    • {item.jurusan_kode || "Semua Jurusan"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTeacher({
                                      ...editingTeacher,
                                      penugasan_ajar: (
                                        editingTeacher.penugasan_ajar || []
                                      ).filter((_, i) => i !== idx),
                                    });
                                  }}
                                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                >
                                  Hapus
                                </button>
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 4. FIXED FOOTER */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-[11px] font-semibold text-slate-500">
                {(editingTeacher.wali_kelas_ids || []).length} Wali Kelas •{" "}
                {(editingTeacher.penugasan_ajar || []).length} Penugasan Mapel
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTeacher(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTeacher}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {savingTeacher ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
