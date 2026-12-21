"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Layers,
  Users,
  UserCheck,
  Calendar,
  Check,
  Loader2,
  AlertCircle,
  BookOpen,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { KBM_DAYS, KbmScheduleRecord } from "@/lib/jadwal-projection";

interface AdminClassItem {
  id: string;
  nama_kelas: string;
  wali_kelas_id: string | null;
  wali_kelas_nama: string | null;
  total_siswa: number;
}

interface AdminTeacherItem {
  id: string;
  nama_lengkap: string;
  email: string;
}

export default function AdminManagementClassView({
  onOpenScheduleForClass,
}: {
  onOpenScheduleForClass: (kelasId: string) => void;
}) {
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [schedules, setSchedules] = useState<KbmScheduleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKelasId, setSavingKelasId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadClassData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/jadwal", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat data kelas.");
      setClasses(Array.isArray(data.classes) ? data.classes : []);
      setTeachers(Array.isArray(data.teachers) ? data.teachers : []);
      setSchedules(Array.isArray(data.schedules) ? data.schedules : []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat manajemen kelas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClassData();
  }, [loadClassData]);

  const handleUpdateWaliKelas = async (
    kelasId: string,
    waliKelasId: string
  ) => {
    setSavingKelasId(kelasId);
    try {
      const res = await fetch("/api/admin/jadwal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kelasId,
          waliKelasId: waliKelasId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan Wali Kelas.");

      const selectedTeacher = teachers.find((t) => t.id === waliKelasId);
      setClasses((prev) =>
        prev.map((c) =>
          c.id === kelasId
            ? {
                ...c,
                wali_kelas_id: waliKelasId || null,
                wali_kelas_nama: selectedTeacher?.nama_lengkap || null,
              }
            : c
        )
      );
      showToast(data.message || "Wali Kelas berhasil diperbarui.");
    } catch (err: any) {
      showToast(err?.message || "Gagal menyimpan Wali Kelas.");
    } finally {
      setSavingKelasId(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#041E49] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold border border-blue-400/30">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 text-[#0B57D0] flex items-center justify-center shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
              Management Class & Wali Kelas
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5 max-w-2xl">
              Tetapkan Wali Kelas serta pantau cakupan jadwal guru mapel
              Senin–Jumat di setiap kelas/jurusan. Wali Kelas dan Guru Mapel
              yang terjadwal pada hari berjalan otomatis mendapat hak akses{" "}
              <strong>Presensi Siswa</strong> kelas terkait.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadClassData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer self-start sm:self-center"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin text-blue-600" : ""}`}
          />
          <span>Muat Ulang</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center space-y-2.5 bg-white rounded-3xl border border-slate-200/80">
          <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">
            Memuat daftar kelas dan jadwal pengajar...
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {classes.map((kls) => {
            const classSchedules = schedules.filter(
              (s) => s.kelas_id === kls.id
            );
            const uniqueTeachers = Array.from(
              new Set(classSchedules.map((s) => s.nama_guru).filter(Boolean))
            );
            const isSaving = savingKelasId === kls.id;

            return (
              <div
                key={kls.id}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-4">
                  {/* Top Title & Student Count */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0B57D0] border border-blue-200">
                        Kelas / Jurusan
                      </span>
                      <h2 className="text-xl font-black text-slate-900 mt-1.5">
                        {kls.nama_kelas}
                      </h2>
                    </div>

                    <div className="px-3 py-1.5 rounded-2xl bg-slate-50 border border-slate-200 text-right">
                      <div className="text-sm font-black text-slate-900 flex items-center justify-end gap-1">
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        <span>{kls.total_siswa}</span>
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        Siswa Aktif
                      </div>
                    </div>
                  </div>

                  {/* Wali Kelas Selector */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Wali Kelas (Akses Presensi Penuh)</span>
                      </span>
                      {isSaving && (
                        <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                      )}
                    </label>
                    <select
                      value={kls.wali_kelas_id || ""}
                      disabled={isSaving}
                      onChange={(e) =>
                        handleUpdateWaliKelas(kls.id, e.target.value)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="">— Belum Ditetapkan —</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nama_lengkap}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Mon-Fri Schedule Coverage Summary */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                        <span>Jadwal KBM Senin–Jumat</span>
                      </span>
                      <span className="font-extrabold text-sky-700">
                        {classSchedules.length} Sesi
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {KBM_DAYS.map((d) => {
                        const count = classSchedules.filter(
                          (s) => s.hari.toLowerCase() === d.toLowerCase()
                        ).length;
                        return (
                          <div
                            key={d}
                            className={`py-1.5 px-1 rounded-xl border text-[10px] font-bold ${
                              count > 0
                                ? "bg-sky-50 border-sky-200 text-sky-900"
                                : "bg-slate-50 border-slate-200/70 text-slate-400"
                            }`}
                          >
                            <div>{d.slice(0, 3)}</div>
                            <div className="font-black text-xs">{count}</div>
                          </div>
                        );
                      })}
                    </div>

                    {uniqueTeachers.length > 0 && (
                      <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                        <span className="font-semibold text-slate-700">
                          Guru Mapel Terjadwal:{" "}
                        </span>
                        {uniqueTeachers.join(", ")}
                      </p>
                    )}
                  </div>
                </div>

                {/* Shortcut to Admin Calendar Matrix for this Class */}
                <button
                  type="button"
                  onClick={() => onOpenScheduleForClass(kls.id)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-2xs"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Atur Grid Jadwal Kelas {kls.nama_kelas}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
