export const ROLLING_TOKEN_INTERVAL_MS = 5 * 60 * 1000; // 5 menit
export const ROLLING_TOKEN_GRACE_MS = 30 * 1000; // 30 detik grace period

const TOKEN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface ExamLiveConfig {
  tingkat?: 10 | 11 | 12;
  jurusan?: string[];
  acak_soal?: boolean;
  acak_opsi?: boolean;
  rolling_token?: boolean;
  tampilkan_nilai?: boolean;
  token_salt?: string;
  token_rotated_at?: number;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function normalizeTokenInput(token: string): string {
  return String(token || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function generateRollingTokenForWindow(
  examId: string,
  salt: string,
  windowIndex: number
): string {
  const baseSeed = `thinksy-cbt:${examId}:${salt || "v1"}:${windowIndex}`;
  let state = hashSeed(baseSeed);
  let raw = "";
  for (let i = 0; i < 6; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const idx = state % TOKEN_ALPHABET.length;
    raw += TOKEN_ALPHABET[idx];
  }
  return `${raw.slice(0, 3)}-${raw.slice(3, 6)}`;
}

export function getRollingTokenState(
  examId: string,
  salt?: string | null,
  nowMs: number = Date.now()
): {
  token: string;
  rawToken: string;
  windowIndex: number;
  remainingSeconds: number;
  nextRotationAt: number;
} {
  const safeSalt = String(salt || "v1");
  const windowIndex = Math.floor(nowMs / ROLLING_TOKEN_INTERVAL_MS);
  const nextRotationAt = (windowIndex + 1) * ROLLING_TOKEN_INTERVAL_MS;
  const remainingSeconds = Math.max(
    1,
    Math.ceil((nextRotationAt - nowMs) / 1000)
  );
  const token = generateRollingTokenForWindow(examId, safeSalt, windowIndex);
  return {
    token,
    rawToken: normalizeTokenInput(token),
    windowIndex,
    remainingSeconds,
    nextRotationAt,
  };
}

export function verifyRollingToken(
  examId: string,
  inputToken: string,
  salt?: string | null,
  rotatedAtMs?: number | null,
  nowMs: number = Date.now()
): boolean {
  const normalized = normalizeTokenInput(inputToken);
  if (!normalized || normalized.length < 4) return false;

  const safeSalt = String(salt || "v1");
  const windowIndex = Math.floor(nowMs / ROLLING_TOKEN_INTERVAL_MS);
  const currentToken = normalizeTokenInput(
    generateRollingTokenForWindow(examId, safeSalt, windowIndex)
  );
  if (normalized === currentToken) return true;

  // Grace period 30 detik saat pergantian window 5 menit (kecuali baru dirotasi manual)
  const elapsedInWindow = nowMs - windowIndex * ROLLING_TOKEN_INTERVAL_MS;
  const recentlyManualRotated =
    typeof rotatedAtMs === "number" &&
    nowMs - rotatedAtMs < ROLLING_TOKEN_INTERVAL_MS;

  if (!recentlyManualRotated && elapsedInWindow <= ROLLING_TOKEN_GRACE_MS) {
    const prevToken = normalizeTokenInput(
      generateRollingTokenForWindow(examId, safeSalt, windowIndex - 1)
    );
    if (normalized === prevToken) return true;
  }

  return false;
}

export function parseExamLiveConfig(deskripsi?: string | null): ExamLiveConfig {
  const text = String(deskripsi || "");
  const out: ExamLiveConfig = {};

  const targetMatch = text.match(/<!--\s*EXAM_TARGET:(.*?)\s*-->/);
  if (targetMatch) {
    try {
      const parsed = JSON.parse(targetMatch[1]);
      if (parsed.tingkat) out.tingkat = Number(parsed.tingkat) as 10 | 11 | 12;
      if (Array.isArray(parsed.jurusan)) out.jurusan = parsed.jurusan;
      if (typeof parsed.acak_soal === "boolean") out.acak_soal = parsed.acak_soal;
      if (typeof parsed.acak_opsi === "boolean") out.acak_opsi = parsed.acak_opsi;
      if (typeof parsed.rolling_token === "boolean")
        out.rolling_token = parsed.rolling_token;
      if (typeof parsed.tampilkan_nilai === "boolean")
        out.tampilkan_nilai = parsed.tampilkan_nilai;
      if (typeof parsed.token_salt === "string") out.token_salt = parsed.token_salt;
      if (typeof parsed.token_rotated_at === "number")
        out.token_rotated_at = parsed.token_rotated_at;
    } catch {}
  }

  const liveMatch = text.match(/<!--\s*EXAM_LIVE:(.*?)\s*-->/);
  if (liveMatch) {
    try {
      const parsed = JSON.parse(liveMatch[1]);
      if (typeof parsed.acak_soal === "boolean") out.acak_soal = parsed.acak_soal;
      if (typeof parsed.acak_opsi === "boolean") out.acak_opsi = parsed.acak_opsi;
      if (typeof parsed.rolling_token === "boolean")
        out.rolling_token = parsed.rolling_token;
      if (typeof parsed.tampilkan_nilai === "boolean")
        out.tampilkan_nilai = parsed.tampilkan_nilai;
      if (typeof parsed.token_salt === "string") out.token_salt = parsed.token_salt;
      if (typeof parsed.token_rotated_at === "number")
        out.token_rotated_at = parsed.token_rotated_at;
    } catch {}
  }

  return out;
}

export function embedExamLiveConfig(
  deskripsi: string | null | undefined,
  patch: Partial<ExamLiveConfig>
): string {
  const existing = parseExamLiveConfig(deskripsi);
  const merged: ExamLiveConfig = { ...existing, ...patch };
  const cleanText = String(deskripsi || "")
    .replace(/<!--\s*EXAM_LIVE:.*?\s*-->/g, "")
    .replace(/<!--\s*EXAM_TARGET:.*?\s*-->/g, "")
    .trim();

  const targetMeta = {
    tingkat: merged.tingkat || 10,
    jurusan: Array.isArray(merged.jurusan) ? merged.jurusan : [],
    acak_soal: merged.acak_soal !== false,
    acak_opsi: merged.acak_opsi !== false,
    rolling_token: merged.rolling_token !== false,
    tampilkan_nilai: merged.tampilkan_nilai !== false,
    token_salt: merged.token_salt || "v1",
    token_rotated_at: merged.token_rotated_at || undefined,
  };

  return `${cleanText ? `${cleanText}\n` : ""}<!-- EXAM_TARGET:${JSON.stringify(targetMeta)} -->`;
}
