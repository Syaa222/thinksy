export const TINGKAT_OPTIONS = [
  { value: 10, roman: "X", label: "Kelas X (10)" },
  { value: 11, roman: "XI", label: "Kelas XI (11)" },
  { value: 12, roman: "XII", label: "Kelas XII (12)" },
] as const;

export type TingkatValue = 10 | 11 | 12;

export const DEFAULT_JURUSAN_SEED: Array<{
  kode: string;
  nama_lengkap: string;
  urutan: number;
}> = [
  { kode: "TKR", nama_lengkap: "Teknik Kendaraan Ringan", urutan: 1 },
  { kode: "TSM", nama_lengkap: "Teknik Sepeda Motor", urutan: 2 },
  { kode: "DPIB", nama_lengkap: "Desain Pemodelan & Informasi Bangunan", urutan: 3 },
  { kode: "RPL", nama_lengkap: "Rekayasa Perangkat Lunak", urutan: 4 },
  { kode: "ANIMASI", nama_lengkap: "Animasi", urutan: 5 },
  { kode: "PBS", nama_lengkap: "Perbankan Syariah", urutan: 6 },
];

export function tingkatToRoman(tingkat?: number | null): string {
  if (Number(tingkat) === 12) return "XII";
  if (Number(tingkat) === 11) return "XI";
  return "X";
}

export function parseTingkatFromNamaKelas(namaKelas?: string | null): number {
  const clean = String(namaKelas || "").trim().toUpperCase();
  if (!clean) return 10;
  if (/^(XII\b|12\b|KELAS\s*12\b|KELAS\s*XII\b)/.test(clean)) return 12;
  if (/^(XI\b|11\b|KELAS\s*11\b|KELAS\s*XI\b)/.test(clean)) return 11;
  if (/^(X\b|10\b|KELAS\s*10\b|KELAS\s*X\b)/.test(clean)) return 10;
  if (/\b9\b|IX|KELAS\s*9/i.test(clean)) return 9;
  if (/\b8\b|VIII|KELAS\s*8/i.test(clean)) return 8;
  if (/\b7\b|VII|KELAS\s*7/i.test(clean)) return 7;
  return 10;
}

export function formatNamaKelas(
  tingkat: number,
  kodeJurusan: string,
  kodeParalel?: string | null
): string {
  const roman = tingkatToRoman(tingkat);
  const kode = String(kodeJurusan || "").trim().toUpperCase();
  const paralel = String(kodeParalel || "").trim().toUpperCase();
  return paralel ? `${roman} ${kode} ${paralel}` : `${roman} ${kode}`;
}

export function generateParalelLabels(
  count: number,
  style: "alpha" | "numeric" = "alpha"
): string[] {
  const safeCount = Math.max(1, Math.min(12, Math.floor(count || 1)));
  if (safeCount === 1) return [""];
  if (style === "numeric") {
    return Array.from({ length: safeCount }, (_, i) => String(i + 1));
  }
  return Array.from({ length: safeCount }, (_, i) =>
    String.fromCharCode(65 + i)
  );
}

export interface SortableKelasLike {
  tingkat?: number | null;
  jurusan_urutan?: number | null;
  jurusan_kode?: string | null;
  kode_paralel?: string | null;
  nama_kelas: string;
}

export function sortKelasItems<T extends SortableKelasLike>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = Number(a.tingkat || parseTingkatFromNamaKelas(a.nama_kelas));
    const tb = Number(b.tingkat || parseTingkatFromNamaKelas(b.nama_kelas));
    if (ta !== tb) return ta - tb;

    const ua = Number(a.jurusan_urutan ?? 999);
    const ub = Number(b.jurusan_urutan ?? 999);
    if (ua !== ub) return ua - ub;

    const ja = String(a.jurusan_kode || "").toUpperCase();
    const jb = String(b.jurusan_kode || "").toUpperCase();
    if (ja !== jb) return ja.localeCompare(jb);

    const pa = String(a.kode_paralel || "").toUpperCase();
    const pb = String(b.kode_paralel || "").toUpperCase();
    if (pa !== pb) return pa.localeCompare(pb, "id", { numeric: true });

    return a.nama_kelas.localeCompare(b.nama_kelas, "id", { numeric: true });
  });
}
