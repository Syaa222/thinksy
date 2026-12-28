"use client";

import React, { useState } from "react";
import {
  X,
  Printer,
  Copy,
  Check,
  ShieldCheck,
  Lock,
  Key,
  IdCard,
  MapPin,
  GraduationCap,
  Calendar,
} from "lucide-react";

export interface DigitalExamCardData {
  id: string;
  nama_lengkap: string;
  nisn: string;
  nama_kelas: string;
  tingkat?: number;
  jurusan_kode?: string;
  nomor_peserta_ujian: string;
  password_ujian: string | null;
  status_pembayaran_ujian: "belum_lunas" | "lunas" | "dispensasi";
  periode_kartu_ujian: string;
  ruangan_nama: string;
  eligible: boolean;
}

interface KartuUjianModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: DigitalExamCardData | null;
  sekolahNama?: string;
  viewerRole?: "admin" | "siswa";
}

export default function KartuUjianModal({
  isOpen,
  onClose,
  card,
  sekolahNama = "SMK / SMA THINKSY",
  viewerRole = "siswa",
}: KartuUjianModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !card) return null;

  const isEligible = card.eligible || viewerRole === "admin";
  const statusLabel =
    card.status_pembayaran_ujian === "lunas"
      ? "LUNAS • KARTU AKTIF"
      : card.status_pembayaran_ujian === "dispensasi"
      ? "DISPENSASI • KARTU AKTIF"
      : "BELUM LUNAS • TERKUNCI";

  const statusBadgeClass =
    card.status_pembayaran_ujian === "lunas"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : card.status_pembayaran_ujian === "dispensasi"
      ? "bg-blue-50 text-blue-700 border-blue-200"
      : "bg-rose-50 text-rose-700 border-rose-200";

  const handleCopyPass = () => {
    if (!card.password_ujian) return;
    navigator.clipboard?.writeText(card.password_ujian).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    const printWin = window.open("", "_blank", "width=780,height=640");
    if (!printWin) {
      window.print();
      return;
    }
    printWin.document.write(`
      <!doctype html>
      <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>Kartu Peserta Ujian — ${card.nama_lengkap}</title>
        <style>
          body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; padding: 28px; color: #0f172a; background: #fff; }
          .card { max-width: 560px; margin: 0 auto; border: 2px solid #0f172a; border-radius: 16px; overflow: hidden; }
          .hdr { background: #0f172a; color: #fff; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
          .hdr h1 { margin: 0; font-size: 15px; letter-spacing: 0.04em; text-transform: uppercase; }
          .hdr p { margin: 2px 0 0; font-size: 11px; color: #cbd5e1; }
          .badge { background: #10b981; color: #fff; padding: 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 800; }
          .body { padding: 20px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; }
          td { padding: 6px 4px; vertical-align: top; }
          td.lbl { width: 38%; color: #475569; font-weight: 600; }
          td.val { font-weight: 800; color: #0f172a; }
          .passbox { margin-top: 16px; padding: 14px; border-radius: 12px; background: #f8fafc; border: 2px dashed #0f172a; text-align: center; }
          .passbox .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #475569; font-weight: 800; }
          .passbox .code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 24px; font-weight: 900; letter-spacing: 0.2em; margin-top: 4px; color: #0f172a; }
          .ftr { padding: 12px 20px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="hdr">
            <div>
              <h1>Kartu Peserta Ujian CBT</h1>
              <p>${sekolahNama} • ${card.periode_kartu_ujian}</p>
            </div>
            <span class="badge">${statusLabel}</span>
          </div>
          <div class="body">
            <table>
              <tr><td class="lbl">Nomor Peserta</td><td class="val">: ${card.nomor_peserta_ujian}</td></tr>
              <tr><td class="lbl">Nama Lengkap</td><td class="val">: ${card.nama_lengkap}</td></tr>
              <tr><td class="lbl">NISN</td><td class="val">: ${card.nisn}</td></tr>
              <tr><td class="lbl">Kelas / Jurusan</td><td class="val">: ${card.nama_kelas}</td></tr>
              <tr><td class="lbl">Ruangan Ujian</td><td class="val">: ${card.ruangan_nama}</td></tr>
            </table>
            <div class="passbox">
              <div class="lbl">Password Kartu Ujian (Rahasia Pribadi)</div>
              <div class="code">${card.eligible && card.password_ujian ? card.password_ujian : "TERKUNCI (BELUM LUNAS)"}</div>
            </div>
          </div>
          <div class="ftr">
            <span>Gunakan bersama Token Ujian dari Pengawas Ruang.</span>
            <span>THINKSY CBT</span>
          </div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Top Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <IdCard className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-tight uppercase truncate">
                Kartu Peserta Ujian CBT
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {sekolahNama} • {card.periode_kartu_ujian}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Status Strip */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500">
              No. Peserta:{" "}
              <strong className="font-mono text-slate-900">
                {card.nomor_peserta_ujian}
              </strong>
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${statusBadgeClass}`}
            >
              {statusLabel}
            </span>
          </div>

          {/* Student Details */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                <span>Nama Peserta</span>
              </span>
              <span className="font-black text-slate-900 text-right">
                {card.nama_lengkap}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">NISN</span>
              <span className="font-mono font-bold text-slate-800">
                {card.nisn}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Kelas / Jurusan</span>
              <span className="font-bold text-slate-800">{card.nama_kelas}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>Ruangan Ujian</span>
              </span>
              <span className="font-bold text-blue-700 text-right">
                {card.ruangan_nama}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Periode</span>
              </span>
              <span className="font-semibold text-slate-700">
                {card.periode_kartu_ujian}
              </span>
            </div>
          </div>

          {/* Password Kartu Ujian Box OR Locked Notice */}
          {card.eligible && card.password_ujian ? (
            <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-400" />
                  <span>Password Kartu Ujian (Pribadi)</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyPass}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white inline-flex items-center gap-1 transition cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? "Tersalin" : "Salin"}</span>
                </button>
              </div>
              <div className="text-center py-1 font-mono text-xl sm:text-2xl font-black tracking-[0.18em] sm:tracking-[0.25em] text-amber-300 break-all">
                {card.password_ujian}
              </div>
              <p className="text-[11px] text-slate-300 text-center">
                Masukkan password ini bersama <strong>Token Ujian</strong> dari Pengawas saat masuk Room Ujian Resmi.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black text-rose-900">
                <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Kartu Ujian & Password Masih Terkunci</span>
              </div>
              <p className="text-xs text-rose-800 leading-relaxed">
                Status administrasi pembayaran ujian Anda saat ini masih{" "}
                <strong>Belum Lunas</strong>. Begitu pembayaran diselesaikan di{" "}
                <strong>Portal Pembayaran Sekolah</strong> (atau disetujui dispensasi oleh Admin Sekolah), Kartu Ujian dan Password pribadi Anda akan otomatis aktif di sini.
              </p>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Tutup
            </button>
            {isEligible && card.eligible && (
              <button
                type="button"
                onClick={handlePrint}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Kartu Ujian</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
