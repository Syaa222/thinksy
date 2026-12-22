"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Users,
  GraduationCap,
  Layers,
  BookOpen,
  Clock,
  Calendar,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  Building2,
} from "lucide-react";
import type { AdminNavView } from "@/components/admin/AdminSidebar";

interface AdminOverviewResponse {
  tanggal: string;
  hari: string;
  sekolah: {
    id: string;
    nama: string;
    jam_masuk: string;
    jam_terlambat: string;
    jam_tutup: string;
  };
  stats: {
    totalGuru: number;
    totalKelas: number;
    totalSiswa: number;
    totalMapelAktif: number;
    totalUjian: number;
    activeUjianCount: number;
    presensiHariIni: {
      hadir: number;
      terlambat: number;
      izin: number;
      sakit: number;
      alpha: number;
      belumAbsen: number;
    };
  };
  kelasSummary: Array<{
    id: string;
    nama_kelas: string;
    waliKelasNama: string | null;
    totalSiswa: number;
    hadirHariIni: number;
    terlambatHariIni: number;
    jadwalHariIniCount: number;
  }>;
  upcomingAgendas: Array<{
    id: string;
    judul: string;
    kategori: string;
    tanggal: string;
    jam: string;
    lokasi: string;
  }>;
  alerts: {
    studentsWithoutKelasCount: number;
    kelasWithoutWaliNames: string[];
    kelasWithoutJadwalTodayNames: string[];
  };
}

interface AdminDashboardHomeViewProps {
  schoolNameFallback?: string;
  onNavigateView: (view: AdminNavView) => void;
}

function formatDateId(isoDate: string): string {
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

export default function AdminDashboardHomeView({
  schoolNameFallback = "SMK Muhammadiyah 1",
  onNavigateView,
}: AdminDashboardHomeViewProps) {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Gagal memuat ringkasan dashboard.");
      }
      setData(json);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat data dashboard admin.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const totalSiswa = data?.stats.totalSiswa || 0;
  const presensi = data?.stats.presensiHariIni || {
    hadir: 0,
    terlambat: 0,
    izin: 0,
    sakit: 0,
    alpha: 0,
    belumAbsen: 0,
  };

  const todayDisplay = data?.tanggal
    ? formatDateId(data.tanggal)
    : new Date().toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      });

  const attentionItems: Array<{
    id: string;
    text: string;
    actionLabel: string;
    targetView: AdminNavView;
    tone: "amber" | "rose" | "slate";
  }> = [];

  if (data) {
    if (data.alerts.studentsWithoutKelasCount > 0) {
      attentionItems.push({
        id: "unassigned-students",
        text: `${data.alerts.studentsWithoutKelasCount} siswa belum tergabung ke kelas/jurusan.`,
        actionLabel: "Kelola Data",
        targetView: "data_siswa",
        tone: "amber",
      });
    }
    if (data.alerts.kelasWithoutWaliNames.length > 0) {
      attentionItems.push({
        id: "no-wali",
        text: `Kelas ${data.alerts.kelasWithoutWaliNames.join(", ")} belum memiliki Wali Kelas.`,
        actionLabel: "Atur Kelas",
        targetView: "management_class",
        tone: "amber",
      });
    }
    if (data.alerts.kelasWithoutJadwalTodayNames.length > 0) {
      attentionItems.push({
        id: "no-jadwal",
        text: `Belum ada jadwal mapel hari ${data.hari} untuk Jurusan ${data.alerts.kelasWithoutJadwalTodayNames.join(", ")}.`,
        actionLabel: "Atur Jadwal",
        targetView: "management_class",
        tone: "slate",
      });
    }
    if (presensi.alpha > 0) {
      attentionItems.push({
        id: "alpha-today",
        text: `${presensi.alpha} siswa berstatus Alpha pada hari ini.`,
        actionLabel: "Lihat Kelas",
        targetView: "management_class",
        tone: "rose",
      });
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* 1. Header Sekolah, Tanggal & Ringkasan 1 Baris */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                {data?.sekolah.nama || schoolNameFallback}
              </span>
              <span className="text-slate-300">•</span>
              <span>{todayDisplay}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Dashboard Sekolah
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>
                Jam Presensi:{" "}
                <strong className="text-slate-700">
                  {data?.sekolah.jam_masuk || "07:00"} WIB
                </strong>{" "}
                (Toleransi {data?.sekolah.jam_terlambat || "07:15"} • Tutup{" "}
                {data?.sekolah.jam_tutup || "08:00"})
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0B57D0]" : ""}`} />
            <span>Muat Ulang</span>
          </button>
        </div>

        {/* Ringkasan 1 Baris (Compact Summary) */}
        <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onNavigateView("data_siswa")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 transition cursor-pointer"
          >
            <GraduationCap className="w-3.5 h-3.5 text-slate-500" />
            <strong className="text-slate-900">
              {loading && !data ? "—" : totalSiswa}
            </strong>
            <span>Siswa</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateView("data_guru")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 transition cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-slate-500" />
            <strong className="text-slate-900">
              {loading && !data ? "—" : data?.stats.totalGuru ?? 0}
            </strong>
            <span>Guru</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateView("management_class")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-slate-500" />
            <strong className="text-slate-900">
              {loading && !data ? "—" : data?.stats.totalKelas ?? 0}
            </strong>
            <span>Jurusan</span>
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
            <BookOpen className="w-3.5 h-3.5 text-slate-500" />
            <strong className="text-slate-900">
              {loading && !data ? "—" : data?.stats.totalMapelAktif ?? 0}
            </strong>
            <span>Mapel Aktif</span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 3. Rekap Presensi Hari Ini & Rombel Kelas */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Kehadiran Sekolah Hari Ini
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantauan ringkas status presensi seluruh siswa per jurusan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
              Hadir: {presensi.hadir}
              {presensi.terlambat > 0 ? ` (${presensi.terlambat} terlambat)` : ""}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
              Izin: {presensi.izin}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
              Sakit: {presensi.sakit}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
              Alpha: {presensi.alpha}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-semibold">
              Belum Absen: {presensi.belumAbsen}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(data?.kelasSummary || []).map((kls) => {
            const pct =
              kls.totalSiswa > 0
                ? Math.round((kls.hadirHariIni / kls.totalSiswa) * 100)
                : 0;
            return (
              <div
                key={kls.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    Jurusan {kls.nama_kelas}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    {kls.hadirHariIni}/{kls.totalSiswa} hadir
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                  <span className="truncate">
                    Wali:{" "}
                    <strong className="text-slate-700">
                      {kls.waliKelasNama || "Belum diatur"}
                    </strong>
                  </span>
                  <span className="shrink-0">
                    {kls.jadwalHariIniCount} mapel hari ini
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. 2 Panel Bawah: Agenda Terdekat & Perlu Perhatian */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Kiri: Agenda Terdekat */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-500" />
                <h2 className="text-sm font-bold text-slate-900">
                  Agenda Sekolah Terdekat
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateView("calendar")}
                className="text-xs font-semibold text-[#0B57D0] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Buka Calendar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!data || data.upcomingAgendas.length === 0 ? (
              <div className="py-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                Belum ada agenda sekolah mendatang yang terjadwal.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {data.upcomingAgendas.map((ag) => (
                  <div
                    key={ag.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {ag.judul}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {formatDateId(ag.tanggal)} • {ag.jam}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                      {ag.kategori}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Kanan: Perlu Perhatian Admin */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-bold text-slate-900">
                Perlu Perhatian Admin
              </h2>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              {attentionItems.length} catatan
            </span>
          </div>

          {attentionItems.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-xl border border-emerald-200 bg-emerald-50/50 text-xs text-emerald-800 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span className="font-semibold">
                Semua data kelas, wali kelas, jadwal hari ini, dan kehadiran terpantau baik.
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {attentionItems.map((item) => (
                <div
                  key={item.id}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                    item.tone === "rose"
                      ? "bg-rose-50/70 border-rose-200 text-rose-900"
                      : item.tone === "amber"
                      ? "bg-amber-50/70 border-amber-200 text-amber-900"
                      : "bg-slate-50 border-slate-200 text-slate-800"
                  }`}
                >
                  <span className="font-medium leading-snug">{item.text}</span>
                  <button
                    type="button"
                    onClick={() => onNavigateView(item.targetView)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                  >
                    {item.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
