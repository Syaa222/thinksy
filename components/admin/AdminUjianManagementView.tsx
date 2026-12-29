"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  FileCheck2,
  Shuffle,
  ShieldCheck,
  Eye,
  Check,
  Loader2,
  AlertCircle,
  RefreshCw,
  DoorOpen,
  Users,
  Clock,
  Key,
  Send,
  Trash2,
  X,
  BookOpen,
  RotateCcw,
  Plus,
  ArrowLeft,
  ArrowRight,
  IdCard,
} from "lucide-react";
import { tingkatToRoman } from "@/lib/jurusan-kelas-utils";
import AdminRuangUjianLivePanel from "@/components/admin/AdminRuangUjianLivePanel";

interface SubmissionItem {
  id: string;
  guru_id: string;
  guru_nama: string;
  judul: string;
  deskripsi: string;
  mapel: string;
  kategori: string;
  tingkat: number;
  jurusan_labels: string[];
  sumber_materi: string;
  soal_json: any[];
  jumlah_soal: number;
  status: string;
  catatan_admin: string;
  ujian_id: string | null;
  ujian_status: string | null;
  ujian_token: string | null;
  ujian_acak_soal: boolean;
  ujian_acak_opsi: boolean;
  dibuat_pada: string;
}

interface ExamRecord {
  id: string;
  judul: string;
  mapel: string;
  tipe: string;
  tingkat?: number;
  durasi_menit: number;
  passing_grade: number;
  status: string;
  token: string;
  acak_soal: boolean;
  acak_opsi: boolean;
  nama_kelas: string;
  guru_nama: string;
  peserta_total: number;
  peserta_sedang: number;
  peserta_selesai: number;
  peserta_terkunci: number;
  rata_rata_nilai: number;
  jumlah_pengawas: number;
  dibuat_pada: string;
}

interface ProctorItem {
  id: string;
  ujian_id: string;
  ujian_judul: string;
  ujian_mapel: string;
  ujian_status: string;
  ujian_token: string;
  ruangan_id: string | null;
  ruangan_nama: string;
  ruangan_gedung: string;
  guru_id: string;
  guru_nama: string;
  tanggal: string | null;
  jam_mulai: string;
  jam_selesai: string;
  catatan: string;
}

interface RoomOption {
  id: string;
  nama_ruangan: string;
  kode_ruangan: string;
  gedung: string;
  kapasitas: number;
  tingkat_ujian?: number;
  jurusan_ujian?: string;
  siswa_ids?: string[];
  peserta_list?: StudentOption[];
}

interface TeacherOption {
  id: string;
  nama_lengkap: string;
  email: string;
}

interface StudentOption {
  id: string;
  nama_lengkap: string;
  nisn: string;
  foto_url?: string | null;
  nama_kelas: string;
  tingkat: 10 | 11 | 12;
  jurusan_kode: string;
  status_pembayaran_ujian?: "lunas" | "dispensasi" | "belum_lunas";
  kartu_ujian_aktif?: boolean;
}

interface ClassOption {
  id: string;
  nama_kelas: string;
  tingkat: number;
}

export default function AdminUjianManagementView() {
  const [activeTab, setActiveTab] = useState<
    "live" | "kiriman" | "ruangan" | "pengawas" | "kartu"
  >("live");
  const [selectedRoomTingkat, setSelectedRoomTingkat] = useState<
    10 | 11 | 12
  >(10);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [publishedExams, setPublishedExams] = useState<ExamRecord[]>([]);
  const [proctors, setProctors] = useState<
    Array<
      ProctorItem & {
        tingkat?: number;
        jurusan_kode?: string;
        siswa_ids?: string[];
        peserta_list?: StudentOption[];
      }
    >
  >([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modal Publish Kiriman Soal -> Room Ujian Resmi
  const [publishingSub, setPublishingSub] = useState<SubmissionItem | null>(
    null
  );
  const [pubJudul, setPubJudul] = useState("");
  const [pubDurasi, setPubDurasi] = useState(90);
  const [pubPassing, setPubPassing] = useState(75);
  const [pubToken, setPubToken] = useState("");
  const [pubKelasId, setPubKelasId] = useState("");
  const [pubWaktuMulai, setPubWaktuMulai] = useState("");
  const [pubWaktuBerakhir, setPubWaktuBerakhir] = useState("");
  const [pubAcakSoal, setPubAcakSoal] = useState(true);
  const [pubAcakOpsi, setPubAcakOpsi] = useState(true);
  const [pubTampilkanNilai, setPubTampilkanNilai] = useState(true);
  const [pubSaving, setPubSaving] = useState(false);

  // Modal Minta Revisi (pengganti window.prompt)
  const [revisingSub, setRevisingSub] = useState<SubmissionItem | null>(null);
  const [revisiNote, setRevisiNote] = useState("");
  const [revisiSaving, setRevisiSaving] = useState(false);

  // Preview soal modal
  const [previewSub, setPreviewSub] = useState<SubmissionItem | null>(null);

  // Form Tambah Penugasan Pengawas & Ruangan
  const [procUjianId, setProcUjianId] = useState("");
  const [procGuruId, setProcGuruId] = useState("");
  const [procRuanganId, setProcRuanganId] = useState("");
  const [procTanggal, setProcTanggal] = useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [procJamMulai, setProcJamMulai] = useState("07:30");
  const [procJamSelesai, setProcJamSelesai] = useState("09:00");
  const [procCatatan, setProcCatatan] = useState("");
  const [procTingkat, setProcTingkat] = useState<10 | 11 | 12>(10);
  const [procJurusan, setProcJurusan] = useState<string>("SEMUA");
  const [procSelectedStudentIds, setProcSelectedStudentIds] = useState<string[]>([]);
  const [procSaving, setProcSaving] = useState(false);

  // Modal Input / Atur Siswa per Ruangan (Tab Ruangan & Peserta)
  const [editingRoom, setEditingRoom] = useState<RoomOption | null>(null);
  const [roomTingkatFilter, setRoomTingkatFilter] = useState<"all" | 10 | 11 | 12>("all");
  const [roomJurusanFilter, setRoomJurusanFilter] = useState<string>("SEMUA");
  const [roomSearch, setRoomSearch] = useState("");
  const [roomSelectedIds, setRoomSelectedIds] = useState<string[]>([]);
  const [roomModalTab, setRoomModalTab] = useState<"terdaftar" | "tambah">("terdaftar");
  const [roomSaving, setRoomSaving] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/ujian", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat data ujian.");
      setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
      setPublishedExams(
        Array.isArray(data.publishedExams) ? data.publishedExams : []
      );
      setStudents(Array.isArray(data.students) ? data.students : []);
      setProctors(Array.isArray(data.proctors) ? data.proctors : []);
      setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      setTeachers(Array.isArray(data.teachers) ? data.teachers : []);
      setClasses(Array.isArray(data.classes) ? data.classes : []);

      if (
        Array.isArray(data.publishedExams) &&
        data.publishedExams.length > 0
      ) {
        setProcUjianId((prev) => prev || data.publishedExams[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat manajemen ujian & soal.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openPublishModal = (sub: SubmissionItem) => {
    setPublishingSub(sub);
    setPubJudul(
      `${sub.kategori || "PTS"} ${sub.mapel} Kelas ${tingkatToRoman(sub.tingkat)}`
    );
    setPubDurasi(90);
    setPubPassing(75);
    const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
    setPubToken(`${(sub.kategori || "UJN").slice(0, 3).toUpperCase()}-${rand}`);
    setPubKelasId("");
    const nowDt = new Date();
    const endDt = new Date(nowDt.getTime() + 7 * 24 * 60 * 60 * 1000);
    const toLocalInput = (d: Date) => {
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    setPubWaktuMulai(toLocalInput(nowDt));
    setPubWaktuBerakhir(toLocalInput(endDt));
    setPubAcakSoal(true);
    setPubAcakOpsi(true);
    setPubTampilkanNilai(true);
  };

  const handlePublishSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishingSub) return;
    setPubSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/ujian", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish_submission",
          submissionId: publishingSub.id,
          judul: pubJudul.trim(),
          durasi_menit: pubDurasi,
          passing_grade: pubPassing,
          token: pubToken.trim().toUpperCase(),
          kelas_id: pubKelasId || null,
          waktu_mulai: pubWaktuMulai ? new Date(pubWaktuMulai).toISOString() : undefined,
          waktu_berakhir: pubWaktuBerakhir ? new Date(pubWaktuBerakhir).toISOString() : undefined,
          acak_soal: pubAcakSoal,
          acak_opsi: pubAcakOpsi,
          tampilkan_nilai: pubTampilkanNilai,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mempublikasi ujian.");
      showToast(data.message || "Room ujian berhasil dipublikasi.");
      setPublishingSub(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal mempublikasi ujian.");
    } finally {
      setPubSaving(false);
    }
  };

  const openRevisionModal = (sub: SubmissionItem) => {
    setRevisingSub(sub);
    setRevisiNote(
      sub.catatan_admin ||
        "Mohon lengkapi kunci jawaban atau periksa kembali butir soal."
    );
  };

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisingSub) return;
    setRevisiSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/ujian", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_revision",
          submissionId: revisingSub.id,
          catatan_admin: revisiNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal meminta revisi.");
      showToast(data.message || "Permintaan revisi dikirim.");
      setRevisingSub(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal meminta revisi.");
    } finally {
      setRevisiSaving(false);
    }
  };

  const handleToggleExamField = async (
    exam: ExamRecord,
    patch: { acak_soal?: boolean; acak_opsi?: boolean; status?: string }
  ) => {
    try {
      const res = await fetch("/api/admin/ujian", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_exam",
          ujianId: exam.id,
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui ujian.");
      showToast(data.message || "Pengaturan ujian diperbarui.");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memperbarui ujian.");
    }
  };

  const handleAssignProctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procUjianId || !procGuruId || !procRuanganId) {
      setErrorMsg("Pilih Room Ujian, Ruangan, dan Guru Pengawas.");
      return;
    }
    setProcSaving(true);
    setErrorMsg(null);
    try {
      const selectedRoomObj = rooms.find((r) => r.id === procRuanganId);
      const inheritedSiswaIds = Array.isArray(selectedRoomObj?.siswa_ids)
        ? selectedRoomObj!.siswa_ids!
        : procSelectedStudentIds;
      const inheritedTingkat = selectedRoomObj?.tingkat_ujian || procTingkat;
      const inheritedJurusan = selectedRoomObj?.jurusan_ujian || procJurusan;

      const res = await fetch("/api/admin/ujian", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_proctor",
          ujian_id: procUjianId,
          guru_id: procGuruId,
          ruangan_id: procRuanganId,
          tanggal: procTanggal || null,
          jam_mulai: procJamMulai,
          jam_selesai: procJamSelesai,
          catatan: procCatatan.trim(),
          tingkat: inheritedTingkat,
          jurusan_kode: inheritedJurusan,
          siswa_ids: inheritedSiswaIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menugaskan pengawas.");
      showToast(data.message || "Pengawas ujian berhasil ditugaskan.");
      setProcGuruId("");
      setProcCatatan("");
      setProcSelectedStudentIds([]);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menugaskan pengawas.");
    } finally {
      setProcSaving(false);
    }
  };

  const openRoomStudentsModal = (room: RoomOption) => {
    const existingIds = Array.isArray(room.siswa_ids) ? room.siswa_ids : [];
    setEditingRoom(room);
    setRoomSelectedIds(existingIds);
    setRoomModalTab(existingIds.length > 0 ? "terdaftar" : "tambah");
    setRoomTingkatFilter("all");
    setRoomJurusanFilter("SEMUA");
    setRoomSearch("");
  };

  const handleSaveRoomStudents = async () => {
    if (!editingRoom) return;
    setRoomSaving(true);
    setErrorMsg(null);
    try {
      const firstSelected = students.find((s) => roomSelectedIds.includes(s.id));
      const derivedTingkat =
        roomTingkatFilter !== "all"
          ? roomTingkatFilter
          : firstSelected?.tingkat || editingRoom.tingkat_ujian || 10;
      const derivedJurusan =
        roomJurusanFilter !== "SEMUA"
          ? roomJurusanFilter
          : firstSelected?.jurusan_kode || editingRoom.jurusan_ujian || "SEMUA";

      const res = await fetch("/api/admin/ujian", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_room_students",
          ruangan_id: editingRoom.id,
          siswa_ids: roomSelectedIds,
          tingkat_ujian: derivedTingkat,
          jurusan_ujian: derivedJurusan,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan peserta ruangan.");
      showToast(data.message || "Peserta ruangan berhasil disimpan.");
      setEditingRoom(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menyimpan peserta ruangan.");
    } finally {
      setRoomSaving(false);
    }
  };

  const handleQuickRemoveStudentFromRoom = async (
    room: RoomOption,
    studentId: string
  ) => {
    const nextIds = (room.siswa_ids || []).filter((id) => id !== studentId);
    try {
      const res = await fetch("/api/admin/ujian", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_room_students",
          ruangan_id: room.id,
          siswa_ids: nextIds,
          tingkat_ujian: room.tingkat_ujian || 10,
          jurusan_ujian: room.jurusan_ujian || "SEMUA",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengeluarkan siswa.");
      showToast("Siswa dihapus dari ruangan.");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal mengeluarkan siswa.");
    }
  };

  const handleDeleteProctor = async (proctorId: string) => {
    if (!window.confirm("Hapus penugasan guru pengawas ujian ini?")) return;
    try {
      const res = await fetch(`/api/admin/ujian?proctorId=${proctorId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus pengawas.");
      showToast(data.message || "Penugasan pengawas dihapus.");
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menghapus pengawas.");
    }
  };

  const pendingCount = submissions.filter(
    (s) => s.status === "menunggu_admin"
  ).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#041E49] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold border border-blue-400/30">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2 border border-slate-200/80">
        <button
          type="button" onClick={() => setActiveTab("live")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "live"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Key className="w-4 h-4" />
          <span>Ruang Ujian & Token Live ({publishedExams.length})</span>
        </button>

        <button
          type="button" onClick={() => setActiveTab("kiriman")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "kiriman"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Shuffle className="w-4 h-4" />
          <span>Kiriman Soal Guru ({submissions.length})</span>
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#5574EA] hover:bg-[#4361D6] text-white text-[10px] font-black">
              {pendingCount} Baru
            </span>
          )}
        </button>

        <button
          type="button" onClick={() => setActiveTab("ruangan")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "ruangan"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <DoorOpen className="w-4 h-4" />
          <span>Ruangan & Peserta ({rooms.length})</span>
        </button>

        <button
          type="button" onClick={() => setActiveTab("pengawas")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "pengawas"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Pengawas Ujian ({proctors.length})</span>
        </button>

        <button
          type="button" onClick={() => setActiveTab("kartu")}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === "kartu"
              ? "bg-[#0F172A] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <IdCard className="w-4 h-4" />
          <span>Kartu Ujian Siswa ({students.length})</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button" onClick={() => setErrorMsg(null)}
            className="p-1 text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === "live" ? (
        <AdminRuangUjianLivePanel mode="live" onToast={showToast} />
      ) : activeTab === "kartu" ? (
        <AdminRuangUjianLivePanel mode="kartu" onToast={showToast} />
      ) : loading ? (
        <div className="py-16 text-center space-y-2.5 bg-white rounded-3xl border border-slate-200/80">
          <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500"> Memuat data kiriman soal, room ujian, dan jadwal pengawas...
          </p>
        </div>
      ) : activeTab === "kiriman" ? (
        <div className="space-y-5">
          {/* Switcher Langsung Kelas X / XI / XII dengan Badge Menunggu */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {([
                {
                  tingkat: 10 as const,
                  roman: "X",
                  activeClass: "bg-blue-600 text-white border-blue-600 shadow-2xs",
                },
                {
                  tingkat: 11 as const,
                  roman: "XI",
                  activeClass: "bg-blue-600 text-white border-blue-600 shadow-2xs",
                },
                {
                  tingkat: 12 as const,
                  roman: "XII",
                  activeClass: "bg-blue-600 text-white border-blue-600 shadow-2xs",
                },
              ]).map((r) => {
                const roomSubs = submissions.filter(
                  (s) => Number(s.tingkat) === r.tingkat
                );
                const waiting = roomSubs.filter(
                  (s) => s.status === "menunggu_admin"
                ).length;
                const isActive = selectedRoomTingkat === r.tingkat;

                return (
                  <button
                    key={r.tingkat}
                    type="button" onClick={() => setSelectedRoomTingkat(r.tingkat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black border transition cursor-pointer inline-flex items-center gap-2 ${
                      isActive
                        ? r.activeClass
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>Room Ujian Kelas {r.roman} ({roomSubs.length})</span>
                    {waiting > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-blue-100 text-blue-900 border border-blue-200"
                        }`}
                      >
                        {waiting} Menunggu
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="text-xs font-bold text-slate-500"> Dipublikasi:{" "}
              <strong className="text-slate-900">
                {
                  publishedExams.filter(
                    (ex) => Number(ex.tingkat || 10) === selectedRoomTingkat
                  ).length
                }
              </strong>{" "}
              Ujian
            </div>
          </div>

          {/* Kiriman Soal Guru khusus Tingkat Ini */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900"> Kiriman Paket Soal Guru — Kelas{" "}
                  {tingkatToRoman(selectedRoomTingkat)}
                </h3>
                <p className="text-xs text-slate-500"> Periksa butir soal kiriman guru, lalu klik{" "}
                  <strong>Acak & Publish Ujian</strong> untuk menerbitkan room
                  ujian ke siswa Kelas {tingkatToRoman(selectedRoomTingkat)}.
                </p>
              </div>

              {submissions.filter(
                (s) => Number(s.tingkat) === selectedRoomTingkat
              ).length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs font-semibold text-slate-500"> Belum ada kiriman soal dari guru untuk{" "}
                  <strong>Kelas {tingkatToRoman(selectedRoomTingkat)}</strong>.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {submissions
                    .filter((s) => Number(s.tingkat) === selectedRoomTingkat)
                    .map((sub) => {
                  const isPublished = sub.status === "dipublikasi";
                  const isRevisi = sub.status === "revisi";
                  return (
                    <div
                      key={sub.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-bold text-slate-500">
                            {sub.kategori} • {sub.mapel}
                            {sub.jurusan_labels.length > 0
                              ? ` • ${sub.jurusan_labels.join(", ")}`
                              : ""}
                          </span>

                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              isPublished
                                ? "bg-emerald-100 text-emerald-800"
                                : isRevisi
                                ? "bg-rose-100 text-rose-800"
                                : "bg-blue-100 text-blue-900"
                            }`}
                          >
                            {isPublished
                              ? "Dipublikasi"
                              : isRevisi
                              ? "Perlu Revisi"
                              : "Menunggu Admin"}
                          </span>
                        </div>

                        <h3 className="text-sm font-black text-slate-900">
                          {sub.judul}
                        </h3>
                        <p className="text-xs text-slate-600"> Guru: <strong>{sub.guru_nama}</strong> •{" "}
                          <strong>{sub.jumlah_soal} Butir Soal</strong>
                          {sub.sumber_materi ? ` • Sumber: ${sub.sumber_materi}` : ""}
                        </p>

                        {isRevisi && sub.catatan_admin && (
                          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-800"> Catatan Revisi: &ldquo;{sub.catatan_admin}&rdquo;
                          </div>
                        )}

                        {isPublished && sub.ujian_token && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold text-emerald-800">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200">
                              <Key className="w-3 h-3" /> Token: {sub.ujian_token}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800">
                              <Shuffle className="w-3 h-3" />
                              {sub.ujian_acak_soal ? "Soal Acak" : "Urut"} •{" "}
                              {sub.ujian_acak_opsi ? "Opsi Acak" : "Opsi Tetap"}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
                        <button
                          type="button" onClick={() => setPreviewSub(sub)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat Soal</span>
                        </button>

                        {!isPublished && (
                          <>
                            <button
                              type="button" onClick={() => openPublishModal(sub)}
                              className="px-3.5 py-1.5 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Shuffle className="w-3.5 h-3.5" />
                              <span>Acak & Publish Ujian</span>
                            </button>
                            <button
                              type="button" onClick={() => openRevisionModal(sub)}
                              className="px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Minta Revisi</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

            {/* Room Ujian Resmi Terpublikasi khusus Tingkat Ini */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900"> Ujian Resmi Terpublikasi — Kelas{" "}
                  {tingkatToRoman(selectedRoomTingkat)} (
                  {
                    publishedExams.filter(
                      (ex) => Number(ex.tingkat || 10) === selectedRoomTingkat
                    ).length
                  }
                  )
                </h3>
                <p className="text-xs text-slate-500"> Kontrol status acak soal, acak pilihan ganda, dan buka/tutup
                  akses ujian resmi untuk siswa Kelas{" "}
                  {tingkatToRoman(selectedRoomTingkat)}.
                </p>
              </div>

              {publishedExams.filter(
                (ex) => Number(ex.tingkat || 10) === selectedRoomTingkat
              ).length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs font-semibold text-slate-500"> Belum ada ujian resmi yang dipublikasi pada Room Kelas{" "}
                  {tingkatToRoman(selectedRoomTingkat)}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                        <th className="py-2.5 pr-3 font-extrabold">Ujian & Mapel</th>
                        <th className="py-2.5 px-3 font-extrabold">Token & Durasi</th>
                        <th className="py-2.5 px-3 font-extrabold">Pengacakan</th>
                        <th className="py-2.5 px-3 font-extrabold">Peserta</th>
                        <th className="py-2.5 pl-3 font-extrabold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {publishedExams
                        .filter(
                          (ex) => Number(ex.tingkat || 10) === selectedRoomTingkat
                        )
                        .map((ex) => (
                      <tr key={ex.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-slate-900">{ex.judul}</div>
                          <div className="text-[11px] text-slate-500">
                            {ex.mapel} • Pembuat Soal: {ex.guru_nama} • {ex.jumlah_pengawas} Pengawas
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-800">
                            {ex.token || "-"}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {ex.durasi_menit} menit
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button" onClick={() => handleToggleExamField(ex, {
                                  acak_soal: !ex.acak_soal,
                                })
                              }
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                ex.acak_soal
                                  ? "bg-blue-50 text-blue-800 border-blue-200"
                                  : "bg-slate-50 text-slate-500 border-slate-200"
                              }`}
                            > Soal: {ex.acak_soal ? "Acak" : "Urut"}
                            </button>
                            <button
                              type="button" onClick={() => handleToggleExamField(ex, {
                                  acak_opsi: !ex.acak_opsi,
                                })
                              }
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                ex.acak_opsi
                                  ? "bg-blue-50 text-blue-800 border-blue-200"
                                  : "bg-slate-50 text-slate-500 border-slate-200"
                              }`}
                            > Opsi: {ex.acak_opsi ? "Acak" : "Tetap"}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-800">
                            {ex.peserta_selesai}/{ex.peserta_total} selesai
                          </div>
                          {ex.peserta_sedang > 0 && (
                            <div className="text-[10px] text-blue-600 font-semibold">
                              {ex.peserta_sedang} sedang mengerjakan
                            </div>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button" onClick={() => handleToggleExamField(ex, {
                                status:
                                  ex.status === "dipublikasi"
                                    ? "ditutup"
                                    : "dipublikasi",
                              })
                            }
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                              ex.status === "dipublikasi"
                                ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                            }`}
                          >
                            {ex.status === "dipublikasi" ? "Aktif (Tutup)" : "Ditutup (Buka)"}
                          </button>
                        </td>
                      </tr>
                    ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
      ) : activeTab === "ruangan" ? (
        /* ============================================================== */
        /* TAB 3: RUANGAN & PESERTA (NORMAL SCREEN DETAIL + CARD PROFIL)  */
        /* ============================================================== */
        editingRoom ? (() => {
          const q = roomSearch.trim().toLowerCase();
          const selectedStudents = students.filter((st) =>
            roomSelectedIds.includes(st.id)
          );
          const candidates = students.filter((st) => {
            if (roomTingkatFilter !== "all" && st.tingkat !== roomTingkatFilter)
              return false;
            if (roomJurusanFilter !== "SEMUA" && st.jurusan_kode !== roomJurusanFilter)
              return false;
            if (!q) return true;
            return (
              st.nama_lengkap.toLowerCase().includes(q) ||
              st.nisn.toLowerCase().includes(q) ||
              st.nama_kelas.toLowerCase().includes(q)
            );
          });
          const toggleId = (sid: string) => {
            setRoomSelectedIds((prev) =>
              prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]
            );
          };
          const cap = Math.max(1, editingRoom.kapasitas || 36);
          const activeCardsCount = selectedStudents.filter(
            (s) => s.kartu_ujian_aktif
          ).length;

          return (
            <div className="space-y-5">
              {/* Header Normal Screen Ruangan */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setEditingRoom(null)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali</span>
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base sm:text-lg font-black text-slate-900 truncate">
                        {editingRoom.nama_ruangan}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#5574EA] border border-blue-200 text-[11px] font-black">
                        {roomSelectedIds.length} / {cap} Siswa
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                        {activeCardsCount} Kartu Aktif
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {editingRoom.gedung ? `${editingRoom.gedung} • ` : ""}
                      Daftar peserta yang dipisahkan ke ruangan ini beserta status kartu ujiannya.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setRoomModalTab("terdaftar")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        roomModalTab === "terdaftar"
                          ? "bg-white text-[#5574EA] shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Peserta Ruangan ({roomSelectedIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoomModalTab("tambah")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        roomModalTab === "tambah"
                          ? "bg-white text-[#5574EA] shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      + Tambah / Pilih Siswa
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={roomSaving}
                    onClick={handleSaveRoomStudents}
                    className="px-4 py-2 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    {roomSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Simpan Perubahan</span>
                  </button>
                </div>
              </div>

              {roomModalTab === "terdaftar" ? (
                selectedStudents.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3">
                    <Users className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">
                      Belum ada siswa di {editingRoom.nama_ruangan}
                    </p>
                    <p className="text-xs text-slate-500">
                      Klik tombol di bawah untuk memilih siswa dari database sekolah.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRoomModalTab("tambah")}
                      className="px-5 py-2.5 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold cursor-pointer"
                    >
                      + Pilih Siswa Sekarang
                    </button>
                  </div>
                ) : (
                  /* GRID CARD PROFIL SISWA (NORMAL SCREEN) */
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {selectedStudents.map((st, idx) => {
                      const initials = (st.nama_lengkap || "S")
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0])
                        .join("")
                        .toUpperCase();

                      return (
                        <div
                          key={st.id}
                          className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:shadow-sm transition flex flex-col justify-between gap-3.5 relative"
                        >
                          <button
                            type="button"
                            onClick={() => toggleId(st.id)}
                            title="Keluarkan dari ruangan"
                            className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>

                          <div className="flex items-center gap-3 pr-6">
                            <div className="w-13 h-13 rounded-2xl overflow-hidden bg-blue-50 border border-blue-200 shrink-0 flex items-center justify-center shadow-2xs">
                              {st.foto_url ? (
                                <img
                                  src={st.foto_url}
                                  alt={st.nama_lengkap}
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <span className="w-full h-full bg-[#5574EA] text-white font-black text-sm flex items-center justify-center">
                                  {initials}
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="text-[10px] font-bold text-slate-400">
                                Peserta #{idx + 1}
                              </div>
                              <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                {st.nama_lengkap}
                              </h3>
                              <div className="text-[11px] font-mono font-semibold text-slate-500 truncate mt-0.5">
                                NISN: {st.nisn}
                              </div>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">
                              {st.nama_kelas}
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${
                                st.kartu_ujian_aktif
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200"
                              }`}
                            >
                              {st.kartu_ujian_aktif ? "Kartu Aktif" : "Belum Aktif"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                /* PANEL PILIH / TAMBAH SISWA (NORMAL SCREEN) */
                <div className="bg-white rounded-3xl border border-slate-200/90 p-5 space-y-4 shadow-2xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder="Cari nama / NISN / kelas..."
                      className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    <select
                      value={String(roomTingkatFilter)}
                      onChange={(e) =>
                        setRoomTingkatFilter(
                          e.target.value === "all"
                            ? "all"
                            : (Number(e.target.value) as 10 | 11 | 12)
                        )
                      }
                      className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="all">Semua Tingkat (X–XII)</option>
                      <option value="10">Kelas X</option>
                      <option value="11">Kelas XI</option>
                      <option value="12">Kelas XII</option>
                    </select>
                    <select
                      value={roomJurusanFilter}
                      onChange={(e) => setRoomJurusanFilter(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="SEMUA">Semua Jurusan</option>
                      <option value="TKR">TKR</option>
                      <option value="TSM">TSM</option>
                      <option value="RPL">RPL</option>
                      <option value="DKV">DKV</option>
                      <option value="ANIMASI">ANIMASI</option>
                      <option value="PBS">PBS</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-500">
                      Menampilkan {candidates.length} siswa dari database sekolah
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setRoomSelectedIds((prev) =>
                            Array.from(new Set([...prev, ...candidates.map((c) => c.id)]))
                          )
                        }
                        className="text-[#5574EA] hover:underline cursor-pointer"
                      >
                        Pilih Semua ({candidates.length})
                      </button>
                      {roomSelectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setRoomSelectedIds([])}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          Kosongkan
                        </button>
                      )}
                    </div>
                  </div>

                  {candidates.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      Tidak ada siswa yang cocok dengan filter ini.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {candidates.map((st) => {
                        const checked = roomSelectedIds.includes(st.id);
                        const initials = (st.nama_lengkap || "S")
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((w) => w[0])
                          .join("")
                          .toUpperCase();

                        return (
                          <label
                            key={st.id}
                            className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-xs cursor-pointer transition ${
                              checked
                                ? "bg-blue-50 border-[#5574EA] text-slate-900 shadow-2xs"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleId(st.id)}
                                className="w-4 h-4 accent-[#5574EA] cursor-pointer shrink-0"
                              />
                              <div className="w-10 h-10 rounded-xl overflow-hidden bg-blue-50 border border-slate-200 shrink-0 flex items-center justify-center">
                                {st.foto_url ? (
                                  <img
                                    src={st.foto_url}
                                    alt={st.nama_lengkap}
                                    className="w-full h-full object-cover object-top"
                                  />
                                ) : (
                                  <span className="w-full h-full bg-[#5574EA] text-white font-black text-xs flex items-center justify-center">
                                    {initials}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate font-extrabold text-slate-900">
                                  {st.nama_lengkap}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  NISN: {st.nisn} • {st.nama_kelas}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black border shrink-0 ${
                                st.kartu_ujian_aktif
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200"
                              }`}
                            >
                              {st.kartu_ujian_aktif ? "Aktif" : "Belum"}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })() : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                <DoorOpen className="w-4 h-4 text-blue-600" />
                <span>Pembagian Siswa per Ruangan Ujian</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5"> Masukkan siswa dari data siswa sekolah ke masing-masing ruangan. Daftar siswa otomatis terhubung ke Kartu Ujian siswa dan jadwal Guru Pengawas.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200">
                {rooms.length} Ruangan Aktif
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
                {students.length} Total Siswa
              </span>
            </div>
          </div>

          {rooms.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-2">
              <DoorOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700"> Belum ada ruangan ujian aktif
              </p>
              <p className="text-xs text-slate-500"> Tambahkan ruangan terlebih dahulu di menu Ruang &amp; Sarana Admin Sekolah.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rooms.map((room) => {
                const peserta = Array.isArray(room.peserta_list)
                  ? room.peserta_list
                  : [];
                const cap = Math.max(1, room.kapasitas || 36);
                const fillPct = Math.min(100, Math.round((peserta.length / cap) * 100));
                const isOverCap = peserta.length > cap;

                return (
                  <div
                    key={room.id}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-0.5 rounded-lg bg-blue-100 text-blue-800 text-[10px] font-black">
                              {room.kode_ruangan || "RUANG"}
                            </span>
                            {room.gedung && (
                              <span className="text-[11px] font-semibold text-slate-500">
                                {room.gedung}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-black text-slate-900 mt-1.5 truncate">
                            {room.nama_ruangan}
                          </h3>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-black shrink-0 border ${
                            isOverCap
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : peserta.length > 0
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          {peserta.length} / {cap} Siswa
                        </span>
                      </div>

                      {/* Capacity Progress Bar */}
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isOverCap ? "bg-rose-500" : "bg-blue-600"
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>

                      {/* Ringkasan Peserta & Status Kartu Ujian (Detail lengkap tampil di dalam modal saat dibuka) */}
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                        <span className="text-slate-500 font-semibold">
                          Kartu Ujian Aktif
                        </span>
                        <span className="font-black text-emerald-700">
                          {peserta.filter((p) => p.kartu_ujian_aktif).length} / {peserta.length} Siswa
                        </span>
                      </div>
                    </div>

                    <button
                      type="button" onClick={() => openRoomStudentsModal(room)}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-xs cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>
                        {peserta.length > 0
                          ? `Lihat & Atur Peserta (${peserta.length})`
                          : "+ Input Siswa ke Ruangan"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )
      ) : activeTab === "pengawas" ? (
        /* ============================================================== */
        /* TAB 4: PENUGASAN GURU PENGAWAS UJIAN                           */
        /* ============================================================== */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAssignProctor}
            className="bg-white rounded-3xl border border-slate-200/90 p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                <span>Tugaskan Pengawas Ujian</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5"> Pilih Room Ujian, Ruangan, dan Guru Pengawas. Daftar siswa otomatis mengikuti pembagian di tab{" "}
                <strong>Ruangan &amp; Peserta</strong>.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1"> Room Ujian *
                </label>
                <select
                  required
                  value={procUjianId}
                  onChange={(e) => setProcUjianId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <option value="">— Pilih Room Ujian —</option>
                  {publishedExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.judul} ({ex.mapel})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1"> Ruangan Ujian *
                </label>
                <select
                  required
                  value={procRuanganId}
                  onChange={(e) => setProcRuanganId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <option value="">— Pilih Ruangan —</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nama_ruangan} {r.gedung ? `(${r.gedung})` : ""} •{" "}
                      {(r.peserta_list || []).length} siswa terdaftar
                    </option>
                  ))}
                </select>
                {procRuanganId && (() => {
                  const selRoom = rooms.find((r) => r.id === procRuanganId);
                  const cnt = selRoom?.peserta_list?.length || 0;
                  return (
                    <div className="mt-1.5 px-3 py-2 rounded-xl bg-blue-50/70 border border-blue-200 text-[11px] font-semibold text-blue-800 flex items-center justify-between gap-2">
                      <span> Otomatis mengawasi <strong>{cnt} siswa</strong> di{" "}
                        {selRoom?.nama_ruangan}.
                      </span>
                      <button
                        type="button" onClick={() => setActiveTab("ruangan")}
                        className="underline font-bold text-blue-700 shrink-0 cursor-pointer"
                      > Atur Siswa
                      </button>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1"> Guru Pengawas *
                </label>
                <select
                  required
                  value={procGuruId}
                  onChange={(e) => setProcGuruId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <option value="">— Pilih Guru —</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama_lengkap}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-3 sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1"> Tanggal
                  </label>
                  <input
                    type="date" value={procTanggal}
                    onChange={(e) => setProcTanggal(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1"> Mulai
                  </label>
                  <input
                    type="time" value={procJamMulai}
                    onChange={(e) => setProcJamMulai(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1"> Selesai
                  </label>
                  <input
                    type="time" value={procJamSelesai}
                    onChange={(e) => setProcJamSelesai(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1"> Catatan Ruangan (Opsional)
                </label>
                <input
                  type="text" placeholder="Mis. Sesi 1 • Ruang Ujian 1" value={procCatatan}
                  onChange={(e) => setProcCatatan(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800"
                />
              </div>
            </div>

            <button
              type="submit" disabled={procSaving || publishedExams.length === 0}
              className="w-full py-2.5 px-4 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {procSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>Simpan Penugasan Pengawas</span>
            </button>
          </form>

          {/* Daftar Penugasan Pengawas & Pembagian Siswa per Ruangan */}
          <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/90 p-5 space-y-4">
            <h2 className="text-base font-black text-slate-900"> Jadwal Pengawas &amp; Pembagian Ruangan ({proctors.length})
            </h2>

            {proctors.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs font-semibold text-slate-500"> Belum ada guru pengawas yang ditugaskan. Publish room ujian
                terlebih dahulu lalu tetapkan pengawas, ruangan &amp; pembagian siswanya di samping.
              </div>
            ) : (
              <div className="space-y-3">
                {proctors.map((p) => {
                  const peserta = Array.isArray(p.peserta_list) ? p.peserta_list : [];
                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-100 text-blue-800 text-[11px] font-black">
                              <DoorOpen className="w-3 h-3" />
                              {p.ruangan_nama}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] font-bold"> Kelas {p.tingkat === 12 ? "XII" : p.tingkat === 11 ? "XI" : "X"} •{" "}
                              {p.jurusan_kode === "SEMUA" ? "Semua Jurusan" : p.jurusan_kode}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900"> Pengawas: {p.guru_nama}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-700">
                            {p.ujian_judul} ({p.ujian_mapel})
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-3 flex-wrap">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {p.tanggal || "Jadwal fleksibel"} • {p.jam_mulai}–{p.jam_selesai} WIB
                            </span>
                            {p.ujian_token && (
                              <span className="font-mono font-bold text-slate-700"> Token: {p.ujian_token}
                              </span>
                            )}
                          </div>
                          {p.catatan && (
                            <p className="text-[11px] text-slate-500 italic"> Catatan: {p.catatan}
                            </p>
                          )}
                        </div>

                        <button
                          type="button" onClick={() => handleDeleteProctor(p.id)}
                          className="p-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 transition cursor-pointer self-start sm:self-center" title="Hapus penugasan pengawas"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Daftar Siswa Peserta Ruangan Ini */}
                      <div className="pt-2.5 border-t border-slate-200/80 space-y-1.5">
                        <div className="text-[11px] font-extrabold text-slate-600"> Peserta Ruangan Ini ({peserta.length} Siswa):
                        </div>
                        {peserta.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic"> Belum ada pembagian siswa spesifik untuk ruangan ini.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {peserta.map((st) => (
                              <span
                                key={st.id}
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800"
                              >
                                {st.nama_lengkap}{" "}
                                <span className="text-blue-700 font-bold">({st.nama_kelas})</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* MODAL ACAK & PUBLISH ROOM UJIAN */}
      {publishingSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-black text-slate-900"> Acak & Publish Room Ujian Resmi
                </h2>
                <p className="text-xs text-slate-500"> Paket soal dari {publishingSub.guru_nama} ({publishingSub.jumlah_soal} soal • {publishingSub.mapel})
                </p>
              </div>
              <button
                type="button" onClick={() => setPublishingSub(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishSubmission} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1"> Judul Room Ujian *
                </label>
                <input
                  type="text" required
                  value={pubJudul}
                  onChange={(e) => setPubJudul(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1"> Durasi (Menit)
                  </label>
                  <input
                    type="number" min={15}
                    max={240}
                    value={pubDurasi}
                    onChange={(e) => setPubDurasi(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1"> KKM / Passing
                  </label>
                  <input
                    type="number" min={0}
                    max={100}
                    value={pubPassing}
                    onChange={(e) => setPubPassing(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1"> Token Ujian
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text" required
                      value={pubToken}
                      onChange={(e) => setPubToken(e.target.value.toUpperCase())}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 uppercase"
                    />
                    <button
                      type="button" onClick={() => {
                        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
                        let rnd = "";
                        for (let i = 0; i < 5; i++) {
                          rnd += chars[Math.floor(Math.random() * chars.length)];
                        }
                        const prefix = String(publishingSub.kategori || "UJN")
                          .slice(0, 3)
                          .toUpperCase();
                        setPubToken(`${prefix}-${rnd}`);
                      }}
                      title="Acak Token Ujian baru" className="px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Acak</span>
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1"> Target Kelas Spesifik (Opsional — kosongkan untuk seluruh tingkat {tingkatToRoman(publishingSub.tingkat)})
                </label>
                <select
                  value={pubKelasId}
                  onChange={(e) => setPubKelasId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <option value=""> Semua Kelas Tingkat {tingkatToRoman(publishingSub.tingkat)}
                  </option>
                  {classes
                    .filter((c) => Number(c.tingkat) === Number(publishingSub.tingkat))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nama_kelas}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1"> Waktu Buka Ujian
                  </label>
                  <input
                    type="datetime-local" value={pubWaktuMulai}
                    onChange={(e) => setPubWaktuMulai(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1"> Waktu Tutup Ujian
                  </label>
                  <input
                    type="datetime-local" value={pubWaktuBerakhir}
                    onChange={(e) => setPubWaktuBerakhir(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                  />
                </div>
              </div>

              {/* Pengaturan Pengacakan Soal & Opsi */}
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                <div className="text-xs font-black text-blue-900 flex items-center gap-1.5">
                  <Shuffle className="w-4 h-4 text-blue-600" />
                  <span>Pengacakan Otomatis Per Siswa</span>
                </div>
                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox" checked={pubAcakSoal}
                    onChange={(e) => setPubAcakSoal(e.target.checked)}
                    className="w-4 h-4 rounded accent-blue-600"
                  />
                  <span>Acak Urutan Soal untuk setiap siswa</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox" checked={pubAcakOpsi}
                    onChange={(e) => setPubAcakOpsi(e.target.checked)}
                    className="w-4 h-4 rounded accent-blue-600"
                  />
                  <span>Acak Urutan Pilihan Ganda (A/B/C/D) untuk setiap siswa</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 cursor-pointer pt-1 border-t border-blue-200/70">
                  <input
                    type="checkbox" checked={pubTampilkanNilai}
                    onChange={(e) => setPubTampilkanNilai(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  <span> Tampilkan nilai akhir langsung setelah siswa klik &quot;Kumpulkan&quot;{" "}
                    <span className="font-normal text-slate-500">
                      (ujian resmi tanpa pembahasan/kunci jawaban)
                    </span>
                  </span>
                </label>
                <div className="pt-1.5 border-t border-blue-200/70 text-[11px] font-semibold text-blue-800 flex items-center gap-1.5">
                  <Shuffle className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Token ujian juga otomatis diacak setiap 5 menit (dan bisa diacak manual di tab Ruang Ujian &amp; Token Live).</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button" onClick={() => setPublishingSub(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                > Batal
                </button>
                <button
                  type="submit" disabled={pubSaving}
                  className="px-5 py-2 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {pubSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Publish Room Ujian</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MINTA REVISI SOAL */}
      {revisingSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900"> Minta Revisi Paket Soal
                </h2>
                <p className="text-xs text-slate-500"> Untuk {revisingSub.guru_nama} • {revisingSub.judul}
                </p>
              </div>
              <button
                type="button" onClick={() => setRevisingSub(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitRevision} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5"> Catatan Revisi untuk Guru *
                </label>
                <textarea
                  rows={4}
                  required
                  value={revisiNote}
                  onChange={(e) => setRevisiNote(e.target.value)}
                  placeholder="Tuliskan bagian soal yang perlu diperbaiki oleh guru..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button" onClick={() => setRevisingSub(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                > Batal
                </button>
                <button
                  type="submit" disabled={revisiSaving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {revisiSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>Kirim Permintaan Revisi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PREVIEW SOAL KIRIMAN GURU */}
      {previewSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>{previewSub.judul}</span>
                </h2>
                <p className="text-xs text-slate-500">
                  {previewSub.guru_nama} • {previewSub.mapel} • Kelas {tingkatToRoman(previewSub.tingkat)} • {previewSub.jumlah_soal} Butir Soal
                </p>
              </div>
              <button
                type="button" onClick={() => setPreviewSub(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {(previewSub.soal_json || []).map((q: any, idx: number) => (
                <div
                  key={q.id || idx}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>Soal #{idx + 1}</span>
                    <span className="uppercase">{q.tipeSoal || "pilihan_ganda"}</span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 whitespace-pre-wrap">
                    {q.pertanyaan}
                  </p>
                  {Array.isArray(q.opsi) && q.opsi.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {q.opsi.map((o: any, oIdx: number) => (
                        <div
                          key={oIdx}
                          className={`px-2.5 py-1.5 rounded-lg text-xs border ${
                            o.benar
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-bold"
                              : "bg-white border-slate-200 text-slate-700"
                          }`}
                        >
                          {String.fromCharCode(65 + oIdx)}. {o.teks || o.teksOpsi}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
