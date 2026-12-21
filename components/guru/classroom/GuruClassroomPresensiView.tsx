"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRealtimeDashboard } from "@/hooks/useRealtimeDashboard";
import {
  ArrowLeft,
  Users,
  Clock,
  Search,
  RefreshCw,
  Check,
  AlertCircle,
  Loader2,
  CalendarCheck,
  ChevronDown,
  Info,
} from "lucide-react";

type UiStatus = "hadir" | "izin" | "sakit" | "alpha" | "belum_absen";
type EditableStatus = Exclude<UiStatus, "belum_absen">;

interface TeacherClassOption {
  id: string;
  nama_kelas: string;
  accessReason?:
    | "wali_kelas"
    | "jadwal_hari_ini"
    | "wali_dan_jadwal_hari_ini"
    | "admin_sekolah";
  todayDayName?: string;
  todaySchedules?: Array<{
    mata_pelajaran: string;
    jam_mulai: string;
    jam_selesai: string;
    ruangan: string;
  }>;
}

interface StudentPresensiRow {
  id: string | null;
  siswa_id: string;
  nama_lengkap: string;
  nisn: string;
  foto_url: string | null;
  kelas_id: string;
  nama_kelas: string;
  tanggal: string;
  waktu_masuk: string | null;
  status: UiStatus;
  raw_status: string;
  diperbarui_oleh_nama?: string | null;
  is_terlambat?: boolean;
}

interface GuruClassroomPresensiViewProps {
  onBackToTeaching: () => void;
}

const STATUS_OPTIONS: Array<{
  key: EditableStatus;
  label: string;
  activeClass: string;
}> = [
  {
    key: "hadir",
    label: "Hadir",
    activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
  },
  {
    key: "izin",
    label: "Izin",
    activeClass: "bg-blue-600 text-white border-blue-600 shadow-xs",
  },
  {
    key: "sakit",
    label: "Sakit",
    activeClass: "bg-amber-500 text-white border-amber-500 shadow-xs",
  },
  {
    key: "alpha",
    label: "Alpha",
    activeClass: "bg-rose-600 text-white border-rose-600 shadow-xs",
  },
];

export default function GuruClassroomPresensiView({
  onBackToTeaching,
}: GuruClassroomPresensiViewProps) {
  const { broadcastEvent } = useRealtimeDashboard();
  const [classes, setClasses] = useState<TeacherClassOption[]>([]);
  const [selectedKelasId, setSelectedKelasId] = useState<string>("");
  const [students, setStudents] = useState<StudentPresensiRow[]>([]);
  const [tanggalHariIni, setTanggalHariIni] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const fetchPresensi = useCallback(async (kelasId?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const url = kelasId
        ? `/api/guru/presensi?kelasId=${encodeURIComponent(kelasId)}`
        : "/api/guru/presensi";
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data presensi hari ini.");
      }

      setClasses(Array.isArray(data.classes) ? data.classes : []);
      setSelectedKelasId(data.selectedKelasId || "");
      setStudents(Array.isArray(data.presensi) ? data.presensi : []);
      if (data.tanggal) {
        setTanggalHariIni(data.tanggal);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat data presensi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPresensi();
  }, [fetchPresensi]);

  const handleKelasChange = (newKelasId: string) => {
    setSelectedKelasId(newKelasId);
    fetchPresensi(newKelasId);
  };

  const handleUpdateStatus = async (
    student: StudentPresensiRow,
    newStatus: EditableStatus
  ) => {
    if (!selectedKelasId || savingStudentId) return;
    if (student.status === newStatus && !student.is_terlambat) return;

    const previousStudents = students;
    setSavingStudentId(student.siswa_id);

    // Optimistic update agar responsif di perangkat guru
    setStudents((prev) =>
      prev.map((row) =>
        row.siswa_id === student.siswa_id
          ? {
              ...row,
              status: newStatus,
              raw_status:
                newStatus === "hadir"
                  ? "Hadir"
                  : newStatus === "izin"
                  ? "Izin"
                  : newStatus === "sakit"
                  ? "Sakit"
                  : "Alpha",
              is_terlambat: false,
            }
          : row
      )
    );

    try {
      const res = await fetch("/api/guru/presensi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelasId: selectedKelasId,
          siswaId: student.siswa_id,
          status: newStatus,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui status presensi.");
      }

      const updatedRec = Array.isArray(data.records)
        ? data.records.find((r: any) => r.siswa_id === student.siswa_id)
        : null;

      if (updatedRec) {
        setStudents((prev) =>
          prev.map((row) =>
            row.siswa_id === student.siswa_id
              ? {
                  ...row,
                  id: updatedRec.id ?? row.id,
                  status: updatedRec.status,
                  raw_status: updatedRec.raw_status,
                  waktu_masuk: updatedRec.waktu_masuk ?? row.waktu_masuk,
                  diperbarui_oleh_nama:
                    updatedRec.diperbarui_oleh_nama ?? row.diperbarui_oleh_nama,
                  is_terlambat: false,
                }
              : row
          )
        );

        broadcastEvent("ATTENDANCE_VERIFIED", {
          siswa_id: student.siswa_id,
          status: updatedRec.raw_status,
        });
      }

      const statusLabel =
        STATUS_OPTIONS.find((opt) => opt.key === newStatus)?.label || newStatus;
      showToast(`${student.nama_lengkap} ditandai ${statusLabel}`);
    } catch (err: any) {
      setStudents(previousStudents);
      showToast(err?.message || "Gagal menyimpan perubahan status.");
    } finally {
      setSavingStudentId(null);
    }
  };

  const selectedKelasObj = classes.find((c) => c.id === selectedKelasId);

  const filteredStudents = students.filter((st) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return st.nama_lengkap.toLowerCase().includes(q);
  });

  const todayFormatted = tanggalHariIni
    ? new Date(`${tanggalHariIni}T00:00:00+07:00`).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      })
    : new Date().toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      });

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#041E49] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-blue-400/30 animate-in slide-in-from-bottom duration-150">
          <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </div>
          <span className="text-xs sm:text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToTeaching}
            className="w-10 h-10 rounded-full hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0"
            title="Kembali ke Teaching"
            aria-label="Kembali ke Teaching"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Atur Presensi Siswa
              </h1>
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>{todayFormatted}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Atur status kehadiran siswa khusus untuk hari ini (Hadir, Izin, Sakit, atau Alpha).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchPresensi(selectedKelasId || undefined)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-blue-600" : ""}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Informasi Pengaturan Presensi Hari Ini */}
      <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700">
        <div className="flex items-start sm:items-center gap-2.5">
          <Info className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Pengaturan presensi ini <strong>hanya berlaku untuk hari ini ({todayFormatted})</strong>. Untuk melihat rekap presensi harian atau mengunduh data, gunakan menu{" "}
            <Link href="/guru/rekapan" className="font-semibold text-[#0B57D0] underline underline-offset-2 hover:text-blue-800">
              Rekapan
            </Link>{" "}
            di sidebar.
          </span>
        </div>
      </div>

      {/* Kontainer Utama: Dropdown Kelas + Tabel Daftar Siswa & Status Presensi */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-4 sm:p-6 space-y-4">
        {/* Toolbar di atas tabel: Dropdown Daftar Kelas (kiri) + Pencarian (kanan) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <label htmlFor="presensi-kelas-select" className="sr-only">
                Pilih Kelas yang Diampu
              </label>
              <select
                id="presensi-kelas-select"
                value={selectedKelasId}
                onChange={(e) => handleKelasChange(e.target.value)}
                disabled={loading || classes.length === 0}
                className="appearance-none pl-4 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-blue-500 text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer disabled:opacity-50"
              >
                {classes.length === 0 ? (
                  <option value="">Tidak ada jurusan yang diampu</option>
                ) : (
                  classes.map((kls) => (
                    <option key={kls.id} value={kls.id}>
                      Jurusan {kls.nama_kelas}
                    </option>
                  ))
                )}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>

            {selectedKelasObj && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {students.length} siswa terdaftar di Jurusan {selectedKelasObj.nama_kelas}
                </span>
                {(selectedKelasObj.accessReason === "wali_kelas" ||
                  selectedKelasObj.accessReason === "wali_dan_jadwal_hari_ini") && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Wali Kelas
                  </span>
                )}
                {(selectedKelasObj.accessReason === "jadwal_hari_ini" ||
                  selectedKelasObj.accessReason === "wali_dan_jadwal_hari_ini") && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {selectedKelasObj.todaySchedules &&
                    selectedKelasObj.todaySchedules.length > 0
                      ? `Guru Mapel Hari Ini: ${selectedKelasObj.todaySchedules
                          .map(
                            (s) =>
                              `${s.mata_pelajaran} (${s.jam_mulai}–${s.jam_selesai})`
                          )
                          .join(", ")}`
                      : "Jadwal Mengajar Hari Ini"}
                  </span>
                )}
              </div>
            )}
          </div>

          {classes.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa..."
                className="w-full pl-9 pr-4 py-2 text-xs font-medium rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 bg-slate-50/50"
              />
            </div>
          )}
        </div>

        {/* Error State */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="py-12 text-center space-y-2.5">
            <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
            <p className="text-xs font-bold text-slate-600">
              Memuat daftar presensi hari ini...
            </p>
          </div>
        ) : classes.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700">
              Belum Ada Kelas untuk Diatur Hari Ini
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Hanya Wali Kelas atau guru yang terjadwal mengajar di kelas tersebut pada hari ini yang dapat mengubah status presensi.
            </p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700">
              {students.length === 0
                ? `Belum Ada Siswa di Kelas ${selectedKelasObj?.nama_kelas || ""}`
                : "Tidak Ada Siswa yang Sesuai Pencarian"}
            </h3>
            <p className="text-xs text-slate-500">
              {students.length === 0
                ? "Siswa yang bergabung ke kelas ini akan muncul secara otomatis."
                : "Coba ubah kata kunci pencarian nama siswa."}
            </p>
          </div>
        ) : (
          /* Tabel Daftar Siswa & Status Presensi */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3 w-12">No</th>
                  <th className="py-3 px-3">Siswa</th>
                  <th className="py-3 px-3">Status Hari Ini</th>
                  <th className="py-3 px-3 text-right">Ubah Status Presensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st, idx) => {
                  const isRowSaving = savingStudentId === st.siswa_id;
                  return (
                    <tr
                      key={st.siswa_id}
                      className="hover:bg-slate-50/80 transition"
                    >
                      <td className="py-3.5 px-3 text-xs font-mono font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-9 h-9 rounded-full bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                            {st.foto_url ? (
                              <img
                                src={st.foto_url}
                                alt={st.nama_lengkap}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              st.nama_lengkap.substring(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                              {st.nama_lengkap}
                            </div>
                            {st.is_terlambat && (
                              <div className="text-[11px] text-amber-700 font-semibold flex items-center gap-1 mt-0.5">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>Terlambat masuk</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="space-y-1">
                          <div>
                            {st.status === "belum_absen" ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                Belum Absen
                              </span>
                            ) : st.status === "hadir" ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Hadir {st.waktu_masuk ? `• ${st.waktu_masuk}` : ""}
                              </span>
                            ) : st.status === "izin" ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                Izin
                              </span>
                            ) : st.status === "sakit" ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                Sakit
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Alpha
                              </span>
                            )}
                          </div>
                          {st.diperbarui_oleh_nama && (
                            <div className="text-[10px] text-slate-500 font-medium">
                              Diperbarui: {st.diperbarui_oleh_nama}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap sm:flex-nowrap">
                          {isRowSaving && (
                            <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin mr-1 shrink-0" />
                          )}
                          {STATUS_OPTIONS.map((opt) => {
                            const isActive = st.status === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={isRowSaving}
                                onClick={() => handleUpdateStatus(st, opt.key)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                                  isActive
                                    ? opt.activeClass
                                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                                }`}
                              >
                                {opt.label}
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
  );
}
