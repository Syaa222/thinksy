"use client";

import { useState, useMemo } from "react";
import GuruLayout from "@/components/guru/GuruLayout";
import {
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  RekapanPayload,
  RekapanStudentRow,
  RekapanTabId,
} from "@/lib/rekapan-service";
import { tingkatToRoman } from "@/lib/jurusan-kelas-utils";

interface RekapanClientProps {
  initialData: RekapanPayload;
}

const TAB_CONFIG: Array<{
  id: RekapanTabId;
  label: string;
  shortLabel: string;
  description: string;
  excelLabel: string;
}> = [
  {
    id: "presensi",
    label: "Rekapan Presensi Harian",
    shortLabel: "Presensi Harian",
    description:
      "Rekap kehadiran harian siswa per tanggal beserta ringkasan Hadir, Terlambat, Izin/Sakit, dan Alpa.",
    excelLabel: "Unduh Excel Presensi",
  },
  {
    id: "kuis",
    label: "Rekapan Nilai Kuis",
    shortLabel: "Nilai Kuis",
    description:
      "Daftar nilai kuis per bab yang telah diselesaikan tiap siswa beserta rata-rata kuis.",
    excelLabel: "Unduh Excel Nilai Kuis",
  },
  {
    id: "ulangan",
    label: "Rekapan Nilai Ulangan",
    shortLabel: "Nilai Ulangan",
    description:
      "Daftar nilai ulangan formatif tiap siswa beserta rata-rata dan status ketuntasan KKM.",
    excelLabel: "Unduh Excel Nilai Ulangan",
  },
  {
    id: "ujian",
    label: "Rekapan Nilai Ujian",
    shortLabel: "Nilai Ujian",
    description:
      "Daftar nilai ujian resmi tiap siswa beserta rata-rata akhir dan status ketuntasan KKM.",
    excelLabel: "Unduh Excel Nilai Ujian",
  },
];

function formatShortDate(isoDate: string): string {
  try {
    const [, m, d] = isoDate.split("-");
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    return `${Number(d)} ${months[Number(m) - 1] || m}`;
  } catch {
    return isoDate;
  }
}

export default function RekapanClient({ initialData }: RekapanClientProps) {
  const [data, setData] = useState<RekapanPayload>(initialData);
  const [activeTab, setActiveTab] = useState<RekapanTabId>("presensi");
  const [selectedMonth, setSelectedMonth] = useState<string>(initialData.month);
  const [selectedTingkat, setSelectedTingkat] = useState<"all" | 10 | 11 | 12>("all");
  const [selectedJurusan, setSelectedJurusan] = useState<string>("all");
  const [selectedKelasId, setSelectedKelasId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const fetchRekapan = async (monthParam?: string) => {
    const targetMonth = monthParam || selectedMonth;
    setIsRefreshing(true);
    try {
      const res = await fetch(
        `/api/guru/rekapan?month=${encodeURIComponent(targetMonth)}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.success) {
          setData({
            sekolahNama: json.sekolahNama,
            month: json.month,
            availableClasses: json.availableClasses || [],
            availableJurusan: json.availableJurusan || [],
            availableKelas: json.availableKelas || [],
            attendanceDates: json.attendanceDates || [],
            quizColumns: json.quizColumns || [],
            ulanganColumns: json.ulanganColumns || [],
            ujianColumns: json.ujianColumns || [],
            students: json.students || [],
            kkmStandar: json.kkmStandar || 75,
          });
        }
      }
    } catch {
      showToast("Gagal menyegarkan data rekapan.");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleMonthChange = (newMonth: string) => {
    setSelectedMonth(newMonth);
    if (newMonth) {
      fetchRekapan(newMonth);
    }
  };

  // Rombel paralel yang cocok dengan tingkat & jurusan terpilih (misal TKR A, B, C)
  const matchingRombels = useMemo(() => {
    const list = data.availableKelas || [];
    return list.filter((k) => {
      if (selectedTingkat !== "all" && k.tingkat !== selectedTingkat) return false;
      if (
        selectedJurusan !== "all" &&
        k.jurusan_kode.toLowerCase() !== selectedJurusan.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [data.availableKelas, selectedTingkat, selectedJurusan]);

  // Filter siswa berdasarkan Tingkat Kelas (X/XI/XII), Jurusan, Rombel & kata kunci pencarian
  const filteredStudents = useMemo<RekapanStudentRow[]>(() => {
    let list = data.students || [];

    if (selectedTingkat !== "all") {
      list = list.filter((s) => s.tingkat === selectedTingkat);
    }

    if (selectedJurusan !== "all") {
      list = list.filter(
        (s) => s.jurusanKode.toLowerCase() === selectedJurusan.toLowerCase()
      );
    }

    if (selectedKelasId !== "all") {
      list = list.filter((s) => s.kelasId === selectedKelasId);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) =>
          s.nama.toLowerCase().includes(q) ||
          s.nisn.toLowerCase().includes(q) ||
          s.rombelLabel.toLowerCase().includes(q) ||
          s.jurusanKode.toLowerCase().includes(q)
      );
    }

    return list;
  }, [data.students, selectedTingkat, selectedJurusan, selectedKelasId, searchQuery]);

  // Unduh file Excel (.xlsx) persis sesuai tab aktif dan filter saat ini
  const handleDownloadExcel = async () => {
    if (filteredStudents.length === 0) {
      showToast("Tidak ada data siswa untuk diekspor ke Excel.");
      return;
    }

    setIsExporting(true);
    try {
      const params = new URLSearchParams({
        tab: activeTab,
        month: selectedMonth,
        tingkat: String(selectedTingkat),
        jurusan: selectedJurusan,
        kelasId: selectedKelasId,
        q: searchQuery.trim(),
      });

      const res = await fetch(`/api/guru/rekapan/export?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err?.error || "Gagal membuat file Excel.");
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const filenameMatch = disposition.match(/filename="?([^";\n]+)"?/i);
      const filename =
        filenameMatch?.[1] || `Rekapan_${activeTab}_${selectedMonth}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast(`File ${filename} berhasil diunduh.`);
    } catch {
      showToast("Terjadi kesalahan saat mengunduh file Excel.");
    } finally {
      setIsExporting(false);
    }
  };

  // Hitung KPI ringkasan sesuai tab aktif
  const tabSummary = useMemo(() => {
    const total = filteredStudents.length;
    if (activeTab === "presensi") {
      const hadir = filteredStudents.reduce((s, r) => s + r.presensi.hadir, 0);
      const terlambat = filteredStudents.reduce(
        (s, r) => s + r.presensi.terlambat,
        0
      );
      const izinSakit = filteredStudents.reduce(
        (s, r) => s + r.presensi.izin + r.presensi.sakit,
        0
      );
      const alpa = filteredStudents.reduce((s, r) => s + r.presensi.alpa, 0);
      return [
        { label: "Total Siswa", value: `${total} siswa` },
        { label: "Total Hadir", value: `${hadir} catatan` },
        { label: "Terlambat", value: `${terlambat} catatan` },
        { label: "Izin/Sakit / Alpa", value: `${izinSakit} / ${alpa}` },
      ];
    }

    if (activeTab === "kuis") {
      const withAvg = filteredStudents.filter((r) => r.kuis.average !== null);
      const classAvg =
        withAvg.length > 0
          ? Math.round(
              withAvg.reduce((s, r) => s + (r.kuis.average || 0), 0) /
                withAvg.length
            )
          : null;
      return [
        { label: "Total Siswa", value: `${total} siswa` },
        { label: "Jumlah Bab Kuis", value: `${data.quizColumns.length} bab` },
        { label: "Siswa Sudah Kuis", value: `${withAvg.length} siswa` },
        {
          label: "Rata-rata Kelas",
          value: classAvg !== null ? `${classAvg} / 100` : "-",
        },
      ];
    }

    if (activeTab === "ulangan") {
      const withAvg = filteredStudents.filter((r) => r.ulangan.average !== null);
      const tuntas = filteredStudents.filter(
        (r) => r.ulangan.statusKKM === "Tuntas"
      ).length;
      const classAvg =
        withAvg.length > 0
          ? Math.round(
              withAvg.reduce((s, r) => s + (r.ulangan.average || 0), 0) /
                withAvg.length
            )
          : null;
      return [
        { label: "Total Siswa", value: `${total} siswa` },
        {
          label: "Jumlah Ulangan",
          value: `${data.ulanganColumns.length} ulangan`,
        },
        { label: "Tuntas KKM", value: `${tuntas} siswa` },
        {
          label: "Rata-rata Kelas",
          value: classAvg !== null ? `${classAvg} / 100` : "-",
        },
      ];
    }

    const withAvg = filteredStudents.filter((r) => r.ujian.average !== null);
    const tuntas = filteredStudents.filter(
      (r) => r.ujian.statusKKM === "Tuntas"
    ).length;
    const classAvg =
      withAvg.length > 0
        ? Math.round(
            withAvg.reduce((s, r) => s + (r.ujian.average || 0), 0) /
              withAvg.length
          )
        : null;
    return [
      { label: "Total Siswa", value: `${total} siswa` },
      { label: "Jumlah Ujian", value: `${data.ujianColumns.length} ujian` },
      { label: "Tuntas KKM", value: `${tuntas} siswa` },
      {
        label: "Rata-rata Kelas",
        value: classAvg !== null ? `${classAvg} / 100` : "-",
      },
    ];
  }, [activeTab, filteredStudents, data]);

  const activeTabInfo =
    TAB_CONFIG.find((t) => t.id === activeTab) || TAB_CONFIG[0];

  const getTabIcon = (id: RekapanTabId) => {
    if (id === "presensi") return CalendarCheck;
    if (id === "kuis") return Sparkles;
    if (id === "ulangan") return ClipboardList;
    return GraduationCap;
  };

  return (
    <GuruLayout activeView="rekapan">
      <div className="space-y-6 pb-12">
        {/* Toast notification */}
        {toastMsg && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-slate-700 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-[#0B57D0] border border-blue-200">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Rekapan Terpusat</span>
              </span>
              <span className="text-xs font-medium text-slate-500">
                {data.sekolahNama}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Rekapan Siswa
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Pantau rekapan presensi harian, nilai kuis, nilai ulangan, dan nilai ujian tiap siswa lalu unduh langsung sebagai file Excel (.xlsx) yang rapi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => fetchRekapan()}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? "animate-spin text-blue-600" : ""}`}
              />
              <span>Muat Ulang</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={isExporting || filteredStudents.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{activeTabInfo.excelLabel} (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* 4 Tabs Navigation */}
        <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs grid grid-cols-2 lg:grid-cols-4 gap-1.5">
          {TAB_CONFIG.map((tab) => {
            const Icon = getTabIcon(tab.id);
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                  active
                    ? "bg-[#0B57D0] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {tabSummary.map((card) => (
            <div
              key={card.label}
              className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-1"
            >
              <div className="text-[11px] font-bold text-slate-500">
                {card.label}
              </div>
              <div className="text-lg sm:text-2xl font-black text-slate-900">
                {card.value}
              </div>
            </div>
          ))}
        </div>

        {/* Filter Bar: Tab 3 Tingkat Kelas (X/XI/XII) + Jurusan Dinamis + Rombel + Pencarian */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
          {/* Baris 1: Tab Tingkat Kelas (Semua / X / XI / XII) + Search & Export */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedTingkat("all");
                  setSelectedKelasId("all");
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedTingkat === "all"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Semua Tingkat ({data.students.length})
              </button>
              {([10, 11, 12] as const).map((t) => {
                const count = data.students.filter((s) => s.tingkat === t).length;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setSelectedTingkat(t);
                      setSelectedKelasId("all");
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      selectedTingkat === t
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Kelas {tingkatToRoman(t)} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa atau NISN..."
                  className="w-full pl-9 pr-3 py-2 text-xs font-medium rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={isExporting || filteredStudents.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Excel</span>
              </button>
            </div>
          </div>

          {/* Baris 2: Bulan (Presensi) + Dropdown Jurusan (6+ Jurusan Dinamis Admin) + Rombel Paralel */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            {activeTab === "presensi" && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600">Bulan:</label>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            )}

            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">Jurusan:</label>
              <select
                value={selectedJurusan}
                onChange={(e) => {
                  setSelectedJurusan(e.target.value);
                  setSelectedKelasId("all");
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="all">Semua Jurusan ({(data.availableJurusan || []).length})</option>
                {(data.availableJurusan || []).map((j) => (
                  <option key={j.id} value={j.kode}>
                    {j.kode} — {j.nama_lengkap}
                  </option>
                ))}
              </select>
            </div>

            {selectedTingkat !== "all" &&
              selectedJurusan !== "all" &&
              matchingRombels.length > 1 && (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-600">Rombel:</label>
                  <select
                    value={selectedKelasId}
                    onChange={(e) => setSelectedKelasId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                  >
                    <option value="all">Semua Rombel {selectedJurusan}</option>
                    {matchingRombels.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.rombel_label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
          </div>
        </div>

        {/* Active Tab Table Container */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {activeTabInfo.label}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTabInfo.description}
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 shrink-0">
              {filteredStudents.length} dari {data.students.length} siswa
            </span>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="p-12 text-center space-y-2.5">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-700">
                Tidak Ada Data Siswa
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Belum ada siswa yang sesuai dengan filter atau belum ada siswa terdaftar di database.
              </p>
            </div>
          ) : activeTab === "presensi" ? (
            /* TAB 1: REKAPAN PRESENSI HARIAN */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3 min-w-[190px]">Nama Siswa</th>
                    <th className="px-4 py-3">NISN</th>
                    <th className="px-4 py-3 min-w-[95px]">Kelas</th>
                    <th className="px-4 py-3 min-w-[110px]">Jurusan</th>
                    {data.attendanceDates.map((dt) => (
                      <th
                        key={dt}
                        className="px-3 py-3 text-center whitespace-nowrap"
                        title={dt}
                      >
                        {formatShortDate(dt)}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-center">Hadir</th>
                    <th className="px-3 py-3 text-center">Terlambat</th>
                    <th className="px-3 py-3 text-center">Izin/Sakit</th>
                    <th className="px-3 py-3 text-center">Alpa</th>
                    <th className="px-4 py-3 text-center">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((st, idx) => (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3 font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {st.nama}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {st.nisn}
                      </td>
                      <td className="px-4 py-3">
                        {st.tingkat ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 font-bold text-[11px]">
                            Kelas {tingkatToRoman(st.tingkat)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {st.rombelLabel ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-semibold text-[11px]">
                            {st.rombelLabel}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum diatur</span>
                        )}
                      </td>
                      {data.attendanceDates.map((dt) => {
                        const cell = st.presensi.dailyByDate[dt];
                        const code = cell?.code || "-";
                        const badgeCls =
                          code === "H"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : code === "T"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : code === "S" || code === "I"
                            ? "bg-sky-50 text-sky-700 border-sky-200"
                            : code === "A"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-slate-50 text-slate-400 border-slate-200";
                        return (
                          <td key={dt} className="px-3 py-3 text-center">
                            <span
                              title={
                                cell?.waktuMasuk
                                  ? `${cell.status} (${cell.waktuMasuk} WIB)`
                                  : cell?.status || "Belum Tercatat"
                              }
                              className={`inline-flex flex-col items-center justify-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${badgeCls}`}
                            >
                              <span>{code}</span>
                              {cell?.waktuMasuk && (
                                <span className="text-[9px] font-normal opacity-80">
                                  {cell.waktuMasuk}
                                </span>
                              )}
                            </span>
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center font-bold text-emerald-700">
                        {st.presensi.hadir}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-amber-700">
                        {st.presensi.terlambat}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-sky-700">
                        {st.presensi.izin + st.presensi.sakit}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-rose-700">
                        {st.presensi.alpa}
                      </td>
                      <td className="px-4 py-3 text-center font-extrabold text-slate-900">
                        {st.presensi.totalTercatat > 0
                          ? `${st.presensi.persenKehadiran}%`
                          : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : activeTab === "kuis" ? (
            /* TAB 2: REKAPAN NILAI KUIS */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3 min-w-[190px]">Nama Siswa</th>
                    <th className="px-4 py-3">NISN</th>
                    <th className="px-4 py-3 min-w-[95px]">Kelas</th>
                    <th className="px-4 py-3 min-w-[110px]">Jurusan</th>
                    {data.quizColumns.map((col) => (
                      <th
                        key={col.id}
                        className="px-3 py-3 text-center min-w-[90px]"
                        title={col.label}
                      >
                        {col.shortLabel || col.label}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-center">Selesai</th>
                    <th className="px-4 py-3 text-center">Rata-rata Kuis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((st, idx) => (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3 font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {st.nama}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {st.nisn}
                      </td>
                      <td className="px-4 py-3">
                        {st.tingkat ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 font-bold text-[11px]">
                            Kelas {tingkatToRoman(st.tingkat)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {st.rombelLabel ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-semibold text-[11px]">
                            {st.rombelLabel}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum diatur</span>
                        )}
                      </td>
                      {data.quizColumns.map((col) => {
                        const score = st.kuis.scores[col.id];
                        return (
                          <td
                            key={col.id}
                            className="px-3 py-3 text-center font-semibold"
                          >
                            {score !== null && score !== undefined ? (
                              <span
                                className={
                                  score >= data.kkmStandar
                                    ? "text-slate-900"
                                    : "text-rose-600"
                                }
                              >
                                {score}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center text-slate-600 font-medium">
                        {st.kuis.completedCount} / {st.kuis.totalCount}
                      </td>
                      <td className="px-4 py-3 text-center font-extrabold text-slate-900">
                        {st.kuis.average !== null ? st.kuis.average : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : activeTab === "ulangan" ? (
            /* TAB 3: REKAPAN NILAI ULANGAN */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3 min-w-[190px]">Nama Siswa</th>
                    <th className="px-4 py-3">NISN</th>
                    <th className="px-4 py-3 min-w-[95px]">Kelas</th>
                    <th className="px-4 py-3 min-w-[110px]">Jurusan</th>
                    {data.ulanganColumns.map((col) => (
                      <th
                        key={col.id}
                        className="px-3 py-3 text-center min-w-[130px]"
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-center">Selesai</th>
                    <th className="px-3 py-3 text-center">Rata-rata</th>
                    <th className="px-4 py-3 text-center">
                      Status KKM ({data.kkmStandar})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((st, idx) => (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3 font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {st.nama}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {st.nisn}
                      </td>
                      <td className="px-4 py-3">
                        {st.tingkat ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 font-bold text-[11px]">
                            Kelas {tingkatToRoman(st.tingkat)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {st.rombelLabel ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-semibold text-[11px]">
                            {st.rombelLabel}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum diatur</span>
                        )}
                      </td>
                      {data.ulanganColumns.map((col) => {
                        const score = st.ulangan.scores[col.id];
                        return (
                          <td
                            key={col.id}
                            className="px-3 py-3 text-center font-semibold"
                          >
                            {score !== null && score !== undefined ? (
                              <span
                                className={
                                  score >= (col.kkm || data.kkmStandar)
                                    ? "text-slate-900"
                                    : "text-rose-600"
                                }
                              >
                                {score}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center text-slate-600 font-medium">
                        {st.ulangan.completedCount} / {st.ulangan.totalCount}
                      </td>
                      <td className="px-3 py-3 text-center font-extrabold text-slate-900">
                        {st.ulangan.average !== null ? st.ulangan.average : "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            st.ulangan.statusKKM === "Tuntas"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : st.ulangan.statusKKM === "Remedial"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          {st.ulangan.statusKKM}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* TAB 4: REKAPAN NILAI UJIAN */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3 min-w-[190px]">Nama Siswa</th>
                    <th className="px-4 py-3">NISN</th>
                    <th className="px-4 py-3 min-w-[95px]">Kelas</th>
                    <th className="px-4 py-3 min-w-[110px]">Jurusan</th>
                    {data.ujianColumns.map((col) => (
                      <th
                        key={col.id}
                        className="px-3 py-3 text-center min-w-[130px]"
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-center">Selesai</th>
                    <th className="px-3 py-3 text-center">Rata-rata</th>
                    <th className="px-4 py-3 text-center">
                      Status KKM ({data.kkmStandar})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((st, idx) => (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3 font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {st.nama}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {st.nisn}
                      </td>
                      <td className="px-4 py-3">
                        {st.tingkat ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 font-bold text-[11px]">
                            Kelas {tingkatToRoman(st.tingkat)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {st.rombelLabel ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-semibold text-[11px]">
                            {st.rombelLabel}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum diatur</span>
                        )}
                      </td>
                      {data.ujianColumns.map((col) => {
                        const score = st.ujian.scores[col.id];
                        return (
                          <td
                            key={col.id}
                            className="px-3 py-3 text-center font-semibold"
                          >
                            {score !== null && score !== undefined ? (
                              <span
                                className={
                                  score >= (col.kkm || data.kkmStandar)
                                    ? "text-slate-900"
                                    : "text-rose-600"
                                }
                              >
                                {score}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center text-slate-600 font-medium">
                        {st.ujian.completedCount} / {st.ujian.totalCount}
                      </td>
                      <td className="px-3 py-3 text-center font-extrabold text-slate-900">
                        {st.ujian.average !== null ? st.ujian.average : "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            st.ujian.statusKKM === "Tuntas"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : st.ujian.statusKKM === "Remedial"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          {st.ujian.statusKKM}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </GuruLayout>
  );
}
