"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Printer,
  Copy,
  Check,
  Lock,
  IdCard,
  GraduationCap,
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

/**
 * Menghasilkan matriks QR unik (25x25) secara deterministik berdasarkan data unik tiap siswa
 * (ID, Nomor Peserta, NISN, Kelas, Ruangan) lengkap dengan 3 finder pattern & timing pattern resmi.
 */
function generateUniqueQrMatrix(seedStr: string): boolean[][] {
  const size = 25;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const placeFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr][cc] = false;
        } else if (
          r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        ) {
          grid[rr][cc] = true;
        } else {
          grid[rr][cc] = false;
        }
      }
    }
  };

  // 3 Finder Patterns (kiri-atas, kanan-atas, kiri-bawah)
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment Pattern (kanan-bawah internal)
  const ar = size - 9;
  const ac = size - 9;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      reserved[ar + r][ac + c] = true;
      grid[ar + r][ac + c] =
        r === 0 || r === 4 || c === 0 || c === 4 || (r === 2 && c === 2);
    }
  }

  // Timing Patterns
  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Hash deterministik (FNV-1a + LCG) dari payload unik siswa
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c]) continue;
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      grid[r][c] = ((state >>> 16) & 1) === 1;
    }
  }

  return grid;
}

function renderQrSvgString(matrix: boolean[][], pixelSize = 104): string {
  const n = matrix.length;
  const quiet = 1;
  const total = n + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(
          `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0f172a"/>`
        );
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects.join("")}</svg>`;
}

export default function KartuUjianModal({
  isOpen,
  onClose,
  card,
  sekolahNama = "SMK MUHAMMADIYAH PAKEM",
  viewerRole = "siswa",
}: KartuUjianModalProps) {
  const [copied, setCopied] = useState(false);

  const qrSeed = card
    ? `THINKSY-CBT|${card.id}|${card.nomor_peserta_ujian}|${card.nisn}|${card.nama_kelas}|${card.ruangan_nama}|${card.password_ujian || ""}`
    : "";

  const qrMatrix = useMemo(
    () => (qrSeed ? generateUniqueQrMatrix(qrSeed) : []),
    [qrSeed]
  );

  if (!isOpen || !card) return null;

  const canViewSecret = card.eligible && Boolean(card.password_ujian);
  const displayUser =
    card.nisn && card.nisn !== "-" ? card.nisn : card.nomor_peserta_ujian;
  const todayIndo = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const schoolUpper = (sekolahNama || "SMK MUHAMMADIYAH PAKEM").toUpperCase();
  const periodeUpper = (card.periode_kartu_ujian || "ASESMEN TENGAH SEMESTER (ATS)").toUpperCase();

  const statusBadgeClass =
    card.status_pembayaran_ujian === "lunas"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : card.status_pembayaran_ujian === "dispensasi"
      ? "bg-blue-50 text-blue-700 border-blue-200"
      : "bg-rose-50 text-rose-700 border-rose-200";

  const statusLabel =
    card.status_pembayaran_ujian === "lunas"
      ? "LUNAS • KARTU AKTIF"
      : card.status_pembayaran_ujian === "dispensasi"
      ? "DISPENSASI • KARTU AKTIF"
      : "BELUM LUNAS • TERKUNCI";

  const handleCopyPass = () => {
    if (!card.password_ujian) return;
    navigator.clipboard?.writeText(card.password_ujian).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    const qrSvg = renderQrSvgString(qrMatrix, 108);
    const printWin = window.open("", "_blank", "width=820,height=560");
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
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #0f172a; background: #fff; }
          .sheet { max-width: 680px; margin: 0 auto; border: 2px solid #0f172a; border-radius: 6px; padding: 16px 20px 18px; background: #ffffff; }
          .kop { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 10px; border-bottom: 3px double #0f172a; }
          .kop-logo { width: 56px; height: 56px; border-radius: 999px; border: 2px solid #0f172a; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 11px; text-align: center; flex-shrink: 0; }
          .kop-mid { text-align: center; flex: 1; line-height: 1.25; }
          .kop-sub { font-size: 10px; font-weight: 700; letter-spacing: 0.04em; }
          .kop-school { font-size: 17px; font-weight: 900; margin-top: 2px; letter-spacing: 0.02em; }
          .kop-exam { font-size: 13px; font-weight: 800; margin-top: 2px; }
          .kop-year { font-size: 11px; font-weight: 700; margin-top: 1px; }
          .body { display: flex; justify-content: space-between; gap: 16px; margin-top: 14px; }
          .left { flex: 1; min-width: 0; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; }
          td { padding: 3px 2px; vertical-align: top; }
          td.lbl { width: 145px; font-weight: 700; }
          td.sep { width: 12px; font-weight: 700; }
          td.val { font-weight: 800; }
          .qr-wrap { margin-top: 10px; display: inline-block; padding: 4px; border: 1px solid #cbd5e1; background: #fff; }
          .right { width: 215px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; flex-shrink: 0; }
          .kartu-box { width: 100%; border: 2px solid #0f172a; text-align: center; padding: 8px 10px; font-size: 16px; font-weight: 900; letter-spacing: 0.05em; }
          .sign { width: 100%; text-align: center; font-size: 12px; margin-top: 22px; position: relative; }
          .sign-space { height: 48px; display: flex; align-items: center; justify-content: center; }
          .stamp { width: 64px; height: 64px; border-radius: 999px; border: 2px dashed rgba(85,116,234,0.45); display: flex; align-items: center; justify-content: center; font-size: 8px; font-weight: 800; color: rgba(85,116,234,0.65); text-transform: uppercase; transform: rotate(-12deg); }
          .sign-name { font-weight: 800; text-decoration: underline; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="kop">
            <div class="kop-logo">THINKSY</div>
            <div class="kop-mid">
              <div class="kop-sub">MAJELIS PENDIDIKAN DASAR DAN MENENGAH</div>
              <div class="kop-school">${schoolUpper}</div>
              <div class="kop-exam">${periodeUpper}</div>
              <div class="kop-year">TAHUN AJARAN 2026/2027</div>
            </div>
            <div class="kop-logo">CBT</div>
          </div>
          <div class="body">
            <div class="left">
              <table>
                <tr><td class="lbl">No. Peserta / Ruang</td><td class="sep">:</td><td class="val">${card.nomor_peserta_ujian} / ${card.ruangan_nama}</td></tr>
                <tr><td class="lbl">NIS / NISN</td><td class="sep">:</td><td class="val">${card.nisn}</td></tr>
                <tr><td class="lbl">Nama</td><td class="sep">:</td><td class="val">${card.nama_lengkap.toUpperCase()}</td></tr>
                <tr><td class="lbl">Kelas/KK</td><td class="sep">:</td><td class="val">${card.nama_kelas}</td></tr>
                <tr><td class="lbl">User</td><td class="sep">:</td><td class="val">${displayUser}</td></tr>
                <tr><td class="lbl">Password</td><td class="sep">:</td><td class="val">${canViewSecret ? card.password_ujian : "TERKUNCI"}</td></tr>
              </table>
              <div class="qr-wrap">${qrSvg}</div>
            </div>
            <div class="right">
              <div class="kartu-box">KARTU PESERTA</div>
              <div class="sign">
                <div>${todayIndo}</div>
                <div>Kepala Sekolah,</div>
                <div class="sign-space">
                  <div class="stamp">RESMI<br/>CBT</div>
                </div>
                <div class="sign-name">Kepala Sekolah</div>
                <div style="font-size:10px;color:#475569;">Panitia Ujian Sekolah</div>
              </div>
            </div>
          </div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Top Bar Modal */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <IdCard className="w-5 h-5 text-white shrink-0" />
            <span className="text-sm font-black tracking-tight truncate">
              Kartu Peserta Ujian Digital
            </span>
            <span
              className={`hidden sm:inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border ${statusBadgeClass}`}
            >
              {statusLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {!card.eligible && viewerRole === "siswa" ? (
            <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 space-y-3 text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-black text-rose-950">
                  Kartu Peserta Ujian Belum Aktif
                </h3>
                <p className="text-xs text-rose-800 max-w-md mx-auto leading-relaxed">
                  Status administrasi pembayaran ujian Anda saat ini masih{" "}
                  <strong>Belum Lunas</strong>. Begitu pembayaran diselesaikan di{" "}
                  <strong>Portal Pembayaran Sekolah</strong> (atau disetujui dispensasi oleh Admin Sekolah), Kartu Peserta, Password, dan QR Code unik Anda akan otomatis tampil di sini.
                </p>
              </div>
            </div>
          ) : (
            /* KARTU PESERTA UJIAN RESMI (LAYOUT PERSIS KARTU FISIK SEKOLAH) */
            <div className="rounded-xl border-2 border-slate-900 bg-white p-4 sm:p-6 shadow-sm space-y-4 text-slate-900">
              {/* Kop Surat Sekolah */}
              <div className="flex items-center justify-between gap-3 pb-3 border-b-4 border-double border-slate-900">
                <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full border-2 border-slate-900 bg-blue-50 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-6 h-6 sm:w-7 sm:h-7 text-[#5574EA]" />
                </div>

                <div className="text-center flex-1 min-w-0 leading-tight">
                  <div className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-slate-700">
                    MAJELIS PENDIDIKAN DASAR DAN MENENGAH
                  </div>
                  <div className="text-sm sm:text-lg font-black tracking-wide uppercase text-slate-950 mt-0.5 truncate">
                    {schoolUpper}
                  </div>
                  <div className="text-[11px] sm:text-xs font-extrabold uppercase text-slate-900 mt-0.5">
                    {periodeUpper}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-bold uppercase text-slate-700">
                    TAHUN AJARAN 2026/2027
                  </div>
                </div>

                <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full border-2 border-slate-900 bg-[#5574EA] text-white flex flex-col items-center justify-center shrink-0 leading-none">
                  <span className="text-[9px] font-black tracking-wider">CBT</span>
                  <span className="text-[8px] font-bold opacity-90 mt-0.5">RESMI</span>
                </div>
              </div>

              {/* Isi Kartu: Kiri Data + QR Unik, Kanan Box KARTU PESERTA + TTD Kepala Sekolah */}
              <div className="flex flex-col sm:flex-row justify-between gap-5">
                {/* Kolom Kiri */}
                <div className="flex-1 min-w-0 space-y-3">
                  <table className="w-full text-xs sm:text-[13px] border-collapse">
                    <tbody>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold text-slate-700 whitespace-nowrap w-[138px]">
                          No. Peserta / Ruang
                        </td>
                        <td className="py-0.5 pr-2 font-bold w-3">:</td>
                        <td className="py-0.5 font-extrabold text-slate-950 break-words">
                          {card.nomor_peserta_ujian} / {card.ruangan_nama}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold text-slate-700 whitespace-nowrap">
                          NIS / NISN
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-extrabold font-mono text-slate-950">
                          {card.nisn}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold text-slate-700 whitespace-nowrap">
                          Nama
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-black uppercase text-slate-950">
                          {card.nama_lengkap}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold text-slate-700 whitespace-nowrap">
                          Kelas/KK
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-extrabold text-slate-950">
                          {card.nama_kelas}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold text-slate-700 whitespace-nowrap">
                          User
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-extrabold font-mono text-slate-950">
                          {displayUser}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold text-slate-700 whitespace-nowrap">
                          Password
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-black font-mono text-[#5574EA]">
                          <div className="inline-flex items-center gap-2">
                            <span className="text-sm tracking-wider">
                              {canViewSecret ? card.password_ujian : "TERKUNCI"}
                            </span>
                            {canViewSecret && (
                              <button
                                type="button"
                                onClick={handleCopyPass}
                                title="Salin Password Kartu"
                                className="px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[10px] font-bold text-[#5574EA] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copied ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copied ? "Tersalin" : "Salin"}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* QR Code Unik Per Siswa */}
                  <div className="pt-1 flex items-end gap-3">
                    <div className="p-1.5 rounded-lg border border-slate-300 bg-white inline-block shrink-0">
                      <svg
                        viewBox={`0 0 ${qrMatrix.length + 2} ${qrMatrix.length + 2}`}
                        className="w-20 h-20 sm:w-24 sm:h-24"
                        shapeRendering="crispEdges"
                        aria-label={`QR Code Peserta ${card.nama_lengkap}`}
                      >
                        <rect
                          width={qrMatrix.length + 2}
                          height={qrMatrix.length + 2}
                          fill="#ffffff"
                        />
                        {qrMatrix.map((row, r) =>
                          row.map((on, c) =>
                            on ? (
                              <rect
                                key={`${r}-${c}`}
                                x={c + 1}
                                y={r + 1}
                                width={1}
                                height={1}
                                fill="#0f172a"
                              />
                            ) : null
                          )
                        )}
                      </svg>
                    </div>
                    <div className="text-[10px] text-slate-500 leading-snug">
                      <div className="font-bold text-slate-700">QR Validasi Peserta</div>
                      <div>Unik untuk {card.nomor_peserta_ujian}</div>
                    </div>
                  </div>
                </div>

                {/* Kolom Kanan: Kotak KARTU PESERTA & Pengesahan Kepala Sekolah */}
                <div className="sm:w-48 flex flex-col justify-between items-center gap-4 shrink-0">
                  <div className="w-full border-2 border-slate-900 py-2 px-3 text-center font-black text-sm sm:text-base tracking-wider uppercase text-slate-950">
                    KARTU PESERTA
                  </div>

                  <div className="w-full text-center text-[11px] sm:text-xs text-slate-800 space-y-0.5">
                    <div className="font-semibold">{todayIndo}</div>
                    <div className="font-bold">Kepala Sekolah,</div>

                    {/* Stempel Resmi Digital */}
                    <div className="py-2 flex items-center justify-center">
                      <div className="w-14 h-14 rounded-full border-2 border-dashed border-[#5574EA]/50 flex flex-col items-center justify-center text-[8px] font-black text-[#5574EA]/70 uppercase leading-tight -rotate-12 select-none">
                        <span>RESMI</span>
                        <span>PANITIA</span>
                        <span>CBT</span>
                      </div>
                    </div>

                    <div className="font-extrabold underline text-slate-950">
                      Kepala Sekolah
                    </div>
                    <div className="text-[10px] text-slate-500 font-semibold">
                      Panitia Ujian Sekolah
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Tombol Aksi */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              Gunakan <strong>Password</strong> pada kartu ini bersama{" "}
              <strong>Token Ujian</strong> dari Pengawas Ruang.
            </span>
            <div className="flex flex-col-reverse sm:flex-row items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
              {card.eligible && (
                <button
                  type="button"
                  onClick={handlePrint}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Kartu Ujian</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
