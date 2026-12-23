"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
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
  Plus,
  Settings2,
  Trash2,
  Pencil,
  X,
  GraduationCap,
} from "lucide-react";
import { KBM_DAYS, KbmScheduleRecord } from "@/lib/jadwal-projection";
import {
  TINGKAT_OPTIONS,
  formatNamaKelas,
  generateParalelLabels,
  tingkatToRoman,
} from "@/lib/jurusan-kelas-utils";

interface AdminClassItem {
  id: string;
  nama_kelas: string;
  jurusan_id?: string | null;
  jurusan_kode?: string;
  jurusan_nama?: string;
  tingkat: number;
  kode_paralel?: string;
  wali_kelas_id: string | null;
  wali_kelas_nama: string | null;
  total_siswa: number;
}

interface AdminJurusanItem {
  id: string;
  kode: string;
  nama_lengkap: string;
  urutan: number;
  aktif: boolean;
  total_kelas: number;
  total_siswa: number;
  classes: AdminClassItem[];
}

interface AdminTeacherItem {
  id: string;
  nama_lengkap: string;
  email: string;
}

interface AdminGuruClassItem {
  id: string;
  dbId?: string;
  name: string;
  mapel: string;
  section?: string;
  room?: string;
  subjectCode: string;
  themeColor?: string;
  bgGradient?: string;
  teacherName?: string;
  studentCount?: number;
  tingkat?: 10 | 11 | 12;
  jurusanKode?: string;
  description?: string;
}

export default function AdminManagementClassView({
  onOpenScheduleForClass,
}: {
  onOpenScheduleForClass: (kelasId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<
    "kelas" | "classes_guru" | "pengaturan"
  >("kelas");
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [guruClasses, setGuruClasses] = useState<AdminGuruClassItem[]>([]);
  const [jurusanList, setJurusanList] = useState<AdminJurusanItem[]>([]);
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [schedules, setSchedules] = useState<KbmScheduleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKelasId, setSavingKelasId] = useState<string | null>(null);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filter untuk tab Daftar Kelas (dipisah 3 tingkat X, XI, XII)
  const [tingkatFilter, setTingkatFilter] = useState<10 | 11 | 12 | null>(null);
  const [jurusanFilter, setJurusanFilter] = useState<string>("all");

  // Modal Tambah / Edit Jurusan
  const [isJurusanModalOpen, setIsJurusanModalOpen] = useState(false);
  const [editingJurusan, setEditingJurusan] = useState<AdminJurusanItem | null>(
    null
  );
  const [formKode, setFormKode] = useState("");
  const [formNamaLengkap, setFormNamaLengkap] = useState("");
  const [formTingkatList, setFormTingkatList] = useState<number[]>([
    10, 11, 12,
  ]);
  const [formJumlahParalel, setFormJumlahParalel] = useState<number>(1);
  const [submittingJurusan, setSubmittingJurusan] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadClassData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const errors: string[] = [];
    try {
      // Muat secara berurutan/independen agar tidak membanjiri batas koneksi pooler sekaligus
      try {
        const guruClassRes = await fetch("/api/classroom/classes?scope=all", {
          cache: "no-store",
        });
        const guruClassData = await guruClassRes.json().catch(() => ({}));
        if (guruClassRes.ok && Array.isArray(guruClassData?.classes)) {
          setGuruClasses(
            guruClassData.classes.filter((c: any) => Boolean(c.guruId || c.subjectCode))
          );
        }
      } catch {}

      try {
        const jurusanRes = await fetch("/api/admin/jurusan", {
          cache: "no-store",
        });
        const jurusanData = await jurusanRes.json().catch(() => ({}));
        if (jurusanRes.ok) {
          setJurusanList(
            Array.isArray(jurusanData.jurusan) ? jurusanData.jurusan : []
          );
        } else if (jurusanData?.error) {
          errors.push(jurusanData.error);
        }
      } catch (e: any) {
        errors.push(e?.message || "Gagal memuat jurusan.");
      }

      try {
        const jadwalRes = await fetch("/api/admin/jadwal", {
          cache: "no-store",
        });
        const jadwalData = await jadwalRes.json().catch(() => ({}));
        if (jadwalRes.ok) {
          setClasses(Array.isArray(jadwalData.classes) ? jadwalData.classes : []);
          setTeachers(
            Array.isArray(jadwalData.teachers) ? jadwalData.teachers : []
          );
          setSchedules(
            Array.isArray(jadwalData.schedules) ? jadwalData.schedules : []
          );
        } else if (jadwalData?.error) {
          errors.push(jadwalData.error);
        }
      } catch (e: any) {
        errors.push(e?.message || "Gagal memuat data kelas.");
      }

      if (errors.length > 0) {
        setErrorMsg(errors[0]);
      }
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

  const openCreateJurusanModal = () => {
    setEditingJurusan(null);
    setFormKode("");
    setFormNamaLengkap("");
    setFormTingkatList([10, 11, 12]);
    setFormJumlahParalel(1);
    setIsJurusanModalOpen(true);
  };

  const openEditJurusanModal = (j: AdminJurusanItem) => {
    setEditingJurusan(j);
    setFormKode(j.kode);
    setFormNamaLengkap(j.nama_lengkap);
    setIsJurusanModalOpen(true);
  };

  const handleSubmitJurusan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formKode.trim()) {
      setErrorMsg("Kode jurusan wajib diisi.");
      return;
    }

    setSubmittingJurusan(true);
    setErrorMsg(null);
    try {
      if (editingJurusan) {
        const res = await fetch("/api/admin/jurusan", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update_jurusan",
            id: editingJurusan.id,
            kode: formKode.trim().toUpperCase(),
            nama_lengkap: formNamaLengkap.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memperbarui jurusan.");
        showToast(data.message || "Jurusan diperbarui.");
      } else {
        const res = await fetch("/api/admin/jurusan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "create_jurusan",
            kode: formKode.trim().toUpperCase(),
            nama_lengkap: formNamaLengkap.trim(),
            tingkat_list:
              formTingkatList.length > 0 ? formTingkatList : [10, 11, 12],
            jumlah_paralel: formJumlahParalel,
            gaya_paralel: "alpha",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal menambah jurusan.");
        showToast(data.message || "Jurusan baru berhasil ditambahkan.");
      }

      setIsJurusanModalOpen(false);
      await loadClassData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menyimpan jurusan.");
    } finally {
      setSubmittingJurusan(false);
    }
  };

  const handleQuickAddKelas = async (
    jurusanId: string,
    tingkat: number,
    jumlahTambah = 1
  ) => {
    const key = `add-${jurusanId}-${tingkat}`;
    setBusyActionKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/jurusan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_kelas",
          jurusan_id: jurusanId,
          tingkat,
          jumlah_tambah: jumlahTambah,
          gaya_paralel: "alpha",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menambah kelas.");
      showToast(data.message || "Kelas berhasil ditambahkan.");
      await loadClassData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menambah kelas.");
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleDeleteKelas = async (kelas: AdminClassItem) => {
    if (kelas.total_siswa > 0) {
      const msg = `Kelas ${kelas.nama_kelas} masih memiliki ${kelas.total_siswa} siswa aktif. Pindahkan siswa terlebih dahulu di menu Data Siswa.`;
      setErrorMsg(msg);
      showToast(msg);
      return;
    }
    const key = `del-k-${kelas.id}`;
    setBusyActionKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/jurusan?kelasId=${kelas.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus kelas.");
      showToast(data.message || "Kelas dihapus.");
      await loadClassData();
    } catch (err: any) {
      const msg = err?.message || "Gagal menghapus kelas.";
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleDeleteGuruClass = async (gc: AdminGuruClassItem) => {
    if (
      !window.confirm(
        `Hapus permanen class "${gc.name}" (${gc.teacherName || "Guru"}) dari Admin, Guru, dan Siswa?`
      )
    ) {
      return;
    }
    const targetId = gc.dbId || gc.id;
    const key = `del-gc-${targetId}`;
    setBusyActionKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/classroom/classes?id=${encodeURIComponent(targetId)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menghapus class guru.");
      setGuruClasses((prev) =>
        prev.filter((item) => (item.dbId || item.id) !== targetId)
      );
      showToast(data.message || `Class "${gc.name}" berhasil dihapus.`);
    } catch (err: any) {
      const msg = err?.message || "Gagal menghapus class guru.";
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleDeleteJurusan = async (j: AdminJurusanItem) => {
    if (j.total_siswa > 0) {
      const msg = `Jurusan ${j.kode} masih memiliki ${j.total_siswa} siswa terdaftar. Pindahkan siswa terlebih dahulu sebelum menghapus jurusan.`;
      setErrorMsg(msg);
      showToast(msg);
      return;
    }
    if (
      !window.confirm(
        `Hapus jurusan ${j.kode} beserta seluruh ${j.total_kelas} kelas kosong di dalamnya?`
      )
    ) {
      return;
    }
    const key = `del-j-${j.id}`;
    setBusyActionKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/jurusan?jurusanId=${j.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus jurusan.");
      showToast(data.message || "Jurusan dihapus.");
      await loadClassData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menghapus jurusan.");
    } finally {
      setBusyActionKey(null);
    }
  };

  const filteredClasses = useMemo(() => {
    return classes.filter((k) => {
      if (tingkatFilter !== null && Number(k.tingkat) !== tingkatFilter) {
        return false;
      }
      if (jurusanFilter !== "all" && k.jurusan_id !== jurusanFilter) {
        return false;
      }
      return true;
    });
  }, [classes, tingkatFilter, jurusanFilter]);

  const filteredGuruClasses = useMemo(() => {
    const selectedJurusanObj =
      jurusanFilter !== "all"
        ? jurusanList.find((j) => j.id === jurusanFilter)
        : null;
    const selectedJurKode = selectedJurusanObj?.kode?.toUpperCase() || "";

    return guruClasses.filter((gc) => {
      const gcTingkat = Number(gc.tingkat || 10);
      if (tingkatFilter !== null && gcTingkat !== tingkatFilter) {
        return false;
      }
      if (selectedJurKode) {
        const gcJur = String(gc.jurusanKode || "SEMUA").toUpperCase();
        if (gcJur !== "SEMUA" && gcJur !== selectedJurKode) {
          return false;
        }
      }
      return true;
    });
  }, [guruClasses, tingkatFilter, jurusanFilter, jurusanList]);

  const previewClassNames = useMemo(() => {
    const cleanKode = formKode.trim().toUpperCase() || "DKV";
    const labels = generateParalelLabels(formJumlahParalel, "alpha");
    const list: string[] = [];
    for (const t of formTingkatList) {
      for (const p of labels) {
        list.push(formatNamaKelas(t, cleanKode, p));
      }
    }
    return list;
  }, [formKode, formTingkatList, formJumlahParalel]);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#041E49] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold border border-blue-400/30">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Sub-Tabs: Daftar Kelas vs Classes Guru vs Pengaturan Jurusan & Kelas */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl p-2 border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("kelas")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === "kelas"
                ? "bg-[#0F172A] text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>Daftar Kelas & Wali Kelas ({classes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("classes_guru")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === "classes_guru"
                ? "bg-[#0F172A] text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Classes Guru ({guruClasses.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("pengaturan")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === "pengaturan"
                ? "bg-[#0F172A] text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Settings2 className="w-4 h-4" />
            <span>Pengaturan Jurusan & Kelas ({jurusanList.length})</span>
          </button>
        </div>

        {activeTab === "pengaturan" && (
          <div className="flex flex-wrap items-center gap-2 px-1 text-xs">
            <button
              type="button"
              onClick={openCreateJurusanModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold transition cursor-pointer shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jurusan</span>
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center space-y-2.5 bg-white rounded-3xl border border-slate-200/80">
          <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">
            Memuat daftar jurusan, kelas, dan jadwal pengajar...
          </p>
        </div>
      ) : activeTab === "classes_guru" ? (
        /* ============================================================== */
        /* TAB 2: PEMANTAUAN CLASSES (MATA PELAJARAN BUATAN GURU)         */
        /* ============================================================== */
        <div className="space-y-5">
          {/* Bar Switcher Tingkat (Semua / X / XI / XII) & Filter Jurusan */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTingkatFilter(null);
                  setJurusanFilter("all");
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tingkatFilter === null
                    ? "bg-[#0B57D0] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Semua Tingkat ({guruClasses.length})
              </button>

              {TINGKAT_OPTIONS.map((tOpt) => {
                const count = guruClasses.filter(
                  (c) => Number(c.tingkat || 10) === tOpt.value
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
                    Kelas {tOpt.roman} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Jurusan:
              </span>
              <select
                value={jurusanFilter}
                onChange={(e) => setJurusanFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="all">Semua Jurusan</option>
                {jurusanList.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.kode} — {j.nama_lengkap || j.kode}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredGuruClasses.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                {tingkatFilter === null
                  ? "Belum ada Classes (mata pelajaran) yang dibuat oleh guru."
                  : `Belum ada Classes guru pada Kelas ${tingkatToRoman(tingkatFilter)}.`}
              </p>
              <p className="text-xs text-slate-500">
                Setiap kelas mata pelajaran yang dibuat guru di Ruang Mengajar otomatis muncul di sini sesuai tingkat kelasnya.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredGuruClasses.map((gc) => {
                const roman = tingkatToRoman(gc.tingkat || 10);
                const jurLabel =
                  !gc.jurusanKode || gc.jurusanKode === "SEMUA"
                    ? "Semua Jurusan"
                    : gc.jurusanKode;

                return (
                  <div
                    key={gc.dbId || gc.id}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col justify-between"
                  >
                    <div
                      className={`p-5 bg-gradient-to-r ${
                        gc.bgGradient || "from-blue-600 via-indigo-600 to-slate-900"
                      } text-white`}
                      style={
                        gc.themeColor
                          ? { backgroundColor: gc.themeColor }
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[10px] font-black tracking-wide uppercase">
                            Kelas {roman}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-black/20 backdrop-blur-xs text-[10px] font-bold">
                            {jurLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-lg bg-white/20 font-mono text-[10px] font-bold">
                            {gc.subjectCode}
                          </span>
                          <button
                            type="button"
                            disabled={busyActionKey === `del-gc-${gc.dbId || gc.id}`}
                            onClick={() => handleDeleteGuruClass(gc)}
                            title={`Hapus class ${gc.name}`}
                            className="p-1 rounded-lg bg-black/25 hover:bg-rose-600 text-white transition cursor-pointer disabled:opacity-50"
                          >
                            {busyActionKey === `del-gc-${gc.dbId || gc.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      <h3 className="text-lg font-black leading-tight truncate">
                        {gc.name}
                      </h3>
                      <p className="text-xs text-white/85 font-medium truncate mt-0.5">
                        {gc.teacherName || "Guru Pengampu"}
                      </p>
                    </div>

                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="font-semibold">
                          Ruang: <strong className="text-slate-800">{gc.room || "Ruang Kelas"}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-[#0B57D0] font-bold text-[11px]">
                          <Users className="w-3.5 h-3.5" />
                          <span>{gc.studentCount ?? 0} Siswa</span>
                        </span>
                      </div>
                      {gc.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                          {gc.description}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === "pengaturan" ? (
        /* ============================================================== */
        /* TAB 2: PENGATURAN JURUSAN & PENAMBAHAN KELAS PER TINGKAT       */
        /* ============================================================== */
        <div className="space-y-4">
          {jurusanList.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">
                Belum ada jurusan yang terdaftar.
              </p>
              <button
                type="button"
                onClick={openCreateJurusanModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B57D0] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Jurusan Pertama</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {jurusanList.map((j) => (
                <div
                  key={j.id}
                  className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 space-y-4"
                >
                  {/* Header Jurusan */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 text-[#0B57D0] border border-blue-200 text-xs font-black">
                          {j.kode}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {j.total_kelas} Kelas • {j.total_siswa} Siswa
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-800 mt-1">
                        {j.nama_lengkap || j.kode}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditJurusanModal(j)}
                        title="Edit Jurusan"
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteJurusan(j)}
                        disabled={busyActionKey === `del-j-${j.id}`}
                        title="Hapus Jurusan"
                        className="p-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 transition cursor-pointer disabled:opacity-50"
                      >
                        {busyActionKey === `del-j-${j.id}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Baris per Tingkat (X, XI, XII) */}
                  <div className="space-y-2.5">
                    {TINGKAT_OPTIONS.map((tOpt) => {
                      const kelasDiTingkat = j.classes.filter(
                        (c) => Number(c.tingkat) === tOpt.value
                      );
                      const addKey = `add-${j.id}-${tOpt.value}`;
                      const isAdding = busyActionKey === addKey;

                      return (
                        <div
                          key={tOpt.value}
                          className="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-[11px] font-extrabold text-slate-600 w-16 shrink-0">
                              Kelas {tOpt.roman}
                            </span>

                            {kelasDiTingkat.length === 0 ? (
                              <span className="text-[11px] italic text-slate-400">
                                Belum ada kelas
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {kelasDiTingkat.map((kls) => (
                                  <span
                                    key={kls.id}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-800 shadow-2xs"
                                  >
                                    <span>{kls.nama_kelas}</span>
                                    <span className="text-[10px] font-semibold text-slate-400">
                                      ({kls.total_siswa})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteKelas(kls)}
                                      disabled={
                                        busyActionKey === `del-k-${kls.id}`
                                      }
                                      title={
                                        kls.total_siswa > 0
                                          ? `Masih ada ${kls.total_siswa} siswa`
                                          : `Hapus kelas ${kls.nama_kelas}`
                                      }
                                      className={`ml-0.5 rounded p-0.5 transition cursor-pointer ${
                                        kls.total_siswa > 0
                                          ? "text-slate-300 hover:text-slate-400"
                                          : "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                      }`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleQuickAddKelas(j.id, tOpt.value, 1)
                            }
                            disabled={isAdding}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-[#0B57D0] text-[11px] font-bold transition cursor-pointer shrink-0 self-start sm:self-center disabled:opacity-50"
                          >
                            {isAdding ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Plus className="w-3 h-3" />
                            )}
                            <span>
                              {kelasDiTingkat.length === 0
                                ? `Buat Kelas ${tOpt.roman}`
                                : "Tambah Paralel"}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ============================================================== */
        /* TAB 1: DAFTAR KELAS, WALI KELAS & JADWAL KBM (DIPISAH X/XI/XII)*/
        /* ============================================================== */
        <div className="space-y-5">
          {/* Bar Switcher Tingkat (Semua / X / XI / XII) & Filter Jurusan */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTingkatFilter(null);
                  setJurusanFilter("all");
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tingkatFilter === null
                    ? "bg-[#0B57D0] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Semua Tingkat ({classes.length})
              </button>

              {TINGKAT_OPTIONS.map((tOpt) => {
                const count = classes.filter(
                  (c) => Number(c.tingkat) === tOpt.value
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
                    Kelas {tOpt.roman} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Jurusan:
              </span>
              <select
                value={jurusanFilter}
                onChange={(e) => setJurusanFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="all">Semua Jurusan</option>
                {jurusanList.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.kode} — {j.nama_lengkap || j.kode}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredClasses.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">
                {tingkatFilter === null
                  ? "Tidak ada kelas yang cocok dengan filter ini."
                  : `Tidak ada kelas di Tingkat ${tingkatToRoman(tingkatFilter)} yang cocok dengan filter ini.`}
              </p>
              <button
                type="button"
                onClick={() => setJurusanFilter("all")}
                className="text-xs font-bold text-[#0B57D0] hover:underline cursor-pointer"
              >
                Reset Filter Jurusan
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredClasses.map((kls) => {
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
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0B57D0] border border-blue-200">
                              Kelas {tingkatToRoman(kls.tingkat)}
                            </span>
                            {kls.jurusan_kode && (
                              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                {kls.jurusan_kode}
                              </span>
                            )}
                          </div>
                          <h2 className="text-xl font-black text-slate-900 mt-1.5">
                            {kls.nama_kelas}
                          </h2>
                          {kls.jurusan_nama &&
                            kls.jurusan_nama !== kls.jurusan_kode && (
                              <p className="text-[11px] text-slate-500 font-medium">
                                {kls.jurusan_nama}
                              </p>
                            )}
                        </div>

                        <div className="px-3 py-1.5 rounded-2xl bg-slate-50 border border-slate-200 text-right shrink-0">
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
      )}

      {/* ================================================================== */}
      {/* MODAL TAMBAH / EDIT JURUSAN                                        */}
      {/* ================================================================== */}
      {isJurusanModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  {editingJurusan
                    ? `Edit Jurusan ${editingJurusan.kode}`
                    : "Tambah Jurusan Baru"}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingJurusan
                    ? "Perubahan kode otomatis menyinkronkan nama seluruh kelas di jurusan ini."
                    : "Atur kode jurusan, tingkat kelas (X/XI/XII), serta jumlah kelas paralelnya."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsJurusanModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitJurusan} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode Jurusan *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    placeholder="Mis. DKV"
                    value={formKode}
                    onChange={(e) => setFormKode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Lengkap Jurusan
                  </label>
                  <input
                    type="text"
                    placeholder="Mis. Desain Komunikasi Visual"
                    value={formNamaLengkap}
                    onChange={(e) => setFormNamaLengkap(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {!editingJurusan && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Tingkat Kelas yang Dibuka
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {TINGKAT_OPTIONS.map((tOpt) => {
                        const checked = formTingkatList.includes(tOpt.value);
                        return (
                          <button
                            key={tOpt.value}
                            type="button"
                            onClick={() => {
                              setFormTingkatList((prev) =>
                                checked
                                  ? prev.length > 1
                                    ? prev.filter((x) => x !== tOpt.value)
                                    : prev
                                  : [...prev, tOpt.value].sort((a, b) => a - b)
                              );
                            }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                              checked
                                ? "bg-[#0F172A] text-white border-[#0F172A]"
                                : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                            <span>{tOpt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Jumlah Kelas per Tingkat (Otomatis A, B, C...)
                    </label>
                    <select
                      value={formJumlahParalel}
                      onChange={(e) =>
                        setFormJumlahParalel(Number(e.target.value))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value={1}>1 Kelas (Tunggal, tanpa A/B/C)</option>
                      <option value={2}>2 Kelas Paralel (A, B)</option>
                      <option value={3}>3 Kelas Paralel (A, B, C)</option>
                      <option value={4}>4 Kelas Paralel (A, B, C, D)</option>
                      <option value={5}>5 Kelas Paralel (A–E)</option>
                      <option value={6}>6 Kelas Paralel (A–F)</option>
                    </select>
                  </div>

                  {/* Preview */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-600">
                      Preview Kelas yang Akan Dibuat ({previewClassNames.length}):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {previewClassNames.map((name) => (
                        <span
                          key={name}
                          className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-800"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsJurusanModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingJurusan}
                  className="px-5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submittingJurusan && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {editingJurusan ? "Simpan Perubahan" : "Simpan Jurusan"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
