"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  DoorOpen,
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  Check,
  Loader2,
  AlertCircle,
  Clock,
  Users,
  Building2,
  Calendar,
  RefreshCw,
  CheckCircle2,
  BookOpen,
  Sparkles,
} from "lucide-react";

interface RoomUsageItem {
  id: string;
  type: "kbm" | "event";
  judul: string;
  subjudul: string;
  jam_mulai: string;
  jam_selesai: string;
  jam_label: string;
  overlapsFilter: boolean;
}

interface RoomRecord {
  id: string;
  nama_ruangan: string;
  kode_ruangan: string;
  gedung: string;
  kapasitas: number;
  fasilitas: string;
  status: "aktif" | "perbaikan" | "nonaktif" | string;
  usages: RoomUsageItem[];
  isOccupiedAtFilter: boolean;
}

function getTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function AdminRuanganView() {
  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  // Live Availability Checker Filters
  const [checkDate, setCheckDate] = useState<string>(() => getTodayIso());
  const [checkJamMulai, setCheckJamMulai] = useState<string>("");
  const [checkJamSelesai, setCheckJamSelesai] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "available" | "occupied"
  >("all");
  const [activeDayLabel, setActiveDayLabel] = useState<string>("");

  // CRUD Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomRecord | null>(null);
  const [namaRuangan, setNamaRuangan] = useState("");
  const [kodeRuangan, setKodeRuangan] = useState("");
  const [gedung, setGedung] = useState("Gedung Utama");
  const [kapasitas, setKapasitas] = useState("36");
  const [fasilitas, setFasilitas] = useState("");
  const [status, setStatus] = useState<"aktif" | "perbaikan" | "nonaktif">(
    "aktif"
  );
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const showToast = (
    message: string,
    type: "success" | "error" = "success"
  ) => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((cur) => (cur?.message === message ? null : cur));
    }, 3800);
  };

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({ tanggal: checkDate });
      if (checkJamMulai && checkJamSelesai && checkJamMulai < checkJamSelesai) {
        params.set("jamMulai", checkJamMulai);
        params.set("jamSelesai", checkJamSelesai);
      }
      const res = await fetch(`/api/admin/ruangan?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat data ruangan.");
      setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      if (data.hari) setActiveDayLabel(String(data.hari));
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat data ruangan.");
    } finally {
      setLoading(false);
    }
  }, [checkDate, checkJamMulai, checkJamSelesai]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const openCreateModal = () => {
    setEditingRoom(null);
    setNamaRuangan("");
    setKodeRuangan("");
    setGedung("Gedung Utama");
    setKapasitas("36");
    setFasilitas("");
    setStatus("aktif");
    setModalError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (room: RoomRecord) => {
    setEditingRoom(room);
    setNamaRuangan(room.nama_ruangan);
    setKodeRuangan(room.kode_ruangan || "");
    setGedung(room.gedung || "Gedung Utama");
    setKapasitas(String(room.kapasitas || 36));
    setFasilitas(room.fasilitas || "");
    setStatus(
      (["aktif", "perbaikan", "nonaktif"].includes(room.status)
        ? room.status
        : "aktif") as "aktif" | "perbaikan" | "nonaktif"
    );
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!namaRuangan.trim()) {
      setModalError("Nama ruangan wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/ruangan", {
        method: editingRoom ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingRoom?.id,
          nama_ruangan: namaRuangan.trim(),
          kode_ruangan: kodeRuangan.trim(),
          gedung: gedung.trim() || "Gedung Utama",
          kapasitas: Number(kapasitas) || 36,
          fasilitas: fasilitas.trim(),
          status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan ruangan.");
      setIsModalOpen(false);
      showToast(data.message || "Data ruangan berhasil disimpan.");
      loadRooms();
    } catch (err: any) {
      setModalError(err?.message || "Gagal menyimpan ruangan.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoom = async (room: RoomRecord) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Hapus ruangan "${room.nama_ruangan}"?`)
    ) {
      return;
    }
    const backup = rooms;
    setRooms((prev) => prev.filter((r) => r.id !== room.id));
    try {
      const res = await fetch(
        `/api/admin/ruangan?id=${encodeURIComponent(room.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setRooms(backup);
        showToast(data.error || "Gagal menghapus ruangan.", "error");
        return;
      }
      showToast(`Ruangan "${room.nama_ruangan}" berhasil dihapus.`);
    } catch {
      setRooms(backup);
      showToast("Gagal menghapus ruangan.", "error");
    }
  };

  const hasTimeWindow = Boolean(
    checkJamMulai && checkJamSelesai && checkJamMulai < checkJamSelesai
  );

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const hit =
          r.nama_ruangan.toLowerCase().includes(q) ||
          r.kode_ruangan.toLowerCase().includes(q) ||
          r.gedung.toLowerCase().includes(q) ||
          r.fasilitas.toLowerCase().includes(q);
        if (!hit) return false;
      }

      if (availabilityFilter === "available") {
        return r.status === "aktif" && !r.isOccupiedAtFilter;
      }
      if (availabilityFilter === "occupied") {
        return r.isOccupiedAtFilter;
      }
      return true;
    });
  }, [rooms, searchQuery, availabilityFilter]);

  const totalAvailable = rooms.filter(
    (r) => r.status === "aktif" && !r.isOccupiedAtFilter
  ).length;
  const totalOccupied = rooms.filter((r) => r.isOccupiedAtFilter).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold border ${
            toast.type === "error"
              ? "bg-rose-950 text-white border-rose-500/40"
              : "bg-[#041E49] text-white border-blue-400/30"
          }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#0B57D0] text-white flex items-center justify-center shrink-0 shadow-xs">
              <DoorOpen className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
                Management Ruangan & Ketersediaan
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5 max-w-2xl">
                Kelola master ruangan sekolah (CRUD) sekaligus pantau status
                pemakaian ruangan berdasarkan tanggal dan jam dari jadwal KBM
                maupun event sekolah.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              onClick={loadRooms}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loading ? "animate-spin text-blue-600" : ""
                }`}
              />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Ruangan</span>
            </button>
          </div>
        </div>

        {/* Live Availability Filter Bar */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cek Tanggal ({activeDayLabel || "Hari"})
            </label>
            <input
              type="date"
              value={checkDate}
              onChange={(e) => setCheckDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cek Jam Mulai (Opsional)
            </label>
            <input
              type="time"
              value={checkJamMulai}
              onChange={(e) => setCheckJamMulai(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cek Jam Selesai (Opsional)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                value={checkJamSelesai}
                onChange={(e) => setCheckJamSelesai(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {(checkJamMulai || checkJamSelesai) && (
                <button
                  type="button"
                  onClick={() => {
                    setCheckJamMulai("");
                    setCheckJamSelesai("");
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-500 hover:bg-slate-100 cursor-pointer"
                  title="Reset filter jam"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Status Ketersediaan
            </label>
            <select
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">Semua Ruangan ({rooms.length})</option>
              <option value="available">
                Tersedia ({totalAvailable})
              </option>
              <option value="occupied">
                Terpakai / Terjadwal ({totalOccupied})
              </option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cari Ruangan
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama, kode, gedung..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Room Cards Grid */}
      {loading ? (
        <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/80 space-y-2.5">
          <Loader2 className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">
            Memuat data ruangan & status pemakaian...
          </p>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="py-14 text-center bg-white rounded-3xl border border-slate-200/80 space-y-2">
          <DoorOpen className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700">
            Tidak Ada Ruangan yang Sesuai Filter
          </h3>
          <p className="text-xs text-slate-500">
            Tambahkan ruangan baru atau ubah filter pencarian Anda.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredRooms.map((room) => {
            const isAvailable =
              room.status === "aktif" && !room.isOccupiedAtFilter;

            return (
              <div
                key={room.id}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  {/* Top Row: Name, Code, Status & Actions */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {room.kode_ruangan && (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                            {room.kode_ruangan}
                          </span>
                        )}
                        {room.status !== "aktif" ? (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 uppercase">
                            {room.status}
                          </span>
                        ) : isAvailable ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              {hasTimeWindow
                                ? `Tersedia (${checkJamMulai}–${checkJamSelesai})`
                                : "Tersedia Hari Ini"}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                            <Clock className="w-3 h-3" />
                            <span>
                              {hasTimeWindow
                                ? `Sudah Ditempati (${checkJamMulai}–${checkJamSelesai})`
                                : `Terjadwal (${room.usages.length} Sesi)`}
                            </span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-black text-slate-900 mt-1.5 truncate">
                        {room.nama_ruangan}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(room)}
                        className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                        title="Edit ruangan"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(room)}
                        className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        title="Hapus ruangan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Meta Info */}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-medium">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{room.gedung}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>Kapasitas {room.kapasitas}</span>
                    </span>
                  </div>

                  {room.fasilitas && (
                    <p className="text-[11px] text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                      {room.fasilitas}
                    </p>
                  )}

                  {/* Usage Timeline on Checked Date */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="w-3 h-3 text-blue-600" />
                      <span>
                        Pemakaian pada {checkDate} ({activeDayLabel})
                      </span>
                    </div>

                    {room.usages.length === 0 ? (
                      <div className="text-xs text-emerald-700 bg-emerald-50/60 border border-emerald-200/70 rounded-xl px-3 py-2 font-semibold">
                        Kosong / belum ditempati pada tanggal ini.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                        {room.usages.map((u) => (
                          <div
                            key={u.id}
                            className={`p-2.5 rounded-xl border text-xs space-y-0.5 ${
                              u.overlapsFilter
                                ? "bg-rose-50 border-rose-300 text-rose-950"
                                : u.type === "kbm"
                                ? "bg-sky-50/70 border-sky-200 text-slate-900"
                                : "bg-emerald-50/70 border-emerald-200 text-slate-900"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold flex items-center gap-1 truncate">
                                {u.type === "kbm" ? (
                                  <BookOpen className="w-3 h-3 text-sky-600 shrink-0" />
                                ) : (
                                  <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
                                )}
                                <span className="truncate">{u.judul}</span>
                              </span>
                              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-white border border-slate-200 shrink-0">
                                {u.jam_mulai}–{u.jam_selesai}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 font-medium truncate">
                              {u.subjudul}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CRUD Modal Tambah / Edit Ruangan */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {editingRoom ? "Ubah Data Ruangan" : "Tambah Ruangan Baru"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ruangan aktif otomatis tersedia di dropdown jadwal KBM dan
                  event kalender.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRoom} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Ruangan *
                  </label>
                  <input
                    type="text"
                    required
                    value={namaRuangan}
                    onChange={(e) => setNamaRuangan(e.target.value)}
                    placeholder="Misal: Lab Komputer 1 / Ruang RPL"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode
                  </label>
                  <input
                    type="text"
                    value={kodeRuangan}
                    onChange={(e) => setKodeRuangan(e.target.value)}
                    placeholder="R-RPL1"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gedung / Lokasi
                  </label>
                  <input
                    type="text"
                    value={gedung}
                    onChange={(e) => setGedung(e.target.value)}
                    placeholder="Gedung A"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kapasitas
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={kapasitas}
                    onChange={(e) => setKapasitas(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="perbaikan">Perbaikan</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Fasilitas Ruangan
                </label>
                <input
                  type="text"
                  value={fasilitas}
                  onChange={(e) => setFasilitas(e.target.value)}
                  placeholder="Proyektor, AC, 36 Kursi, Papan Tulis..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-900"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{editingRoom ? "Simpan Perubahan" : "Simpan Ruangan"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
