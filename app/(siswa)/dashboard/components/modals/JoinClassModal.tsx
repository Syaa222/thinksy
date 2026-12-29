"use client";

import { useState } from "react";
import { X, Loader2 } from "lucide-react";

interface JoinClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName?: string;
  studentEmail?: string;
  studentPhoto?: string;
  schoolName?: string;
  onJoinSuccess: (joinedClass: any) => void;
}

export default function JoinClassModal({
  isOpen,
  onClose,
  onJoinSuccess,
}: JoinClassModalProps) {
  const [classCode, setClassCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleJoin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const token = classCode.trim();
    if (!token) return;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/siswa/gabung-kelas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kodeKelas: token }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data && data.class) {
        setIsLoading(false);
        setClassCode("");
        onJoinSuccess(data.class);
        onClose();
        return;
      }

      // Jika server mengembalikan error (misal kode tidak ditemukan, di-unenroll, atau dihapus)
      setIsLoading(false);
      setErrorMessage(
        data?.error ||
          "Kode mapel tidak ditemukan atau sudah tidak aktif. Minta kode mapel yang valid kepada guru Anda."
      );
      return;
    } catch (netErr) {
      console.warn("[JOIN CLASS NETWORK ERROR]", netErr);
      setIsLoading(false);
      setErrorMessage(
        "Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi."
      );
      return;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[540px] bg-[#EEF2F6] rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden text-[#1F1F1F] animate-in zoom-in-95 duration-150 flex flex-col p-6 sm:p-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Judul "Gabung ke kelas" & Close X */}
        <div className="flex items-center justify-between pb-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -ml-1.5 rounded-full hover:bg-slate-200/70 text-slate-600 hover:text-slate-900 transition cursor-pointer"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg sm:text-xl font-normal text-slate-900 font-sans tracking-tight">
              Gabung ke Mapel
            </h2>
          </div>
        </div>

        {/* Card 1: Subject code */}
        <div className="p-5 sm:p-6 rounded-2xl bg-[#E1E7EF] border border-[#D5DDE7] space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1F1F1F]">
              Kode Mapel
            </h3>
            <p className="text-xs text-slate-600 pt-0.5 leading-relaxed">
              Mintalah kode mapel kepada guru pengampu Anda, lalu masukkan di sini.
            </p>
          </div>

          <form onSubmit={handleJoin} className="pt-1 space-y-2">
            <input
              type="text"
              autoFocus
              value={classCode}
              onChange={(e) => {
                setClassCode(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Masukkan kode mapel"
              className="w-full sm:w-64 px-3.5 py-3 rounded-lg border border-[#747775] bg-white text-sm font-normal text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#5574EA] focus:ring-1 focus:ring-[#5574EA] transition"
            />

            {errorMessage && (
              <p className="text-xs text-rose-600 font-medium pt-1">
                {errorMessage}
              </p>
            )}
          </form>
        </div>

        {/* Section 2: Instructions */}
        <div className="space-y-3 px-1 text-xs text-slate-700">
          <h4 className="font-semibold text-[#1F1F1F]">
            Untuk bergabung menggunakan kode mapel
          </h4>

          <ul className="list-disc pl-5 space-y-2 text-slate-600 leading-relaxed">
            <li>Gunakan akun siswa yang sudah terdaftar dan aktif</li>
            <li>Masukkan kode mapel valid (5-8 huruf atau angka) dari guru tanpa spasi atau simbol</li>
          </ul>
        </div>

        {/* Action Buttons: Cancel & Join (Matches screenshot bottom right) */}
        <div className="flex items-center justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-[#5574EA] hover:bg-slate-200/60 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleJoin()}
            disabled={!classCode.trim() || isLoading}
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              classCode.trim() && !isLoading
                ? "bg-[#5574EA] text-white hover:bg-[#4361D6] shadow-xs active:scale-95"
                : "text-slate-400 bg-transparent cursor-not-allowed"
            }`}
          >
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Join</span>
          </button>
        </div>
      </div>
    </div>
  );
}
