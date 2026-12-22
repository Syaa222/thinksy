"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import ExamStatusToggle from "@/components/guru/ExamStatusToggle";
import DeleteExamButton from "@/components/guru/DeleteExamButton";
import { ScheduleToCalendarButton } from "@/components/guru/classroom/ScheduleToCalendarModal";
import {
  Plus,
  Clock,
  Award,
  Users,
  TrendingUp,
  Edit3,
  Send,
  ShieldCheck,
  Sparkles,
  DoorOpen,
  Key,
  Shuffle,
  Trash2,
  Loader2,
  Eye,
  BookOpen,
} from "lucide-react";
import { tingkatToRoman } from "@/lib/jurusan-kelas-utils";

export interface GuruExamCardItem {
  id: string;
  judul: string;
  deskripsi?: string | null;
  mapel?: string | null;
  tipe: "ulangan" | "ujian" | string;
  bab_id?: string | null;
  durasi_menit: number;
  passing_grade: number;
  waktu_mulai?: string | null;
  status: string;
  kelas?: { id: string; nama_kelas: string } | null;
  nama_kelas?: string;
  peserta_total: number;
  peserta_selesai: number;
  rata_rata_nilai: number;
}

interface SubmissionRecord {
  id: string;
  judul: string;
  mapel: string;
  kategori: string;
  tingkat: number;
  jurusan_labels: string[];
  sumber_materi: string;
  jumlah_soal: number;
  status: string;
  catatan_admin: string;
  ujian_id: string | null;
  ujian_token: string | null;
  ujian_acak_soal: boolean;
  ujian_acak_opsi: boolean;
  dibuat_pada: string;
}

interface ProctorDutyRecord {
  id: string;
  ujian_id: string;
  ujian_judul: string;
  ujian_mapel: string;
  ujian_status: string;
  ujian_token: string;
  ujian_durasi_menit: number;
  ujian_acak_soal: boolean;
  ujian_acak_opsi: boolean;
  ruangan_nama: string;
  ruangan_gedung: string;
  tanggal: string | null;
  jam_mulai: string;
  jam_selesai: string;
  catatan: string;
}

export default function GuruUjianGridClient({
  initialExams,
}: {
  initialExams: GuruExamCardItem[];
}) {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams?.get("tab");
  const [activeTab, setActiveTab] = useState<"ulangan" | "kiriman" | "pengawas">(
    initialTabParam === "kiriman"
      ? "kiriman"
      : initialTabParam === "pengawas"
      ? "pengawas"
      : "ulangan"
  );
  const [exams, setExams] = useState<GuruExamCardItem[]>(initialExams);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [proctorDuties, setProctorDuties] = useState<ProctorDutyRecord[]>([]);
  const [loadingWorkflow, setLoadingWorkflow] = useState(true);
  const [deletingSubId, setDeletingSubId] = useState<string | null>(null);

  useEffect(() => {
    setExams(initialExams);
  }, [initialExams]);

  const loadWorkflowData = useCallback(async () => {
    setLoadingWorkflow(true);
    try {
      const res = await fetch("/api/guru/ujian-submission", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
        setProctorDuties(
          Array.isArray(data.proctorDuties) ? data.proctorDuties : []
        );
      }
    } catch {
    } finally {
      setLoadingWorkflow(false);
    }
  }, []);

  useEffect(() => {
    loadWorkflowData();
  }, [loadWorkflowData]);

  const handleDeleteSubmission = async (id: string) => {
    if (!window.confirm("Batalkan dan hapus kiriman soal ini?")) return;
    setDeletingSubId(id);
    try {
      const res = await fetch(`/api/guru/ujian-submission?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setSubmissions((prev) => prev.filter((s) => s.id !== id));
      }
    } finally {
      setDeletingSubId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 3 Tab Navigasi Ruang CBT Guru */}
      <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2 border border-slate-200/90 shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab("ulangan")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "ulangan"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Ulangan Saya ({exams.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("kiriman")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "kiriman"
              ? "bg-purple-700 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Send className="w-4 h-4" />
          <span>Kiriman Soal Ujian ke Admin ({submissions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("pengawas")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "pengawas"
              ? "bg-emerald-700 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Pengawas Ujian ({proctorDuties.length})</span>
        </button>
      </div>

      {/* TAB 1: ULANGAN HARIAN SAYA */}
      {activeTab === "ulangan" &&
        (exams.length === 0 ? (
          <div className="saas-card rounded-3xl p-12 text-center bg-white border border-slate-200 space-y-4">
            <Clock className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">
              Belum Ada Ulangan Dibuat
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
              Guru dapat membuat Ulangan Harian sendiri di sini (terpantau oleh
              Admin Sekolah). Untuk Ujian Resmi PTS/PAS, kirimkan paket soalnya
              ke Admin Sekolah.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                href="/guru/ujian/create?tipe=ulangan"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Ulangan Sekarang</span>
              </Link>
              <Link
                href="/guru/ujian/kirim-soal"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition shadow-xs"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Generate & Kirim Soal Ujian</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {exams.map((u) => {
              const isPerBab =
                Boolean(u.bab_id) || /bab\s*\d+/i.test(u.judul);

              return (
                <div
                  key={u.id}
                  className={`saas-card rounded-3xl p-6 border bg-white flex flex-col justify-between space-y-5 shadow-xs hover:shadow-md transition duration-200 ${
                    isPerBab
                      ? "border-blue-200 hover:border-blue-400"
                      : "border-emerald-200 hover:border-emerald-400"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                            isPerBab
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {isPerBab ? "Ulangan Bab" : "Ulangan Harian"}
                        </span>
                        {u.mapel && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {u.mapel}
                          </span>
                        )}
                      </div>

                      <ExamStatusToggle ujianId={u.id} initialStatus={u.status} />
                    </div>

                    <h3 className="text-base font-black text-[#0F172A] line-clamp-2 leading-snug">
                      {u.judul}
                    </h3>

                    <p className="text-xs text-slate-500 line-clamp-2 font-medium">
                      {u.deskripsi ||
                        "Asesmen ulangan formatif yang dapat dipantau oleh Admin Sekolah."}
                    </p>

                    <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-slate-600 font-medium">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{u.durasi_menit} Menit</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-slate-400" />
                        <span>KKM: {u.passing_grade}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>{u.peserta_selesai} Selesai</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-blue-700 font-bold">
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>Rata-rata: {u.rata_rata_nilai}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <Link
                      href={`/guru/ujian/${u.id}/edit`}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5 transition shadow-xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Kelola</span>
                    </Link>

                    <Link
                      href={`/guru/ujian/${u.id}/live`}
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Pantau</span>
                    </Link>

                    <ScheduleToCalendarButton
                      defaults={{
                        judul: u.judul,
                        deskripsi:
                          u.deskripsi ||
                          `Pelaksanaan Ulangan (${u.durasi_menit} Menit, KKM ${u.passing_grade}).`,
                        kategori: "ujian",
                        tanggal: u.waktu_mulai
                          ? String(u.waktu_mulai).split("T")[0]
                          : undefined,
                        jam: `${u.durasi_menit} Menit`,
                        lokasi: "Ruang Ujian Online",
                        target_type: u.kelas?.id ? "kelas" : "all",
                        target_kelas_ids: u.kelas?.id ? [u.kelas.id] : [],
                      }}
                      className="py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                    />

                    <DeleteExamButton
                      ujianId={u.id}
                      judul={u.judul}
                      onDeleted={() =>
                        setExams((prev) => prev.filter((item) => item.id !== u.id))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {/* TAB 2: KIRIMAN SOAL UJIAN KE ADMIN SEKOLAH */}
      {activeTab === "kiriman" &&
        (loadingWorkflow ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
            <Loader2 className="w-7 h-7 text-purple-600 animate-spin mx-auto" />
          </div>
        ) : submissions.length === 0 ? (
          <div className="saas-card rounded-3xl p-12 text-center bg-white border border-slate-200 space-y-4">
            <Sparkles className="w-12 h-12 text-purple-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">
              Belum Ada Paket Soal Ujian yang Dikirim
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
              Susun soal ujian resmi (PTS / PAS / US) untuk kelas X, XI, atau
              XII menggunakan AI dari materi kelas Anda maupun input manual,
              lalu kirimkan ke Admin Sekolah agar diacak dan dipublikasi.
            </p>
            <Link
              href="/guru/ujian/kirim-soal"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition shadow-xs"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Generate & Kirim Soal Ujian ke Admin</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {submissions.map((sub) => {
              const isPublished = sub.status === "dipublikasi";
              const isRevisi = sub.status === "revisi";
              return (
                <div
                  key={sub.id}
                  className="bg-white rounded-3xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-2xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black">
                          {sub.kategori}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-black">
                          Kelas {tingkatToRoman(sub.tingkat)}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {sub.mapel}
                        </span>
                      </div>

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          isPublished
                            ? "bg-emerald-100 text-emerald-800"
                            : isRevisi
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {isPublished
                          ? "Dipublikasi Admin"
                          : isRevisi
                          ? "Perlu Revisi"
                          : "Menunggu Admin"}
                      </span>
                    </div>

                    <h3 className="text-base font-black text-slate-900">
                      {sub.judul}
                    </h3>
                    <p className="text-xs text-slate-600">
                      <strong>{sub.jumlah_soal} Butir Soal</strong>
                      {sub.jurusan_labels.length > 0
                        ? ` • Jurusan: ${sub.jurusan_labels.join(", ")}`
                        : " • Semua Jurusan"}
                    </p>

                    {sub.catatan_admin && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold">
                        Catatan Admin: {sub.catatan_admin}
                      </div>
                    )}

                    {isPublished && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold">
                        {sub.ujian_token && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono">
                            <Key className="w-3 h-3" /> Token: {sub.ujian_token}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800">
                          <Shuffle className="w-3 h-3" />
                          {sub.ujian_acak_soal ? "Soal Acak" : "Urut"} •{" "}
                          {sub.ujian_acak_opsi ? "Opsi Acak" : "Tetap"}
                        </span>
                      </div>
                    )}
                  </div>

                  {!isPublished && (
                    <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleDeleteSubmission(sub.id)}
                        disabled={deletingSubId === sub.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {deletingSubId === sub.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>Batalkan Kiriman</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {/* TAB 3: TUGAS PENGAWAS UJIAN (DITETAPKAN ADMIN SEKOLAH) */}
      {activeTab === "pengawas" &&
        (loadingWorkflow ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
            <Loader2 className="w-7 h-7 text-emerald-600 animate-spin mx-auto" />
          </div>
        ) : proctorDuties.length === 0 ? (
          <div className="saas-card rounded-3xl p-12 text-center bg-white border border-slate-200 space-y-3">
            <ShieldCheck className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">
              Belum Ada Jadwal Pengawas Ujian
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
              Ketika Admin Sekolah menugaskan Anda sebagai pengawas di ruangan
              ujian tertentu, jadwal beserta tombol Live Monitor Pengawas akan
              otomatis muncul di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {proctorDuties.map((duty) => (
              <div
                key={duty.id}
                className="bg-white rounded-3xl border border-emerald-200 p-5 flex flex-col justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                      <DoorOpen className="w-3.5 h-3.5" />
                      <span>{duty.ruangan_nama}</span>
                      {duty.ruangan_gedung ? ` • ${duty.ruangan_gedung}` : ""}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {duty.tanggal || "Jadwal Ujian"} • {duty.jam_mulai}–{duty.jam_selesai} WIB
                    </span>
                  </div>

                  <h3 className="text-base font-black text-slate-900">
                    {duty.ujian_judul}
                  </h3>
                  <p className="text-xs text-slate-600 font-medium">
                    Mapel: <strong>{duty.ujian_mapel}</strong> • Durasi:{" "}
                    <strong>{duty.ujian_durasi_menit} Menit</strong>
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    {duty.ujian_token && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono">
                        <Key className="w-3 h-3" /> Token: {duty.ujian_token}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200">
                      <Shuffle className="w-3 h-3" />
                      {duty.ujian_acak_soal ? "Soal Acak" : "Urut"} •{" "}
                      {duty.ujian_acak_opsi ? "Opsi Acak" : "Tetap"}
                    </span>
                  </div>

                  {duty.catatan && (
                    <p className="text-[11px] text-slate-500 italic">
                      Catatan Admin: {duty.catatan}
                    </p>
                  )}
                </div>

                <Link
                  href={`/guru/ujian/${duty.ujian_id}/live`}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 transition shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Buka Live Monitor Pengawas</span>
                </Link>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
