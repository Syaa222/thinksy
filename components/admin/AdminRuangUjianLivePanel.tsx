"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Key,
  RefreshCw,
  Copy,
  Check,
  Plus,
  Users,
  Shuffle,
  Lock,
  Unlock,
  FileText,
  Trash2,
  X,
  Loader2,
  Clock,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Power,
} from "lucide-react";
import { TINGKAT_OPTIONS, tingkatToRoman } from "@/lib/jurusan-kelas-utils";

interface LiveExamItem {
  id: string;
  judul: string;
  mapel: string;
  status: string;
  durasi_menit: number;
  passing_grade: number;
  tingkat: 10 | 11 | 12;
  jurusan: string[];
  acak_soal: boolean;
  acak_opsi: boolean;
  rolling_token: boolean;
  liveToken: string;
  remainingSeconds: number;
  totalSoal: number;
  peserta: {
    total: number;
    sedang: number;
    selesai: number;
    terkunci: number;
  };
}

interface ParticipantRow {
  sesiId: string;
  siswaId: string;
  nama: string;
  nisn: string;
  kelas: string;
  status: string;
  waktuMasuk: string | null;
  waktuSelesai: string | null;
  nilaiAkhir: number | null;
  pelanggaran: number;
  answeredCount: number;
}

interface EditableQuestion {
  id: string;
  pertanyaan: string;
  tipeSoal: "pilihan_ganda";
  kunciJawaban: string;
  pembahasan: string;
  poin: number;
  opsi: { id: string; teks: string; benar: boolean }[];
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function formatWibTime(iso: string | null): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function createEmptyQuestion(idx: number): EditableQuestion {
  return {
    id: `q-${Date.now()}-${idx}`,
    pertanyaan: "",
    tipeSoal: "pilihan_ganda",
    kunciJawaban: "A",
    pembahasan: "",
    poin: 10,
    opsi: [
      { id: `opt-${idx}-a`, teks: "", benar: true },
      { id: `opt-${idx}-b`, teks: "", benar: false },
      { id: `opt-${idx}-c`, teks: "", benar: false },
      { id: `opt-${idx}-d`, teks: "", benar: false },
    ],
  };
}

export default function AdminRuangUjianLivePanel({
  onToast,
}: {
  onToast?: (msg: string) => void;
}) {
  const [exams, setExams] = useState<LiveExamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tingkatFilter, setTingkatFilter] = useState<10 | 11 | 12 | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [secondsTick, setSecondsTick] = useState(0);

  // Modal Buat Ruang Ujian
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [formJudul, setFormJudul] = useState("");
  const [formMapel, setFormMapel] = useState("");
  const [formTingkat, setFormTingkat] = useState<10 | 11 | 12>(10);
  const [formDurasi, setFormDurasi] = useState(90);
  const [formKkm, setFormKkm] = useState(75);
  const [formAcakSoal, setFormAcakSoal] = useState(true);
  const [formAcakOpsi, setFormAcakOpsi] = useState(true);
  const [formRollingToken, setFormRollingToken] = useState(true);
  const [submittingCreate, setSubmittingCreate] = useState(false);

  // Modal Kelola Soal
  const [soalModalExam, setSoalModalExam] = useState<LiveExamItem | null>(null);
  const [soalList, setSoalList] = useState<EditableQuestion[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingSoal, setSavingSoal] = useState(false);

  // Modal Monitor Peserta
  const [monitorExam, setMonitorExam] = useState<LiveExamItem | null>(null);
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);

  const notify = (msg: string) => {
    if (onToast) onToast(msg);
  };

  const loadExams = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/admin/ujian-live", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.exams)) {
        setExams(data.exams);
        setSecondsTick(0);
      }
    } catch {
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  // Live countdown 1 detik; otomatis reload token ketika menyentuh 00:00
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsTick((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const anyExpired = exams.some(
      (ex) => ex.rolling_token && ex.remainingSeconds - secondsTick <= 0
    );
    if (anyExpired && exams.length > 0) {
      loadExams(true);
    }
  }, [secondsTick, exams, loadExams]);

  const filteredExams = useMemo(() => {
    if (tingkatFilter === null) return exams;
    return exams.filter((ex) => Number(ex.tingkat || 10) === tingkatFilter);
  }, [exams, tingkatFilter]);

  const handleCopyToken = (examId: string, token: string) => {
    navigator.clipboard?.writeText(token).catch(() => {});
    setCopiedId(examId);
    notify(`Token ${token} disalin.`);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleRotateToken = async (examId: string) => {
    setBusyId(`rot-${examId}`);
    try {
      const res = await fetch("/api/admin/ujian-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_token", ujianId: examId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengacak token.");
      notify(data.message || "Token berhasil diacak.");
      await loadExams(true);
    } catch (err: any) {
      notify(err?.message || "Gagal mengacak token.");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSetting = async (
    exam: LiveExamItem,
    patch: {
      status?: "dipublikasi" | "ditutup";
      acak_soal?: boolean;
      acak_opsi?: boolean;
      rolling_token?: boolean;
    }
  ) => {
    setBusyId(`set-${exam.id}`);
    try {
      const res = await fetch("/api/admin/ujian-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_settings",
          ujianId: exam.id,
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengubah pengaturan.");
      notify(data.message || "Pengaturan diperbarui.");
      await loadExams(true);
    } catch (err: any) {
      notify(err?.message || "Gagal mengubah pengaturan.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formJudul.trim() || !formMapel.trim()) return;
    setSubmittingCreate(true);
    try {
      const res = await fetch("/api/admin/ujian-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_exam",
          judul: formJudul.trim(),
          mapel: formMapel.trim(),
          tingkat: formTingkat,
          jurusan: [],
          durasi_menit: formDurasi,
          passing_grade: formKkm,
          acak_soal: formAcakSoal,
          acak_opsi: formAcakOpsi,
          rolling_token: formRollingToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat room ujian.");
      notify(data.message || "Room ujian berhasil dibuat.");
      setIsCreateOpen(false);
      setFormJudul("");
      setFormMapel("");
      await loadExams();
    } catch (err: any) {
      notify(err?.message || "Gagal membuat room ujian.");
    } finally {
      setSubmittingCreate(false);
    }
  };

  const openSoalModal = async (exam: LiveExamItem) => {
    setSoalModalExam(exam);
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/admin/ujian-live?ujianId=${exam.id}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.soalList)) {
        const mapped: EditableQuestion[] = data.soalList.map((s: any, idx: number) => ({
          id: s.id || `q-${idx + 1}`,
          pertanyaan: s.pertanyaan || "",
          tipeSoal: "pilihan_ganda",
          kunciJawaban: s.kunciJawaban || "A",
          pembahasan: s.pembahasan || "",
          poin: Number(s.poin || 10),
          opsi:
            Array.isArray(s.opsi) && s.opsi.length >= 2
              ? s.opsi.map((o: any, oIdx: number) => ({
                  id: o.id || `opt-${idx}-${oIdx}`,
                  teks: o.teks || "",
                  benar: Boolean(o.benar),
                }))
              : createEmptyQuestion(idx + 1).opsi,
        }));
        setSoalList(mapped.length > 0 ? mapped : [createEmptyQuestion(1)]);
      } else {
        setSoalList([createEmptyQuestion(1)]);
      }
    } catch {
      setSoalList([createEmptyQuestion(1)]);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveSoal = async () => {
    if (!soalModalExam) return;
    setSavingSoal(true);
    try {
      const res = await fetch("/api/admin/ujian-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_questions",
          ujianId: soalModalExam.id,
          soalList,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan soal.");
      notify(data.message || "Soal berhasil disimpan.");
      setSoalModalExam(null);
      await loadExams(true);
    } catch (err: any) {
      notify(err?.message || "Gagal menyimpan soal.");
    } finally {
      setSavingSoal(false);
    }
  };

  const openMonitorModal = async (exam: LiveExamItem) => {
    setMonitorExam(exam);
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/admin/ujian-live?ujianId=${exam.id}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.participants)) {
        setParticipants(data.participants);
      } else {
        setParticipants([]);
      }
    } catch {
      setParticipants([]);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleParticipantAction = async (
    sesiId: string,
    subAction: "unlock" | "force_submit" | "reset"
  ) => {
    if (
      subAction === "reset" &&
      !window.confirm("Reset sesi siswa ini agar siswa dapat mengulang masuk ujian?")
    ) {
      return;
    }
    setBusyId(`p-${sesiId}`);
    try {
      const res = await fetch("/api/admin/ujian-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "participant_action",
          sesiId,
          subAction,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memproses aksi peserta.");
      notify(data.message || "Aksi peserta berhasil.");
      if (monitorExam) {
        await openMonitorModal(monitorExam);
      }
      await loadExams(true);
    } catch (err: any) {
      notify(err?.message || "Gagal memproses aksi peserta.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar + Tombol Buat Room Ujian */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTingkatFilter(null)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              tingkatFilter === null
                ? "bg-[#0B57D0] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Semua Tingkat ({exams.length})
          </button>
          {TINGKAT_OPTIONS.map((tOpt) => {
            const cnt = exams.filter(
              (e) => Number(e.tingkat || 10) === tOpt.value
            ).length;
            return (
              <button
                key={tOpt.value}
                type="button"
                onClick={() => setTingkatFilter(tOpt.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tingkatFilter === tOpt.value
                    ? "bg-[#0B57D0] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Kelas {tOpt.roman} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadExams()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold transition cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Ruang Ujian</span>
          </button>
        </div>
      </div>

      {/* Daftar Room Ujian Live */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center space-y-2">
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">
            Memuat Ruang Ujian & Token Live...
          </p>
        </div>
      ) : filteredExams.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center space-y-3">
          <Key className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            Belum ada Ruang Ujian Resmi
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Klik <strong>Buat Ruang Ujian</strong> untuk langsung membuat ujian, memasukkan soal, mengacak soal/opsi, serta mengaktifkan Token otomatis 5 menit.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredExams.map((ex) => {
            const rem = Math.max(0, ex.remainingSeconds - secondsTick);
            const isOpen = ex.status === "dipublikasi";

            return (
              <div
                key={ex.id}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Top meta */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0B57D0] border border-blue-200 text-[10px] font-black">
                          Kelas {tingkatToRoman(ex.tingkat || 10)}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {ex.mapel}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            isOpen
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-rose-50 text-rose-700 border-rose-200"
                          }`}
                        >
                          {isOpen ? "Aktif / Dibuka" : "Ditutup"}
                        </span>
                      </div>
                      <h3 className="text-base font-black text-slate-900">
                        {ex.judul}
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                        {ex.totalSoal} Soal • {ex.durasi_menit} Menit • KKM {ex.passing_grade}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === `set-${ex.id}`}
                      onClick={() =>
                        handleToggleSetting(ex, {
                          status: isOpen ? "ditutup" : "dipublikasi",
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition cursor-pointer shrink-0 ${
                        isOpen
                          ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{isOpen ? "Tutup" : "Buka"}</span>
                    </button>
                  </div>

                  {/* LIVE ROLLING TOKEN BOX (5 MENIT) */}
                  <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        <Key className="w-3 h-3 text-amber-400" />
                        <span>
                          {ex.rolling_token
                            ? "Token Dinamis (Ganti Tiap 5 Menit)"
                            : "Token Ujian Statis"}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-2xl font-mono font-black tracking-[0.2em] text-amber-300">
                          {ex.liveToken}
                        </span>
                        {ex.rolling_token && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 text-[11px] font-mono font-bold text-sky-300">
                            <Clock className="w-3 h-3" />
                            <span>{formatCountdown(rem)}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyToken(ex.id, ex.liveToken)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        {copiedId === ex.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>Salin</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `rot-${ex.id}`}
                        onClick={() => handleRotateToken(ex.id)}
                        className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            busyId === `rot-${ex.id}` ? "animate-spin" : ""
                          }`}
                        />
                        <span>Acak Token</span>
                      </button>
                    </div>
                  </div>

                  {/* Saklar Cepat Pengacakan */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSetting(ex, { acak_soal: !ex.acak_soal })
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition cursor-pointer ${
                        ex.acak_soal
                          ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                          : "bg-slate-50 text-slate-500 border-slate-200"
                      }`}
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>Acak Soal: {ex.acak_soal ? "ON" : "OFF"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSetting(ex, { acak_opsi: !ex.acak_opsi })
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition cursor-pointer ${
                        ex.acak_opsi
                          ? "bg-purple-50 text-purple-800 border-purple-200"
                          : "bg-slate-50 text-slate-500 border-slate-200"
                      }`}
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>Acak Opsi PG: {ex.acak_opsi ? "ON" : "OFF"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSetting(ex, {
                          rolling_token: !ex.rolling_token,
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition cursor-pointer ${
                        ex.rolling_token
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-slate-50 text-slate-500 border-slate-200"
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>Auto Ganti 5 Menit: {ex.rolling_token ? "ON" : "OFF"}</span>
                    </button>
                  </div>
                </div>

                {/* Footer Aksi: Kelola Soal & Monitor Peserta */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600">
                    <span>Masuk: {ex.peserta.total}</span>
                    <span className="text-blue-600">Aktif: {ex.peserta.sedang}</span>
                    <span className="text-emerald-600">Selesai: {ex.peserta.selesai}</span>
                    {ex.peserta.terkunci > 0 && (
                      <span className="text-rose-600">Terkunci: {ex.peserta.terkunci}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openSoalModal(ex)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Kelola Soal ({ex.totalSoal})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openMonitorModal(ex)}
                      className="px-3 py-1.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Monitor Peserta ({ex.peserta.total})</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 1: BUAT RUANG UJIAN BARU                                   */}
      {/* ================================================================ */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Buat Ruang Ujian Resmi CBT
                </h2>
                <p className="text-xs text-slate-500">
                  Aktifkan pengacakan soal & token otomatis ganti tiap 5 menit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Judul Ujian *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Mis. PAS Semester Ganjil — Dasar Pemrograman"
                  value={formJudul}
                  onChange={(e) => setFormJudul(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mata Pelajaran *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Mis. Coding / Matematika"
                    value={formMapel}
                    onChange={(e) => setFormMapel(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tingkat Kelas *
                  </label>
                  <select
                    value={formTingkat}
                    onChange={(e) =>
                      setFormTingkat(Number(e.target.value) as 10 | 11 | 12)
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value={10}>Kelas X (Tingkat 10)</option>
                    <option value={11}>Kelas XI (Tingkat 11)</option>
                    <option value={12}>Kelas XII (Tingkat 12)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    value={formDurasi}
                    onChange={(e) => setFormDurasi(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    KKM Standar
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formKkm}
                    onChange={(e) => setFormKkm(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAcakSoal}
                    onChange={(e) => setFormAcakSoal(e.target.checked)}
                    className="rounded"
                  />
                  <span>Acak Urutan Soal per Siswa</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAcakOpsi}
                    onChange={(e) => setFormAcakOpsi(e.target.checked)}
                    className="rounded"
                  />
                  <span>Acak Pilihan Ganda (A–D) per Siswa</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formRollingToken}
                    onChange={(e) => setFormRollingToken(e.target.checked)}
                    className="rounded"
                  />
                  <span>Aktifkan Token Otomatis Berganti Setiap 5 Menit</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="px-5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submittingCreate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Buat & Aktifkan Token</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 2: KELOLA & INPUT SOAL UJIAN                               */}
      {/* ================================================================ */}
      {soalModalExam && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Kelola Soal: {soalModalExam.judul}
                </h2>
                <p className="text-xs text-slate-500">
                  Masukkan atau edit soal pilihan ganda. Urutan & pilihan otomatis teracak saat siswa mengerjakan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSoalModalExam(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {loadingDetail ? (
                <div className="py-12 text-center">
                  <Loader2 className="w-6 h-6 text-blue-600 animate-spin mx-auto" />
                </div>
              ) : (
                <>
                  {soalList.map((q, qIdx) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-800">
                          Soal #{qIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSoalList((prev) => prev.filter((_, i) => i !== qIdx))
                          }
                          className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        placeholder="Tuliskan pertanyaan soal..."
                        value={q.pertanyaan}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSoalList((prev) =>
                            prev.map((item, i) =>
                              i === qIdx ? { ...item, pertanyaan: val } : item
                            )
                          );
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.opsi.map((opt, oIdx) => {
                          const letter = ["A", "B", "C", "D"][oIdx] || String(oIdx + 1);
                          return (
                            <div
                              key={opt.id}
                              className={`flex items-center gap-2 p-2 rounded-xl border ${
                                opt.benar
                                  ? "bg-emerald-50 border-emerald-300"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`kunci-${q.id}`}
                                checked={opt.benar}
                                onChange={() => {
                                  setSoalList((prev) =>
                                    prev.map((item, i) =>
                                      i === qIdx
                                        ? {
                                            ...item,
                                            kunciJawaban: letter,
                                            opsi: item.opsi.map((o, oi) => ({
                                              ...o,
                                              benar: oi === oIdx,
                                            })),
                                          }
                                        : item
                                    )
                                  );
                                }}
                                title="Tandai sebagai kunci jawaban benar"
                                className="cursor-pointer"
                              />
                              <span className="text-xs font-black text-slate-600 w-4">
                                {letter}.
                              </span>
                              <input
                                type="text"
                                placeholder={`Pilihan ${letter}`}
                                value={opt.teks}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSoalList((prev) =>
                                    prev.map((item, i) =>
                                      i === qIdx
                                        ? {
                                            ...item,
                                            opsi: item.opsi.map((o, oi) =>
                                              oi === oIdx ? { ...o, teks: val } : o
                                            ),
                                          }
                                        : item
                                    )
                                  );
                                }}
                                className="flex-1 text-xs font-medium bg-transparent focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setSoalList((prev) => [
                        ...prev,
                        createEmptyQuestion(prev.length + 1),
                      ])
                    }
                    className="w-full py-2.5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-blue-400 text-xs font-bold text-slate-600 hover:text-blue-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Butir Soal</span>
                  </button>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/70">
              <span className="text-xs font-bold text-slate-600">
                Total: {soalList.length} Butir Soal
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSoalModalExam(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingSoal}
                  onClick={handleSaveSoal}
                  className="px-5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {savingSoal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Semua Soal</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 3: LIVE MONITOR PESERTA MASUK UJIAN                        */}
      {/* ================================================================ */}
      {monitorExam && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Live Monitor Peserta: {monitorExam.judul}
                </h2>
                <p className="text-xs text-slate-500">
                  Pantau siswa yang masuk ujian, progres pengerjaan, pelanggaran tab, dan aksi cepat.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openMonitorModal(monitorExam)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDetail ? "animate-spin" : ""}`} />
                  <span>Segarkan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMonitorExam(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {loadingDetail ? (
                <div className="py-12 text-center">
                  <Loader2 className="w-6 h-6 text-blue-600 animate-spin mx-auto" />
                </div>
              ) : participants.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Users className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">
                    Belum ada siswa yang masuk ke ujian ini.
                  </p>
                  <p className="text-xs text-slate-500">
                    Bagikan token aktif <strong className="font-mono">{monitorExam.liveToken}</strong> agar siswa bisa mulai masuk.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                        <th className="px-3 py-2.5">Siswa</th>
                        <th className="px-3 py-2.5">Kelas</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-center">Masuk</th>
                        <th className="px-3 py-2.5 text-center">Progres</th>
                        <th className="px-3 py-2.5 text-center">Nilai</th>
                        <th className="px-3 py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {participants.map((p) => (
                        <tr key={p.sesiId} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-slate-900">{p.nama}</div>
                            <div className="text-[10px] font-mono text-slate-500">
                              NISN: {p.nisn}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-700">
                            {p.kelas}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                p.status === "selesai"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : p.status === "terkunci"
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              }`}
                            >
                              {p.status === "terkunci" && (
                                <Lock className="w-2.5 h-2.5" />
                              )}
                              {p.status === "selesai" && (
                                <CheckCircle2 className="w-2.5 h-2.5" />
                              )}
                              <span>
                                {p.status === "selesai"
                                  ? "Selesai"
                                  : p.status === "terkunci"
                                  ? `Terkunci (${p.pelanggaran}x)`
                                  : "Mengerjakan"}
                              </span>
                            </span>
                            {p.pelanggaran > 0 && p.status !== "terkunci" && (
                              <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                <AlertTriangle className="w-3 h-3" />
                                {p.pelanggaran}x
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono text-slate-600">
                            {formatWibTime(p.waktuMasuk)}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-slate-700">
                            {p.answeredCount} / {monitorExam.totalSoal || "?"}
                          </td>
                          <td className="px-3 py-2.5 text-center font-black text-slate-900">
                            {p.nilaiAkhir !== null ? p.nilaiAkhir : "-"}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              {p.status === "terkunci" && (
                                <button
                                  type="button"
                                  disabled={busyId === `p-${p.sesiId}`}
                                  onClick={() =>
                                    handleParticipantAction(p.sesiId, "unlock")
                                  }
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Unlock className="w-3 h-3" />
                                  <span>Buka</span>
                                </button>
                              )}
                              {p.status !== "selesai" && (
                                <button
                                  type="button"
                                  disabled={busyId === `p-${p.sesiId}`}
                                  onClick={() =>
                                    handleParticipantAction(p.sesiId, "force_submit")
                                  }
                                  className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer"
                                >
                                  Selesaikan
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busyId === `p-${p.sesiId}`}
                                onClick={() =>
                                  handleParticipantAction(p.sesiId, "reset")
                                }
                                title="Reset sesi siswa"
                                className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
