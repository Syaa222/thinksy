"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Printer,
  Copy,
  Check,
  Lock,
  IdCard,
  Pencil,
  Save,
  Loader2,
  User,
} from "lucide-react";

export interface DigitalExamCardData {
  id: string;
  nama_lengkap: string;
  nisn: string;
  foto_url?: string | null;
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

export interface ExamCardTemplateData {
  yayasan: string;
  sekolah_nama: string;
  judul_ujian: string;
  tahun_ajaran: string;
  kota_tanggal: string;
  kepala_sekolah_nama: string;
  kepala_sekolah_nbm: string;
}

const DEFAULT_TEMPLATE: ExamCardTemplateData = {
  yayasan: "MAJELIS PENDIDIKAN DASAR DAN MENENGAH",
  sekolah_nama: "SMK MUHAMMADIYAH PAKEM",
  judul_ujian: "ASESMEN TENGAH SEMESTER (ATS)",
  tahun_ajaran: "TAHUN AJARAN 2026/2027",
  kota_tanggal: "Pakem, 7 September 2026",
  kepala_sekolah_nama: "Kepala Sekolah",
  kepala_sekolah_nbm: "NBM -",
};

interface KartuUjianModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: DigitalExamCardData | null;
  sekolahNama?: string;
  cardTemplate?: ExamCardTemplateData | null;
  viewerRole?: "admin" | "siswa";
  onSaved?: () => void;
}

/**
 * Menghasilkan matriks QR unik (25x25) secara deterministik berdasarkan data unik tiap siswa
 * lengkap dengan 3 finder pattern, alignment pattern, dan timing pattern.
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

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  const ar = size - 9;
  const ac = size - 9;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      reserved[ar + r][ac + c] = true;
      grid[ar + r][ac + c] =
        r === 0 || r === 4 || c === 0 || c === 4 || (r === 2 && c === 2);
    }
  }

  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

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
          `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#000000"/>`
        );
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects.join("")}</svg>`;
}

function getInitials(name: string): string {
  const parts = String(name || "S").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function KartuPesertaCard({
  card,
  template,
  compact = false,
  canViewSecret = true,
  onCopyPass,
  copied = false,
}: {
  card: DigitalExamCardData;
  template: ExamCardTemplateData;
  compact?: boolean;
  canViewSecret?: boolean;
  onCopyPass?: () => void;
  copied?: boolean;
}) {
  const fNoPeserta = card.nomor_peserta_ujian || "-";
  const fNisn = card.nisn || "-";
  const fNama = card.nama_lengkap || "Siswa";
  const fPassword = card.password_ujian || "";
  const displayUser = fNisn && fNisn !== "-" ? fNisn : fNoPeserta;

  const qrSeed = `THINKSY-CBT|${card.id}|${fNoPeserta}|${fNisn}|${card.nama_kelas}|${card.ruangan_nama}|${fPassword}`;
  const qrMatrix = useMemo(() => generateUniqueQrMatrix(qrSeed), [qrSeed]);

  return (
    <div
      className={`rounded-md border-2 border-black bg-white text-black ${
        compact ? "p-3 space-y-2.5" : "p-4 sm:p-5 space-y-3.5 shadow-sm"
      }`}
    >
      {/* Kop Surat (Hanya 2 Logo yang Berwarna, Teks & Garis Hitam Putih) */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b-4 border-double border-black">
        <div
          className={`${
            compact ? "w-9 h-9" : "w-12 h-12 sm:w-14 sm:h-14"
          } flex items-center justify-center shrink-0`}
        >
          <img
            src="/logo.png"
            alt="Logo Kiri"
            className={`${
              compact ? "w-8 h-8" : "w-11 h-11 sm:w-13 sm:h-13"
            } object-contain`}
          />
        </div>

        <div className="text-center flex-1 min-w-0 leading-tight">
          <div
            className={`${
              compact ? "text-[7.5px]" : "text-[9px] sm:text-[10px]"
            } font-bold tracking-wider uppercase text-black truncate`}
          >
            {template.yayasan}
          </div>
          <div
            className={`${
              compact ? "text-[11px]" : "text-sm sm:text-lg"
            } font-black tracking-wide uppercase text-black mt-0.5 truncate`}
          >
            {template.sekolah_nama}
          </div>
          <div
            className={`${
              compact ? "text-[9px]" : "text-[11px] sm:text-xs"
            } font-extrabold uppercase text-black mt-0.5 truncate`}
          >
            {template.judul_ujian}
          </div>
          <div
            className={`${
              compact ? "text-[8px]" : "text-[10px] sm:text-[11px]"
            } font-bold uppercase text-black`}
          >
            {template.tahun_ajaran}
          </div>
        </div>

        <div
          className={`${
            compact ? "w-9 h-9" : "w-12 h-12 sm:w-14 sm:h-14"
          } flex items-center justify-center shrink-0`}
        >
          <svg
            viewBox="0 0 64 64"
            className={compact ? "w-8 h-8" : "w-11 h-11 sm:w-13 sm:h-13"}
          >
            <circle cx="32" cy="32" r="29" fill="#1E3A8A" stroke="#0F172A" strokeWidth="2" />
            <circle cx="32" cy="32" r="22" fill="#FFFFFF" />
            <polygon points="32,12 48,44 16,44" fill="#5574EA" />
            <polygon points="32,22 40,40 24,40" fill="#FFFFFF" />
            <circle cx="32" cy="34" r="3" fill="#10B981" />
          </svg>
        </div>
      </div>

      {/* Isi Kartu: Kiri Data + QR Unik Hitam Putih, Kanan Foto Profil Siswa + TTD */}
      <div className="flex justify-between gap-3">
        <div className="flex-1 min-w-0 space-y-2">
          <table
            className={`w-full border-collapse text-black ${
              compact ? "text-[10.5px]" : "text-xs sm:text-[13px]"
            }`}
          >
            <tbody>
              <tr>
                <td
                  className={`py-0.5 pr-1.5 font-bold whitespace-nowrap ${
                    compact ? "w-[104px]" : "w-[138px]"
                  }`}
                >
                  No. Peserta / Ruang
                </td>
                <td className="py-0.5 pr-1 font-bold w-2">:</td>
                <td className="py-0.5 font-extrabold break-words">
                  {fNoPeserta} / {card.ruangan_nama}
                </td>
              </tr>
              <tr>
                <td className="py-0.5 pr-1.5 font-bold whitespace-nowrap">NIS / NISN</td>
                <td className="py-0.5 pr-1 font-bold">:</td>
                <td className="py-0.5 font-extrabold font-mono">{fNisn}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-1.5 font-bold whitespace-nowrap">Nama</td>
                <td className="py-0.5 pr-1 font-bold">:</td>
                <td className="py-0.5 font-black uppercase truncate">{fNama}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-1.5 font-bold whitespace-nowrap">Kelas/KK</td>
                <td className="py-0.5 pr-1 font-bold">:</td>
                <td className="py-0.5 font-extrabold">{card.nama_kelas}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-1.5 font-bold whitespace-nowrap">User</td>
                <td className="py-0.5 pr-1 font-bold">:</td>
                <td className="py-0.5 font-extrabold font-mono">{displayUser}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-1.5 font-bold whitespace-nowrap">Password</td>
                <td className="py-0.5 pr-1 font-bold">:</td>
                <td className="py-0.5 font-black font-mono text-black">
                  <div className="inline-flex items-center gap-1.5">
                    <span className={compact ? "text-[11px] tracking-wider" : "text-sm tracking-wider"}>
                      {canViewSecret && fPassword ? fPassword : "TERKUNCI"}
                    </span>
                    {!compact && canViewSecret && fPassword && onCopyPass && (
                      <button
                        type="button"
                        onClick={onCopyPass}
                        title="Salin Password Kartu"
                        className="px-2 py-0.5 rounded border border-black/30 hover:bg-neutral-100 text-[10px] font-bold text-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copied ? "Tersalin" : "Salin"}</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* QR Code Unik Hitam Putih Per Siswa */}
          <div className="pt-0.5">
            <div className="p-0.5 border border-black bg-white inline-block">
              <svg
                viewBox={`0 0 ${qrMatrix.length + 2} ${qrMatrix.length + 2}`}
                className={compact ? "w-14 h-14" : "w-20 h-20 sm:w-24 sm:h-24"}
                shapeRendering="crispEdges"
                aria-label={`QR Code Peserta ${fNama}`}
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
                        fill="#000000"
                      />
                    ) : null
                  )
                )}
              </svg>
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Foto Profil Siswa + Pengesahan Kepala Sekolah */}
        <div
          className={`${
            compact ? "w-28" : "sm:w-44 w-32"
          } flex flex-col justify-between items-center gap-2 shrink-0`}
        >
          <div
            className={`${
              compact ? "w-16 h-20" : "w-24 h-28"
            } border-2 border-black bg-neutral-50 overflow-hidden flex flex-col items-center justify-center shrink-0`}
          >
            {card.foto_url ? (
              <img
                src={card.foto_url}
                alt={fNama}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-neutral-800 px-1 text-center">
                <User className={compact ? "w-5 h-5 text-neutral-700" : "w-8 h-8 text-neutral-700"} />
                <span className={compact ? "text-[10px] font-black mt-0.5" : "text-xs font-black mt-1"}>
                  {getInitials(fNama)}
                </span>
                <span className={compact ? "text-[7px] font-bold text-neutral-500 uppercase" : "text-[9px] font-bold text-neutral-500 uppercase mt-0.5"}>
                  Foto Profil
                </span>
              </div>
            )}
          </div>

          <div
            className={`w-full text-center text-black leading-tight ${
              compact ? "text-[8.5px]" : "text-[11px] sm:text-xs"
            }`}
          >
            <div className="font-semibold truncate">{template.kota_tanggal}</div>
            <div className="font-bold">Kepala Sekolah,</div>
            <div className={compact ? "py-1 flex items-center justify-center" : "py-1.5 flex items-center justify-center"}>
              <div
                className={`${
                  compact ? "w-9 h-9 text-[6px]" : "w-14 h-14 text-[7.5px]"
                } rounded-full border border-dashed border-black/45 flex flex-col items-center justify-center font-black text-black/60 uppercase leading-tight -rotate-12 select-none`}
              >
                <span>RESMI</span>
                <span>UJIAN</span>
              </div>
            </div>
            <div className="font-extrabold underline truncate">
              {template.kepala_sekolah_nama}
            </div>
            <div className={compact ? "text-[8px] text-neutral-700 truncate" : "text-[10px] text-neutral-700 font-semibold"}>
              {template.kepala_sekolah_nbm}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function KartuUjianModal({
  isOpen,
  onClose,
  card,
  sekolahNama,
  cardTemplate,
  viewerRole = "siswa",
  onSaved,
}: KartuUjianModalProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // Editable state (Student + School Template)
  const [fYayasan, setFYayasan] = useState(DEFAULT_TEMPLATE.yayasan);
  const [fSekolah, setFSekolah] = useState(DEFAULT_TEMPLATE.sekolah_nama);
  const [fJudulUjian, setFJudulUjian] = useState(DEFAULT_TEMPLATE.judul_ujian);
  const [fTahunAjaran, setFTahunAjaran] = useState(DEFAULT_TEMPLATE.tahun_ajaran);
  const [fKotaTanggal, setFKotaTanggal] = useState(DEFAULT_TEMPLATE.kota_tanggal);
  const [fKepsekNama, setFKepsekNama] = useState(DEFAULT_TEMPLATE.kepala_sekolah_nama);
  const [fKepsekNbm, setFKepsekNbm] = useState(DEFAULT_TEMPLATE.kepala_sekolah_nbm);

  const [fNoPeserta, setFNoPeserta] = useState("");
  const [fNisn, setFNisn] = useState("");
  const [fNama, setFNama] = useState("");
  const [fPassword, setFPassword] = useState("");

  useEffect(() => {
    if (!card) return;
    const tpl = cardTemplate || DEFAULT_TEMPLATE;
    setFYayasan(tpl.yayasan || DEFAULT_TEMPLATE.yayasan);
    setFSekolah(tpl.sekolah_nama || sekolahNama || DEFAULT_TEMPLATE.sekolah_nama);
    setFJudulUjian(tpl.judul_ujian || card.periode_kartu_ujian || DEFAULT_TEMPLATE.judul_ujian);
    setFTahunAjaran(tpl.tahun_ajaran || DEFAULT_TEMPLATE.tahun_ajaran);
    setFKotaTanggal(tpl.kota_tanggal || DEFAULT_TEMPLATE.kota_tanggal);
    setFKepsekNama(tpl.kepala_sekolah_nama || DEFAULT_TEMPLATE.kepala_sekolah_nama);
    setFKepsekNbm(tpl.kepala_sekolah_nbm || DEFAULT_TEMPLATE.kepala_sekolah_nbm);

    setFNoPeserta(card.nomor_peserta_ujian || "");
    setFNisn(card.nisn || "");
    setFNama(card.nama_lengkap || "");
    setFPassword(card.password_ujian || "");
    setIsEditing(false);
    setSaveMsg(null);
  }, [card, cardTemplate, sekolahNama, isOpen]);

  const qrSeed = card
    ? `THINKSY-CBT|${card.id}|${fNoPeserta}|${fNisn}|${card.nama_kelas}|${card.ruangan_nama}|${fPassword}`
    : "";

  const qrMatrix = useMemo(
    () => (qrSeed ? generateUniqueQrMatrix(qrSeed) : []),
    [qrSeed]
  );

  if (!isOpen || !card) return null;

  const canViewSecret =
    (card.eligible || viewerRole === "admin") && Boolean(fPassword);
  const displayUser = fNisn && fNisn !== "-" ? fNisn : fNoPeserta;

  const handleCopyPass = () => {
    if (!fPassword) return;
    navigator.clipboard?.writeText(fPassword).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveCardData = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch("/api/admin/ujian-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_exam_card_data",
          studentId: card.id,
          nama_lengkap: fNama,
          nisn: fNisn,
          nomor_peserta_ujian: fNoPeserta,
          password_ujian: fPassword,
          yayasan: fYayasan,
          sekolah_nama: fSekolah,
          judul_ujian: fJudulUjian,
          tahun_ajaran: fTahunAjaran,
          kota_tanggal: fKotaTanggal,
          kepala_sekolah_nama: fKepsekNama,
          kepala_sekolah_nbm: fKepsekNbm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan data kartu.");
      setSaveMsg("Perubahan kartu peserta tersimpan.");
      setIsEditing(false);
      if (onSaved) onSaved();
    } catch (err: any) {
      setSaveMsg(err?.message || "Gagal menyimpan data kartu.");
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    const qrSvg = renderQrSvgString(qrMatrix, 104);
    const origin = window.location.origin;
    const photoHtml = card.foto_url
      ? `<img src="${card.foto_url}" alt="${fNama}" style="width:100%;height:100%;object-fit:cover;display:block;" />`
      : `<div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f8fafc;color:#111;font-weight:900;font-size:20px;">${getInitials(fNama)}<span style="font-size:9px;font-weight:700;margin-top:4px;color:#555;">PROFIL SISWA</span></div>`;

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
        <title>Kartu Peserta Ujian — ${fNama}</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #000000; background: #ffffff; }
          .sheet { max-width: 680px; margin: 0 auto; border: 2px solid #000000; padding: 14px 18px 16px; background: #ffffff; }
          .kop { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 10px; border-bottom: 4px double #000000; }
          .kop-logo { width: 54px; height: 54px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
          .kop-mid { text-align: center; flex: 1; line-height: 1.25; }
          .kop-sub { font-size: 10px; font-weight: 700; letter-spacing: 0.03em; color: #000; }
          .kop-school { font-size: 17px; font-weight: 900; margin-top: 2px; color: #000; }
          .kop-exam { font-size: 13px; font-weight: 800; margin-top: 2px; color: #000; }
          .kop-year { font-size: 11px; font-weight: 700; margin-top: 1px; color: #000; }
          .body { display: flex; justify-content: space-between; gap: 16px; margin-top: 12px; }
          .left { flex: 1; min-width: 0; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; color: #000; }
          td { padding: 2.5px 2px; vertical-align: top; }
          td.lbl { width: 148px; font-weight: 700; }
          td.sep { width: 12px; font-weight: 700; }
          td.val { font-weight: 800; }
          .qr-wrap { margin-top: 10px; display: inline-block; padding: 3px; border: 1px solid #000; background: #fff; }
          .right { width: 195px; display: flex; flex-direction: column; justify-content: space-between; align-items: center; flex-shrink: 0; }
          .photo-box { width: 92px; height: 114px; border: 2px solid #000; overflow: hidden; background: #fff; }
          .sign { width: 100%; text-align: center; font-size: 11.5px; margin-top: 14px; color: #000; }
          .sign-space { height: 42px; display: flex; align-items: center; justify-content: center; }
          .stamp { width: 56px; height: 56px; border-radius: 999px; border: 1.5px dashed #333; display: flex; align-items: center; justify-content: center; font-size: 7.5px; font-weight: 800; color: #333; text-transform: uppercase; transform: rotate(-12deg); }
          .sign-name { font-weight: 800; text-decoration: underline; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="kop">
            <div class="kop-logo">
              <img src="${origin}/logo.png" alt="Logo" style="width:50px;height:50px;object-fit:contain;" />
            </div>
            <div class="kop-mid">
              <div class="kop-sub">${fYayasan.toUpperCase()}</div>
              <div class="kop-school">${fSekolah.toUpperCase()}</div>
              <div class="kop-exam">${fJudulUjian.toUpperCase()}</div>
              <div class="kop-year">${fTahunAjaran.toUpperCase()}</div>
            </div>
            <div class="kop-logo">
              <svg viewBox="0 0 64 64" width="52" height="52" xmlns="http://www.w3.org/2000/svg">
                <circle cx="32" cy="32" r="29" fill="#1E3A8A" stroke="#0F172A" stroke-width="2"/>
                <circle cx="32" cy="32" r="22" fill="#FFFFFF"/>
                <polygon points="32,12 48,44 16,44" fill="#5574EA"/>
                <polygon points="32,22 40,40 24,40" fill="#FFFFFF"/>
                <circle cx="32" cy="34" r="3" fill="#10B981"/>
              </svg>
            </div>
          </div>
          <div class="body">
            <div class="left">
              <table>
                <tr><td class="lbl">No. Peserta / Ruang</td><td class="sep">:</td><td class="val">${fNoPeserta} / ${card.ruangan_nama}</td></tr>
                <tr><td class="lbl">NIS / NISN</td><td class="sep">:</td><td class="val">${fNisn}</td></tr>
                <tr><td class="lbl">Nama</td><td class="sep">:</td><td class="val">${fNama.toUpperCase()}</td></tr>
                <tr><td class="lbl">Kelas/KK</td><td class="sep">:</td><td class="val">${card.nama_kelas}</td></tr>
                <tr><td class="lbl">User</td><td class="sep">:</td><td class="val">${displayUser}</td></tr>
                <tr><td class="lbl">Password</td><td class="sep">:</td><td class="val">${canViewSecret ? fPassword : "TERKUNCI"}</td></tr>
              </table>
              <div class="qr-wrap">${qrSvg}</div>
            </div>
            <div class="right">
              <div class="photo-box">${photoHtml}</div>
              <div class="sign">
                <div>${fKotaTanggal}</div>
                <div>Kepala Sekolah,</div>
                <div class="sign-space">
                  <div class="stamp">RESMI<br/>SEKOLAH</div>
                </div>
                <div class="sign-name">${fKepsekNama}</div>
                <div style="font-size:10.5px;">${fKepsekNbm}</div>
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
        {/* Top Modal Bar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <IdCard className="w-5 h-5 text-white shrink-0" />
            <span className="text-sm font-black tracking-tight truncate">
              Kartu Peserta Ujian (Hitam Putih)
            </span>
          </div>
          <div className="flex items-center gap-2">
            {viewerRole === "admin" && (
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className={`px-3 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isEditing
                    ? "bg-white text-slate-900"
                    : "bg-[#5574EA] hover:bg-[#4361D6] text-white"
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isEditing ? "Lihat Kartu" : "Edit Data Kartu"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {saveMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {saveMsg}
            </div>
          )}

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
          ) : isEditing && viewerRole === "admin" ? (
            /* FORM EDIT DATA KARTU (ADMIN SEKOLAH) */
            <form onSubmit={handleSaveCardData} className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-black text-slate-900">
                  Kop Surat & Pengesahan Sekolah (Berlaku untuk Semua Kartu)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Lembaga / Majelis
                    </label>
                    <input
                      type="text"
                      value={fYayasan}
                      onChange={(e) => setFYayasan(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Nama Sekolah
                    </label>
                    <input
                      type="text"
                      value={fSekolah}
                      onChange={(e) => setFSekolah(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Judul Asesmen / Ujian
                    </label>
                    <input
                      type="text"
                      value={fJudulUjian}
                      onChange={(e) => setFJudulUjian(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Tahun Ajaran
                    </label>
                    <input
                      type="text"
                      value={fTahunAjaran}
                      onChange={(e) => setFTahunAjaran(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Kota & Tanggal Cetak
                    </label>
                    <input
                      type="text"
                      value={fKotaTanggal}
                      onChange={(e) => setFKotaTanggal(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Nama Kepala Sekolah
                    </label>
                    <input
                      type="text"
                      value={fKepsekNama}
                      onChange={(e) => setFKepsekNama(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      NIP / NBM Kepala Sekolah
                    </label>
                    <input
                      type="text"
                      value={fKepsekNbm}
                      onChange={(e) => setFKepsekNbm(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-black text-slate-900">
                  Data Peserta Siswa Ini
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      No. Peserta
                    </label>
                    <input
                      type="text"
                      value={fNoPeserta}
                      onChange={(e) => setFNoPeserta(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      NIS / NISN
                    </label>
                    <input
                      type="text"
                      value={fNisn}
                      onChange={(e) => setFNisn(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Nama Lengkap Siswa
                    </label>
                    <input
                      type="text"
                      value={fNama}
                      onChange={(e) => setFNama(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Password Kartu Ujian
                    </label>
                    <input
                      type="text"
                      value={fPassword}
                      onChange={(e) => setFPassword(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#5574EA] hover:bg-[#4361D6] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Simpan Data Kartu</span>
                </button>
              </div>
            </form>
          ) : (
            /* KARTU PESERTA HITAM PUTIH — HANYA LOGO YANG BERWARNA, PROFIL SISWA DI KANAN ATAS */
            <div className="rounded-md border-2 border-black bg-white p-4 sm:p-5 shadow-sm space-y-3.5 text-black">
              {/* Kop Surat (Logo Berwarna Kiri & Kanan, Teks & Garis Hitam Putih) */}
              <div className="flex items-center justify-between gap-3 pb-2.5 border-b-4 border-double border-black">
                <div className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center shrink-0">
                  <img
                    src="/logo.png"
                    alt="Logo Kiri"
                    className="w-11 h-11 sm:w-13 sm:h-13 object-contain"
                  />
                </div>

                <div className="text-center flex-1 min-w-0 leading-tight">
                  <div className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-black">
                    {fYayasan}
                  </div>
                  <div className="text-sm sm:text-lg font-black tracking-wide uppercase text-black mt-0.5 truncate">
                    {fSekolah}
                  </div>
                  <div className="text-[11px] sm:text-xs font-extrabold uppercase text-black mt-0.5">
                    {fJudulUjian}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-bold uppercase text-black">
                    {fTahunAjaran}
                  </div>
                </div>

                {/* Emblem Sekolah Berwarna di Kanan */}
                <div className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-13 sm:h-13">
                    <circle cx="32" cy="32" r="29" fill="#1E3A8A" stroke="#0F172A" strokeWidth="2" />
                    <circle cx="32" cy="32" r="22" fill="#FFFFFF" />
                    <polygon points="32,12 48,44 16,44" fill="#5574EA" />
                    <polygon points="32,22 40,40 24,40" fill="#FFFFFF" />
                    <circle cx="32" cy="34" r="3" fill="#10B981" />
                  </svg>
                </div>
              </div>

              {/* Isi Kartu: Kiri Data + QR Hitam Putih, Kanan Foto Profil Siswa + TTD Kepala Sekolah */}
              <div className="flex flex-col sm:flex-row justify-between gap-4">
                {/* Kolom Kiri */}
                <div className="flex-1 min-w-0 space-y-2.5">
                  <table className="w-full text-xs sm:text-[13px] border-collapse text-black">
                    <tbody>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold whitespace-nowrap w-[138px]">
                          No. Peserta / Ruang
                        </td>
                        <td className="py-0.5 pr-2 font-bold w-3">:</td>
                        <td className="py-0.5 font-extrabold break-words">
                          {fNoPeserta} / {card.ruangan_nama}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold whitespace-nowrap">
                          NIS / NISN
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-extrabold font-mono">{fNisn}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold whitespace-nowrap">
                          Nama
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-black uppercase">{fNama}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold whitespace-nowrap">
                          Kelas/KK
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-extrabold">{card.nama_kelas}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold whitespace-nowrap">
                          User
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-extrabold font-mono">
                          {displayUser}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 font-bold whitespace-nowrap">
                          Password
                        </td>
                        <td className="py-0.5 pr-2 font-bold">:</td>
                        <td className="py-0.5 font-black font-mono text-black">
                          <div className="inline-flex items-center gap-2">
                            <span className="text-sm tracking-wider">
                              {canViewSecret ? fPassword : "TERKUNCI"}
                            </span>
                            {canViewSecret && (
                              <button
                                type="button"
                                onClick={handleCopyPass}
                                title="Salin Password Kartu"
                                className="px-2 py-0.5 rounded border border-black/30 hover:bg-neutral-100 text-[10px] font-bold text-black inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copied ? (
                                  <Check className="w-3 h-3" />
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

                  {/* QR Code Unik Hitam Putih Per Siswa */}
                  <div className="pt-1 flex items-end gap-3">
                    <div className="p-1 border border-black bg-white inline-block shrink-0">
                      <svg
                        viewBox={`0 0 ${qrMatrix.length + 2} ${qrMatrix.length + 2}`}
                        className="w-20 h-20 sm:w-24 sm:h-24"
                        shapeRendering="crispEdges"
                        aria-label={`QR Code Peserta ${fNama}`}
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
                                fill="#000000"
                              />
                            ) : null
                          )
                        )}
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Kolom Kanan: Foto Profil Siswa (Pengganti kotak KARTU PESERTA) + Pengesahan Kepala Sekolah */}
                <div className="sm:w-48 flex flex-col justify-between items-center gap-3 shrink-0">
                  <div className="w-24 h-28 border-2 border-black bg-neutral-50 overflow-hidden flex flex-col items-center justify-center shrink-0">
                    {card.foto_url ? (
                      <img
                        src={card.foto_url}
                        alt={fNama}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-neutral-800 px-2 text-center">
                        <User className="w-8 h-8 text-neutral-700" />
                        <span className="text-xs font-black mt-1">
                          {getInitials(fNama)}
                        </span>
                        <span className="text-[9px] font-bold text-neutral-500 uppercase mt-0.5">
                          Foto Profil
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="w-full text-center text-[11px] sm:text-xs text-black space-y-0.5">
                    <div className="font-semibold">{fKotaTanggal}</div>
                    <div className="font-bold">Kepala Sekolah,</div>

                    {/* Stempel Hitam Putih */}
                    <div className="py-1.5 flex items-center justify-center">
                      <div className="w-14 h-14 rounded-full border-2 border-dashed border-black/45 flex flex-col items-center justify-center text-[7.5px] font-black text-black/60 uppercase leading-tight -rotate-12 select-none">
                        <span>RESMI</span>
                        <span>PANITIA</span>
                        <span>UJIAN</span>
                      </div>
                    </div>

                    <div className="font-extrabold underline text-black">
                      {fKepsekNama}
                    </div>
                    <div className="text-[10px] text-neutral-700 font-semibold">
                      {fKepsekNbm}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Tombol Aksi */}
          {!isEditing && (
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
                {(card.eligible || viewerRole === "admin") && (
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
          )}
        </div>
      </div>
    </div>
  );
}
