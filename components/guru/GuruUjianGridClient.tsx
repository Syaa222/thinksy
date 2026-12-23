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
  Lock,
  CheckCircle2,
  Info,
} from "lucide-react";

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

interface TeacherAssignment {
  mapel: string;
  tingkat: number;
  jurusan_id: string | null;
  jurusan_kode: string;
  jurusan_nama: string;
  source: string;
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

const ROOM_CONFIGS = [
  {
    tingkat: 10 as const,
    roman: "X",
    title: "Room Ujian Kelas X",
    subtitle: "Tingkat 10 (Fase E)",
    accentBg: "bg-blue-50",
    accentBorder: "border-blue-200",
    accentBadge: "bg-blue-600 text-white",
    accentBtn: "bg-blue-600 hover:bg-blue-700 text-white",
    accentText: "text-blue-700",
  },
  {
    tingkat: 11 as const,
    roman: "XI",
    title: "Room Ujian Kelas XI",
    subtitle: "Tingkat 11 (Fase F)",
    accentBg: "bg-purple-50",
    accentBorder: "border-purple-200",
    accentBadge: "bg-purple-600 text-white",
    accentBtn: "bg-purple-600 hover:bg-purple-700 text-white",
    accentText: "text-purple-700",
  },
  {
    tingkat: 12 as const,
    roman: "XII",
    title: "Room Ujian Kelas XII",
    subtitle: "Tingkat 12 (Fase F)",
    accentBg: "bg-emerald-50",
    accentBorder: "border-emerald-200",
    accentBadge: "bg-emerald-600 text-white",
    accentBtn: "bg-emerald-600 hover:bg-emerald-700 text-white",
    accentText: "text-emerald-700",
  },
];

export default function GuruUjianGridClient({
  initialExams,
}: {
  initialExams: GuruExamCardItem[];
}) {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams?.get("tab");
  const [activeTab, setActiveTab] = useState<"kiriman" | "ulangan" | "pengawas">(
    initialTabParam === "ulangan"
      ? "ulangan"
      : initialTabParam === "pengawas"
      ? "pengawas"
      : "kiriman"
  );
  const [exams, setExams] = useState<GuruExamCardItem[]>(initialExams);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [assignedTingkats, setAssignedTingkats] = useState<number[]>([]);
  const [hasExplicitAssignments, setHasExplicitAssignments] = useState(false);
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
        setAssignments(Array.isArray(data.assignments) ? data.assignments : []);
        setAssignedTingkats(
          Array.isArray(data.assignedTingkats) ? data.assignedTingkats : []
        );
        setHasExplicitAssignments(Boolean(data.hasExplicitAssignments));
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
      {/* 3 Tab Navigasi Ruang CBT Guru + Aksi Utama */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl p-2 border border-slate-200/90 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("kiriman")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === "kiriman"
                ? "bg-purple-700 text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Send className="w-4 h-4" />
            <span>Room Ujian X / XI / XII ({submissions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ulangan")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === "ulangan"
                ? "bg-[#0F172A] text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Ulangan Saya ({exams.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("pengawas")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === "pengawas"
                ? "bg-emerald-700 text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Pengawas Ujian ({proctorDuties.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/guru/ujian/create?tipe=ulangan"
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Ulangan</span>
          </Link>
          <Link
            href="/guru/ujian/kirim-soal"
            className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>Generate & Kirim Soal Ujian</span>
          </Link>
        </div>
      </div>

      {/* ================================================================ */}
      {/* TAB 1 (DEFAULT): 3 ROOM TINGKAT (KELAS X, XI, XII) UPLOAD SOAL   */}
      {/* ================================================================ */}
      {activeTab === "kiriman" && (
        <div className="space-y-4">
          {!loadingWorkflow && !hasExplicitAssignments && (
            <div className="p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200 text-blue-900 text-xs font-semibold flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                Admin Sekolah belum menetapkan tingkat ajar spesifik untuk akun
                Anda di menu <strong>Data Guru</strong>, sehingga sementara
                ketiga Room (<strong>Kelas X, XI, dan XII</strong>) terbuka.
                Begitu Admin menentukan tingkat yang Anda ampu, room tingkat
                lain akan otomatis terkunci.
              </span>
            </div>
          )}

          {loadingWorkflow ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
              <Loader2 className="w-7 h-7 text-purple-600 animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-500 mt-2">
                Memuat Room Ujian Kelas X, XI, dan XII...
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {ROOM_CONFIGS.map((room) => {
                const isAllowed =
                  !hasExplicitAssignments ||
                  assignedTingkats.includes(room.tingkat);
                const roomAssigns = assignments.filter(
                  (a) => Number(a.tingkat) === room.tingkat
                );
                const roomSubs = submissions.filter(
                  (s) => Number(s.tingkat) === room.tingkat
                );
                const publishedCount = roomSubs.filter(
                  (s) => s.status === "dipublikasi"
                ).length;

                return (
                  <div
                    key={room.tingkat}
                    className={`rounded-3xl border bg-white flex flex-col justify-between overflow-hidden shadow-2xs transition ${
                      isAllowed
                        ? `${room.accentBorder} hover:shadow-md`
                        : "border-slate-200 opacity-75"
                    }`}
                  >
                    <div>
                      {/* Room Header Banner */}
                      <div
                        className={`p-5 border-b ${
                          isAllowed
                            ? `${room.accentBg} ${room.accentBorder}`
                            : "bg-slate-100 border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-black ${
                              isAllowed
                                ? room.accentBadge
                                : "bg-slate-400 text-white"
                            }`}
                          >
                            Kelas {room.roman}
                          </span>

                          {isAllowed ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/90 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Akses Terbuka</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-slate-500 border border-slate-300 text-[10px] font-extrabold">
                              <Lock className="w-3 h-3" />
                              <span>Tidak Mengajar</span>
                            </span>
                          )}
                        </div>

                        <h2 className="text-lg font-black text-slate-900 mt-3">
                          {room.title}
                        </h2>
                        <p className="text-xs text-slate-600 font-medium">
                          {room.subtitle} • {roomSubs.length} Paket Soal •{" "}
                          {publishedCount} Dipublikasi Admin
                        </p>

                        {/* Mapel & Jurusan yang diampu di tingkat ini */}
                        {roomAssigns.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-3">
                            {roomAssigns.map((a, idx) => (
                              <span
                                key={`${a.mapel}-${a.jurusan_kode}-${idx}`}
                                className="px-2 py-0.5 rounded-lg bg-white/90 border border-slate-200 text-[10px] font-bold text-slate-700"
                              >
                                {a.mapel}
                                {a.jurusan_kode ? ` (${a.jurusan_kode})` : ""}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Daftar Paket Soal di Room Tingkat Ini */}
                      <div className="p-4 space-y-2.5">
                        {!isAllowed ? (
                          <div className="p-5 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-1.5">
                            <Lock className="w-6 h-6 text-slate-300 mx-auto" />
                            <p className="text-xs font-bold text-slate-500">
                              Room Kelas {room.roman} Terkunci
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Anda tidak ditugaskan mengajar pada tingkat{" "}
                              {room.roman}. Hubungi Admin Sekolah jika ada
                              perubahan penugasan.
                            </p>
                          </div>
                        ) : roomSubs.length === 0 ? (
                          <div className="p-5 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-1">
                            <p className="text-xs font-bold text-slate-600">
                              Belum ada soal dikirim untuk Kelas {room.roman}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Klik tombol di bawah untuk generate soal dari
                              materi atau input manual.
                            </p>
                          </div>
                        ) : (
                          roomSubs.map((sub) => {
                            const isPub = sub.status === "dipublikasi";
                            const isRev = sub.status === "revisi";
                            return (
                              <div
                                key={sub.id}
                                className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1 flex-wrap">
                                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-black">
                                      {sub.kategori}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 text-[10px] font-bold">
                                      {sub.mapel}
                                    </span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                      isPub
                                        ? "bg-emerald-100 text-emerald-800"
                                        : isRev
                                        ? "bg-rose-100 text-rose-800"
                                        : "bg-amber-100 text-amber-900"
                                    }`}
                                  >
                                    {isPub
                                      ? "Dipublikasi"
                                      : isRev
                                      ? "Revisi"
                                      : "Menunggu"}
                                  </span>
                                </div>

                                <div className="text-xs font-black text-slate-900 leading-snug">
                                  {sub.judul}
                                </div>

                                <div className="text-[11px] text-slate-500 font-medium">
                                  {sub.jumlah_soal} Soal
                                  {sub.jurusan_labels.length > 0
                                    ? ` • ${sub.jurusan_labels.join(", ")}`
                                    : " • Semua Jurusan"}
                                </div>

                                {sub.catatan_admin && (
                                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-900">
                                    Admin: {sub.catatan_admin}
                                  </div>
                                )}

                                {isPub && sub.ujian_token && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono">
                                      <Key className="w-2.5 h-2.5" />{" "}
                                      {sub.ujian_token}
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800">
                                      <Shuffle className="w-2.5 h-2.5" />
                                      {sub.ujian_acak_soal ? "Acak" : "Urut"}
                                    </span>
                                  </div>
                                )}

                                {!isPub && (
                                  <div className="flex items-center justify-end gap-3 pt-1">
                                    <Link
                                      href={`/guru/ujian/kirim-soal?editId=${sub.id}&tingkat=${sub.tingkat}`}
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:underline"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      <span>{isRev ? "Perbaiki & Kirim Ulang" : "Edit Soal"}</span>
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteSubmission(sub.id)
                                      }
                                      disabled={deletingSubId === sub.id}
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 hover:underline cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Hapus</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Footer Action Button */}
                    <div className="p-4 pt-0">
                      {isAllowed ? (
                        <Link
                          href={`/guru/ujian/kirim-soal?tingkat=${room.tingkat}`}
                          className={`w-full py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition shadow-xs ${room.accentBtn}`}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          <span>Generate & Upload Soal Kelas {room.roman}</span>
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2.5 px-4 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold flex items-center justify-center gap-2 cursor-not-allowed"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Hanya untuk Pengampu Kelas {room.roman}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: ULANGAN HARIAN SAYA                                       */}
      {/* ================================================================ */}
      {activeTab === "ulangan" &&
        (exams.length === 0 ? (
          <div className="saas-card rounded-3xl p-12 text-center bg-white border border-slate-200 space-y-4">
            <Clock className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">
              Belum Ada Ulangan Harian Dibuat
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
              Guru dapat membuat Ulangan Harian sendiri di sini (aktivitasnya
              otomatis terpantau oleh Admin Sekolah).
            </p>
            <Link
              href="/guru/ujian/create?tipe=ulangan"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Ulangan Sekarang</span>
            </Link>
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

      {/* ================================================================ */}
      {/* TAB 3: TUGAS PENGAWAS UJIAN (DITETAPKAN ADMIN SEKOLAH)           */}
      {/* ================================================================ */}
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
                      {duty.tanggal || "Jadwal Ujian"} • {duty.jam_mulai}–
                      {duty.jam_selesai} WIB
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
                  href={`/guru/ujian/${duty.ujian_id}/live?ruangan=${encodeURIComponent(duty.ruangan_nama || "")}`}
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
