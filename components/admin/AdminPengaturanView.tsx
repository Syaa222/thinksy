"use client";

import { useState, useEffect } from "react";
import {
  Building2,
  Save,
  Megaphone,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export default function AdminPengaturanView() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const [nama, setNama] = useState("SMK Muhammadiyah 1");
  const [tahunAjaran, setTahunAjaran] = useState("2026/2027");
  const [semesterAktif, setSemesterAktif] = useState<1 | 2>(1);
  const [kkmStandar, setKkmStandar] = useState(75);
  const [alamat, setAlamat] = useState("");

  const [announceTitle, setAnnounceTitle] = useState("");
  const [announceMsg, setAnnounceMsg] = useState("");
  const [announceTarget, setAnnounceTarget] = useState<"all" | "guru" | "siswa">("all");

  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    fetch("/api/admin/pengaturan", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.pengaturan) {
          setNama(data.pengaturan.nama || "SMK Muhammadiyah 1");
          setTahunAjaran(data.pengaturan.tahun_ajaran || "2026/2027");
          setSemesterAktif(data.pengaturan.semester_aktif === 2 ? 2 : 1);
          setKkmStandar(Number(data.pengaturan.kkm_standar) || 75);
          setAlamat(data.pengaturan.alamat || "");
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/pengaturan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama,
          tahun_ajaran: tahunAjaran,
          semester_aktif: semesterAktif,
          kkm_standar: kkmStandar,
          alamat,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Gagal menyimpan pengaturan.");
      showToast(data.message || "Pengaturan sekolah disimpan!");
    } catch (err: any) {
      setError(err?.message || "Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announceTitle.trim() || !announceMsg.trim()) return;
    setSendingBroadcast(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/pengaturan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judul: announceTitle.trim(),
          pesan: announceMsg.trim(),
          target: announceTarget,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Gagal mengirim pengumuman.");
      setAnnounceTitle("");
      setAnnounceMsg("");
      showToast(data.message || "Pengumuman berhasil dikirim!");
    } catch (err: any) {
      setError(err?.message || "Gagal mengirim pengumuman.");
    } finally {
      setSendingBroadcast(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KIRI: IDENTITAS & TAHUN AJARAN SEKOLAH */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4"
        >
          <div className="pb-3 border-b border-slate-100 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0B57D0] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Pengaturan Identitas &amp; Akademik Sekolah
              </h2>
              <p className="text-xs text-slate-500">
                Atur nama sekolah, tahun ajaran, semester aktif, dan KKM standar.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B57D0] mx-auto" />
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  Nama Sekolah
                </label>
                <input
                  type="text"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    Tahun Ajaran
                  </label>
                  <input
                    type="text"
                    value={tahunAjaran}
                    onChange={(e) => setTahunAjaran(e.target.value)}
                    placeholder="2026/2027"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    Semester Aktif
                  </label>
                  <select
                    value={semesterAktif}
                    onChange={(e) => setSemesterAktif(Number(e.target.value) === 2 ? 2 : 1)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 cursor-pointer"
                  >
                    <option value={1}>Semester 1 (Ganjil)</option>
                    <option value={2}>Semester 2 (Genap)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    KKM Standar
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={kkmStandar}
                    onChange={(e) => setKkmStandar(Number(e.target.value) || 75)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 text-center"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  Alamat Sekolah (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder="Jl. Pendidikan No. 1..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#0B57D0] resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Simpan Pengaturan</span>
                </button>
              </div>
            </div>
          )}
        </form>

        {/* KANAN: BROADCAST PENGUMUMAN SEKOLAH */}
        <form
          onSubmit={handleSendBroadcast}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4"
        >
          <div className="pb-3 border-b border-slate-100 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Broadcast Pengumuman Sekolah
              </h2>
              <p className="text-xs text-slate-500">
                Kirim info resmi langsung ke lonceng notifikasi Guru &amp; Siswa.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700 mb-1 block">
                Target Penerima
              </label>
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: "all", label: "Semua" },
                  { id: "guru", label: "Guru" },
                  { id: "siswa", label: "Siswa" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnnounceTarget(opt.id as any)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      announceTarget === opt.id
                        ? "bg-white text-[#0B57D0] shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 mb-1 block">
                Judul Pengumuman
              </label>
              <input
                type="text"
                required
                value={announceTitle}
                onChange={(e) => setAnnounceTitle(e.target.value)}
                placeholder="Contoh: Jadwal PTS Semester Ganjil"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#0B57D0]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 mb-1 block">
                Isi Pengumuman
              </label>
              <textarea
                rows={4}
                required
                value={announceMsg}
                onChange={(e) => setAnnounceMsg(e.target.value)}
                placeholder="Tulis informasi resmi yang ingin dikirim ke notifikasi..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs leading-relaxed focus:outline-none focus:border-[#0B57D0] resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={sendingBroadcast}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {sendingBroadcast ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{sendingBroadcast ? "Mengirim..." : "Kirim Pengumuman Sekarang"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
