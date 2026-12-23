"use client";

import { useState, useEffect, useCallback } from "react";
import {
  GraduationCap,
  Clock,
  Search,
  RefreshCw,
  Edit3,
  X,
  Check,
  Loader2,
  AlertCircle,
  Save,
  CalendarDays,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { parseTingkatFromNamaKelas, tingkatToRoman } from "@/lib/jurusan-kelas-utils";

interface StudentRecord {
  id: string;
  nama_lengkap: string;
  email: string;
  nisn: string;
  nis: string;
  jenis_kelamin: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  no_wa: string;
  jurusan: string;
  tahun_ajaran: string;
  foto_url: string | null;
  poin: number;
  streak: number;
  kelas_id: string;
  nama_kelas: string;
  mapel_count: number;
  completeness: {
    filled: number;
    total: number;
    percent: number;
    missing: string[];
  };
}

interface KelasOption {
  id: string;
  nama_kelas: string;
  tingkat?: number;
  jurusan_kode?: string;
}

interface PresensiSiswaConfig {
  jam_masuk: string;
  jam_terlambat: string;
  jam_tutup: string;
  hari_aktif: string[];
}

const ALL_DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

type SiswaSubTab = "daftar" | "presensi_config";

export default function AdminDataSiswaView() {
  const [activeTab, setActiveTab] = useState<SiswaSubTab>("daftar");
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [kelasOptions, setKelasOptions] = useState<KelasOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTingkat, setSelectedTingkat] = useState<10 | 11 | 12 | "__none__" | null>(null);
  const [kelasFilter, setKelasFilter] = useState("all");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit modal state
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [editTingkat, setEditTingkat] = useState<10 | 11 | 12>(10);
  const [savingStudent, setSavingStudent] = useState(false);

  // Presensi siswa schedule config state
  const [config, setConfig] = useState<PresensiSiswaConfig>({
    jam_masuk: "07:00",
    jam_terlambat: "07:15",
    jam_tutup: "08:00",
    hari_aktif: ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"],
  });
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/siswa", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Gagal memuat data siswa.");
      setStudents(Array.isArray(data.students) ? data.students : []);
      setKelasOptions(Array.isArray(data.availableKelas) ? data.availableKelas : []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat data siswa.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPresensiConfig = useCallback(async () => {
    setLoadingConfig(true);
    try {
      const res = await fetch("/api/admin/presensi-config", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.siswa) {
        setConfig({
          jam_masuk: data.siswa.jam_masuk || "07:00",
          jam_terlambat: data.siswa.jam_terlambat || "07:15",
          jam_tutup: data.siswa.jam_tutup || "08:00",
          hari_aktif: Array.isArray(data.siswa.hari_aktif)
            ? data.siswa.hari_aktif
            : ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"],
        });
      }
    } catch {
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    loadStudents();
    loadPresensiConfig();
  }, [loadStudents, loadPresensiConfig]);

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || savingStudent) return;
    setSavingStudent(true);
    try {
      const res = await fetch("/api/admin/siswa", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingStudent.id,
          nama_lengkap: editingStudent.nama_lengkap,
          nisn: editingStudent.nisn,
          nis: editingStudent.nis,
          jenis_kelamin: editingStudent.jenis_kelamin,
          tempat_lahir: editingStudent.tempat_lahir,
          tanggal_lahir: editingStudent.tanggal_lahir,
          no_wa: editingStudent.no_wa,
          jurusan: editingStudent.jurusan,
          tahun_ajaran: editingStudent.tahun_ajaran,
          kelas_id: editingStudent.kelas_id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Gagal menyimpan data siswa.");
        return;
      }
      showToast(data?.message || "Data siswa berhasil diperbarui.");
      setEditingStudent(null);
      await loadStudents();
    } catch {
      showToast("Terjadi kesalahan jaringan saat menyimpan.");
    } finally {
      setSavingStudent(false);
    }
  };

  const handleToggleDay = (day: string) => {
    setConfig((prev) => {
      const exists = prev.hari_aktif.includes(day);
      if (exists && prev.hari_aktif.length === 1) return prev;
      const next = exists
        ? prev.hari_aktif.filter((d) => d !== day)
        : ALL_DAYS.filter((d) => prev.hari_aktif.includes(d) || d === day);
      return { ...prev, hari_aktif: next };
    });
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingConfig) return;
    setSavingConfig(true);
    try {
      const res = await fetch("/api/admin/presensi-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "siswa",
          ...config,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Gagal menyimpan pengaturan presensi.");
        return;
      }
      showToast(data?.message || "Jadwal presensi siswa berhasil disimpan.");
    } catch {
      showToast("Gagal terhubung ke server.");
    } finally {
      setSavingConfig(false);
    }
  };

  const getStudentTingkat = (st: StudentRecord): number | null => {
    if (!st.kelas_id && !st.nama_kelas) return null;
    const foundK = kelasOptions.find((k) => k.id === st.kelas_id);
    if (foundK?.tingkat) return Number(foundK.tingkat);
    return parseTingkatFromNamaKelas(st.nama_kelas);
  };

  const filteredStudents = students.filter((st) => {
    if (selectedTingkat === "__none__") {
      if (st.kelas_id) return false;
    } else if (selectedTingkat !== null) {
      if (getStudentTingkat(st) !== selectedTingkat) return false;
    }
    if (kelasFilter === "__none__" && st.kelas_id) return false;
    if (kelasFilter !== "all" && kelasFilter !== "__none__" && st.kelas_id !== kelasFilter) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      st.nama_lengkap.toLowerCase().includes(q) ||
      st.nisn.toLowerCase().includes(q) ||
      st.nis.toLowerCase().includes(q) ||
      st.email.toLowerCase().includes(q)
    );
  });

  const kelasOptionsInTingkat =
    selectedTingkat === 10 || selectedTingkat === 11 || selectedTingkat === 12
      ? kelasOptions.filter(
          (k) =>
            Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)) ===
            selectedTingkat
        )
      : kelasOptions;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-semibold">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header + Tombol Sub-Fungsi Data Siswa */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Management Data
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
              Data Siswa
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola data induk siswa sekolah serta jadwalkan aturan presensi harian siswa.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              loadStudents();
              loadPresensiConfig();
            }}
            disabled={loading || loadingConfig}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0B57D0]" : ""}`} />
            <span>Muat Ulang</span>
          </button>
        </div>

        {/* Tombol Navigasi Internal Data Siswa */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab("daftar")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              activeTab === "daftar"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>Daftar &amp; Biodata Siswa ({students.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("presensi_config")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              activeTab === "presensi_config"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Pengaturan Presensi Siswa</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: DAFTAR & BIODATA SISWA (DIPISAH 3 TINGKAT: X, XI, XII) */}
      {activeTab === "daftar" &&
        (selectedTingkat === null ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {(
                [
                  {
                    tingkat: 10 as const,
                    roman: "X",
                    label: "Siswa Kelas X",
                    subtitle: "Tingkat 10 (Fase E)",
                    borderClass: "border-blue-200 hover:border-blue-400",
                    bgClass: "bg-blue-50/70",
                    badgeClass: "bg-blue-600 text-white",
                    btnClass: "bg-blue-600 hover:bg-blue-700 text-white",
                  },
                  {
                    tingkat: 11 as const,
                    roman: "XI",
                    label: "Siswa Kelas XI",
                    subtitle: "Tingkat 11 (Fase F)",
                    borderClass: "border-purple-200 hover:border-purple-400",
                    bgClass: "bg-purple-50/70",
                    badgeClass: "bg-purple-600 text-white",
                    btnClass: "bg-purple-600 hover:bg-purple-700 text-white",
                  },
                  {
                    tingkat: 12 as const,
                    roman: "XII",
                    label: "Siswa Kelas XII",
                    subtitle: "Tingkat 12 (Fase F)",
                    borderClass: "border-emerald-200 hover:border-emerald-400",
                    bgClass: "bg-emerald-50/70",
                    badgeClass: "bg-emerald-600 text-white",
                    btnClass: "bg-emerald-600 hover:bg-emerald-700 text-white",
                  },
                ]
              ).map((t) => {
                const tStudents = students.filter(
                  (st) => getStudentTingkat(st) === t.tingkat
                );
                const tKelasCount = kelasOptions.filter(
                  (k) =>
                    Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)) ===
                    t.tingkat
                ).length;

                return (
                  <div
                    key={t.tingkat}
                    className={`rounded-3xl border bg-white overflow-hidden shadow-2xs hover:shadow-md transition flex flex-col justify-between ${t.borderClass}`}
                  >
                    <div className={`p-5 border-b border-slate-100 ${t.bgClass}`}>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-black ${t.badgeClass}`}
                      >
                        Tingkat {t.roman}
                      </span>
                      <h2 className="text-lg font-black text-slate-900 mt-3">
                        {t.label}
                      </h2>
                      <p className="text-xs text-slate-600 font-medium">
                        {t.subtitle}
                      </p>
                    </div>

                    <div className="p-5 space-y-4">
                      <div className="grid grid-cols-2 gap-2.5 text-center">
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                          <div className="text-lg font-black text-slate-900">
                            {tStudents.length}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500">
                            Total Siswa
                          </div>
                        </div>
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                          <div className="text-lg font-black text-slate-900">
                            {tKelasCount}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500">
                            Rombel Aktif
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTingkat(t.tingkat);
                          setKelasFilter("all");
                        }}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition shadow-xs cursor-pointer ${t.btnClass}`}
                      >
                        <span>Buka Data Siswa Kelas {t.roman}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {students.filter((st) => !st.kelas_id).length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-amber-900">
                  Ada {students.filter((st) => !st.kelas_id).length} siswa yang belum masuk ke kelas manapun.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTingkat("__none__");
                    setKelasFilter("all");
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  Lihat Siswa Belum Punya Kelas
                </button>
              </div>
            )}
          </div>
        ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="p-4 sm:px-6 border-b border-slate-100 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTingkat(null);
                    setKelasFilter("all");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Semua Tingkat</span>
                </button>
                {([10, 11, 12] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setSelectedTingkat(t);
                      setKelasFilter("all");
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      selectedTingkat === t
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Kelas {tingkatToRoman(t)}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NISN, atau NIS..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-slate-400"
                />
              </div>
            </div>

            {selectedTingkat !== "__none__" && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={kelasFilter}
                  onChange={(e) => setKelasFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-slate-400 cursor-pointer"
                >
                  <option value="all">
                    Semua Jurusan Kelas {tingkatToRoman(selectedTingkat)} ({filteredStudents.length})
                  </option>
                  {kelasOptionsInTingkat.map((k) => {
                    const cleanJurusan = k.nama_kelas.replace(/^(X|XI|XII|10|11|12)\s+/i, "").trim() || k.nama_kelas;
                    return (
                      <option key={k.id} value={k.id}>
                        {cleanJurusan}
                      </option>
                    );
                  })}
                </select>
                <span className="text-xs text-slate-500">
                  Menampilkan {filteredStudents.length} siswa
                </span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B57D0] mx-auto" />
              <p className="text-xs text-slate-500">Memuat data siswa dari database...</p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Tidak ada data siswa yang cocok dengan filter saat ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Siswa</th>
                    <th className="py-3 px-4">NISN / NIS</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Jurusan</th>
                    <th className="py-3 px-4">No. WA</th>
                    <th className="py-3 px-4">Kelengkapan</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredStudents.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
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
                            <div className="font-semibold text-slate-900 truncate">
                              {st.nama_lengkap}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {st.email || "-"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        <div>{st.nisn || "-"}</div>
                        {st.nis && <div className="text-[10px] text-slate-400">NIS: {st.nis}</div>}
                      </td>
                      <td className="py-3.5 px-4">
                        {st.nama_kelas ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 font-bold text-[11px]">
                            Kelas {tingkatToRoman(parseTingkatFromNamaKelas(st.nama_kelas))}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {st.nama_kelas ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-semibold text-[11px]">
                            {st.nama_kelas.replace(/^(X|XI|XII|10|11|12)\s+/i, "").trim() || st.jurusan || st.nama_kelas}
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold text-[11px]">
                            Belum diatur
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {st.no_wa || "-"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            st.completeness.percent === 100
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {st.completeness.filled}/{st.completeness.total} ({st.completeness.percent}%)
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const matchedOpt = kelasOptions.find((k) => k.id === st.kelas_id);
                            const t =
                              matchedOpt?.tingkat ||
                              (st.nama_kelas ? parseTingkatFromNamaKelas(st.nama_kelas) : 10);
                            setEditTingkat(
                              (t === 11 ? 11 : t === 12 ? 12 : 10) as 10 | 11 | 12
                            );
                            setEditingStudent({ ...st });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Detail / Edit</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        ))}

      {/* TAB 2: PENGATURAN PRESENSI SISWA (PENJADWALAN JAM & HARI AKTIF) */}
      {activeTab === "presensi_config" && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-6 max-w-3xl"
        >
          <div className="space-y-1 pb-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-slate-500" />
              <span>Jadwal &amp; Batas Jam Presensi Harian Siswa</span>
            </h2>
            <p className="text-xs text-slate-500">
              Atur waktu buka presensi mandiri siswa, toleransi keterlambatan, batas tutup presensi, serta hari aktif presensi sekolah. Perubahan langsung tersinkronisasi ke aplikasi siswa dan Dashboard.
            </p>
          </div>

          {loadingConfig ? (
            <div className="py-8 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B57D0] mx-auto" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Jam Masuk Resmi
                  </label>
                  <input
                    type="time"
                    value={config.jam_masuk}
                    onChange={(e) => setConfig((prev) => ({ ...prev, jam_masuk: e.target.value }))}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                  <p className="text-[11px] text-slate-500">
                    Presensi tepat waktu sampai jam ini.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Batas Toleransi Terlambat
                  </label>
                  <input
                    type="time"
                    value={config.jam_terlambat}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, jam_terlambat: e.target.value }))
                    }
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                  <p className="text-[11px] text-slate-500">
                    Absen lewat jam ini ditandai terlambat masuk.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Jam Tutup Presensi Mandiri
                  </label>
                  <input
                    type="time"
                    value={config.jam_tutup}
                    onChange={(e) => setConfig((prev) => ({ ...prev, jam_tutup: e.target.value }))}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                  <p className="text-[11px] text-slate-500">
                    Presensi mandiri siswa dikunci otomatis.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Hari Aktif Presensi Siswa
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_DAYS.map((day) => {
                    const selected = config.hari_aktif.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleToggleDay(day)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          selected
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  {savingConfig ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>Simpan Pengaturan Presensi</span>
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* MODAL EDIT & PINDAH KELAS SISWA */}
      {editingStudent && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingStudent(null)}
        >
          <form
            onSubmit={handleSaveStudent}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Detail &amp; Edit Data Siswa
                </h3>
                <p className="text-[11px] text-slate-500">
                  {editingStudent.email || "Akun siswa terdaftar"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[70vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingStudent.nama_lengkap}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, nama_lengkap: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NISN</label>
                  <input
                    type="text"
                    value={editingStudent.nisn}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, nisn: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIS</label>
                  <input
                    type="text"
                    value={editingStudent.nis}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, nis: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tingkat Kelas
                  </label>
                  <select
                    value={editTingkat}
                    onChange={(e) => {
                      const nextTingkat = Number(e.target.value) as 10 | 11 | 12;
                      setEditTingkat(nextTingkat);
                      const currentStillValid = kelasOptions.some(
                        (k) =>
                          k.id === editingStudent.kelas_id &&
                          Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)) ===
                            nextTingkat
                      );
                      if (!currentStillValid) {
                        setEditingStudent({ ...editingStudent, kelas_id: "" });
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-slate-600 cursor-pointer"
                  >
                    <option value={10}>Kelas X</option>
                    <option value={11}>Kelas XI</option>
                    <option value={12}>Kelas XII</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jurusan / Rombel (Kelas {tingkatToRoman(editTingkat)})
                  </label>
                  <select
                    value={editingStudent.kelas_id}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, kelas_id: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-slate-600 cursor-pointer"
                  >
                    <option value="">-- Pilih Jurusan --</option>
                    {kelasOptions
                      .filter(
                        (k) =>
                          Number(k.tingkat || parseTingkatFromNamaKelas(k.nama_kelas)) ===
                          editTingkat
                      )
                      .map((k) => {
                        const cleanJurusan =
                          k.nama_kelas.replace(/^(X|XI|XII|10|11|12)\s+/i, "").trim() ||
                          k.nama_kelas;
                        return (
                          <option key={k.id} value={k.id}>
                            {cleanJurusan}
                          </option>
                        );
                      })}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jenis Kelamin
                  </label>
                  <select
                    value={editingStudent.jenis_kelamin}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, jenis_kelamin: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-slate-600"
                  >
                    <option value="">-- Pilih --</option>
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. WA</label>
                  <input
                    type="text"
                    value={editingStudent.no_wa}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, no_wa: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tahun Ajaran
                  </label>
                  <input
                    type="text"
                    value={editingStudent.tahun_ajaran}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, tahun_ajaran: e.target.value })
                    }
                    placeholder="2026/2027"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tempat Lahir
                  </label>
                  <input
                    type="text"
                    value={editingStudent.tempat_lahir}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, tempat_lahir: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Lahir
                  </label>
                  <input
                    type="date"
                    value={editingStudent.tanggal_lahir}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, tanggal_lahir: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:border-slate-600"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingStudent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
