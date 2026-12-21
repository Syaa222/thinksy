import fs from "fs";
import path from "path";

export type AgendaTargetType = "all" | "class" | "kelas" | "student";

export interface StudentKelasInfo {
  id?: string | null;
  nama_kelas?: string | null;
}

export interface TargetedAgendaRecord {
  id: string;
  judul: string;
  deskripsi?: string | null;
  kategori: string;
  tanggal: string; // YYYY-MM-DD
  jam_mulai?: string | null;
  jam_selesai?: string | null;
  jam?: string | null;
  lokasi?: string | null;
  sekolah_id?: string | null;
  target_type: AgendaTargetType;
  target_class_ids: string[];
  target_class_names?: string[];
  target_kelas_ids?: string[];
  target_kelas_names?: string[];
  target_student_ids: string[];
  target_student_names?: string[];
  created_by?: string | null;
  updated_at?: string;
}

interface AgendaStoreFile {
  agendas: TargetedAgendaRecord[];
  deletedIds: string[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "academic_agendas.json");

function ensureStoreFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_FILE)) {
      const initial: AgendaStoreFile = { agendas: [], deletedIds: [] };
      fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), "utf8");
    }
  } catch (err) {
    console.warn("[ACADEMIC AGENDAS] Gagal inisialisasi file:", err);
  }
}

function readStore(): AgendaStoreFile {
  try {
    ensureStoreFile();
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      return {
        agendas: Array.isArray(parsed?.agendas) ? parsed.agendas : [],
        deletedIds: Array.isArray(parsed?.deletedIds) ? parsed.deletedIds : [],
      };
    }
  } catch (err) {
    console.warn("[ACADEMIC AGENDAS] Gagal membaca store:", err);
  }
  return { agendas: [], deletedIds: [] };
}

function writeStore(store: AgendaStoreFile) {
  try {
    ensureStoreFile();
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch (err) {
    console.warn("[ACADEMIC AGENDAS] Gagal menulis store:", err);
  }
}

function normalizeStrList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .map((v) => (typeof v === "string" ? v.trim() : String(v || "").trim()))
        .filter(Boolean)
    )
  );
}

export function normalizeTargetType(raw: unknown): AgendaTargetType {
  if (raw === "class" || raw === "kelas" || raw === "student" || raw === "all") {
    return raw;
  }
  return "all";
}

export function getStoredAgendas(): {
  agendas: TargetedAgendaRecord[];
  deletedIds: Set<string>;
} {
  const store = readStore();
  return {
    agendas: store.agendas,
    deletedIds: new Set(store.deletedIds.map((id) => String(id).trim())),
  };
}

export function upsertStoredAgenda(
  input: Partial<TargetedAgendaRecord> & { id: string; judul: string; tanggal: string }
): TargetedAgendaRecord {
  const store = readStore();
  const cleanId = String(input.id).trim();
  const targetType = normalizeTargetType(input.target_type);

  const record: TargetedAgendaRecord = {
    id: cleanId,
    judul: String(input.judul).trim(),
    deskripsi: input.deskripsi ?? null,
    kategori: (input.kategori || "agenda") as TargetedAgendaRecord["kategori"],
    tanggal: String(input.tanggal).trim(),
    jam_mulai: input.jam_mulai ?? input.jam ?? null,
    jam_selesai: input.jam_selesai ?? null,
    jam: input.jam ?? input.jam_mulai ?? null,
    lokasi: input.lokasi ?? null,
    sekolah_id: input.sekolah_id ?? null,
    target_type: targetType,
    target_class_ids: targetType === "class" ? normalizeStrList(input.target_class_ids) : [],
    target_class_names: targetType === "class" ? normalizeStrList(input.target_class_names) : [],
    target_kelas_ids: targetType === "kelas" ? normalizeStrList(input.target_kelas_ids) : [],
    target_kelas_names: targetType === "kelas" ? normalizeStrList(input.target_kelas_names) : [],
    target_student_ids: targetType === "student" ? normalizeStrList(input.target_student_ids) : [],
    target_student_names:
      targetType === "student" ? normalizeStrList(input.target_student_names) : [],
    created_by: input.created_by ?? null,
    updated_at: new Date().toISOString(),
  };

  const existingIdx = store.agendas.findIndex((a) => String(a.id).trim() === cleanId);
  if (existingIdx >= 0) {
    store.agendas[existingIdx] = {
      ...store.agendas[existingIdx],
      ...record,
    };
  } else {
    store.agendas = [record, ...store.agendas];
  }

  store.deletedIds = store.deletedIds.filter((d) => String(d).trim() !== cleanId);
  writeStore(store);
  return record;
}

export function deleteStoredAgenda(id: string): boolean {
  if (!id) return false;
  const cleanId = String(id).trim();
  const store = readStore();
  store.agendas = store.agendas.filter((a) => String(a.id).trim() !== cleanId);
  if (!store.deletedIds.includes(cleanId)) {
    store.deletedIds.push(cleanId);
  }
  writeStore(store);
  return true;
}

/**
 * Menggabungkan agenda dari database Supabase `agenda_akademik` dan local store `academic_agendas.json`.
 * Metadata target dari store diprioritaskan, dan item yang sudah dihapus di store tidak dimunculkan lagi.
 */
export function mergeDbAndStoredAgendas(dbRows: any[] = []): TargetedAgendaRecord[] {
  const { agendas: storedList, deletedIds } = getStoredAgendas();
  const byId = new Map<string, TargetedAgendaRecord>();

  // 1. Masukkan data DB sebagai baseline
  for (const row of dbRows) {
    if (!row || !row.id) continue;
    const id = String(row.id).trim();
    if (deletedIds.has(id)) continue;

    byId.set(id, {
      id,
      judul: row.judul || "Agenda Akademik",
      deskripsi: row.deskripsi ?? null,
      kategori: row.kategori || "agenda",
      tanggal: row.tanggal,
      jam_mulai: row.jam_mulai ?? null,
      jam_selesai: row.jam_selesai ?? null,
      jam: row.jam_mulai || row.jam || null,
      lokasi: row.lokasi ?? null,
      sekolah_id: row.sekolah_id ?? null,
      target_type: normalizeTargetType(row.target_type),
      target_class_ids: normalizeStrList(row.target_class_ids),
      target_class_names: normalizeStrList(row.target_class_names),
      target_kelas_ids: normalizeStrList(row.target_kelas_ids),
      target_kelas_names: normalizeStrList(row.target_kelas_names),
      target_student_ids: normalizeStrList(row.target_student_ids),
      target_student_names: normalizeStrList(row.target_student_names),
    });
  }

  // 2. Override / tambahkan dengan data store yang menyimpan targeting & perubahan guru terbaru
  for (const st of storedList) {
    const id = String(st.id).trim();
    if (deletedIds.has(id)) continue;
    const prev = byId.get(id);
    byId.set(id, prev ? { ...prev, ...st } : st);
  }

  return Array.from(byId.values()).sort((a, b) =>
    String(a.tanggal || "").localeCompare(String(b.tanggal || ""))
  );
}

function addKelasTokens(set: Set<string>, raw?: string | null) {
  if (!raw) return;
  const clean = String(raw).toLowerCase().trim();
  if (!clean) return;
  set.add(clean);
  const withoutPrefix = clean.replace(/^kelas\s+/i, "").trim();
  if (withoutPrefix) {
    set.add(withoutPrefix);
    set.add(`kelas ${withoutPrefix}`);
  }
}

/**
 * Memeriksa apakah suatu agenda boleh dilihat oleh siswa berdasarkan:
 * - target_type === "all": semua siswa
 * - target_type === "class": Classes per tajuk mapel (Matematika, Coding, IPA, Bahasa Inggris, dll)
 * - target_type === "kelas": Jurusan siswa (TKR, TSM, DPIB, RPL, ANIMASI, PBS)
 * - target_type === "student": ID siswa khusus
 */
export function isAgendaVisibleToStudent(
  agenda: Partial<TargetedAgendaRecord>,
  studentId?: string | null,
  enrolledClasses: any[] = [],
  studentKelasInfo?: StudentKelasInfo | null
): boolean {
  const targetType = normalizeTargetType(agenda?.target_type);

  if (targetType === "all") {
    return true;
  }

  if (targetType === "student") {
    const cleanStudentId = (studentId || "").toLowerCase().trim();
    if (!cleanStudentId) return false;
    const targets = normalizeStrList(agenda.target_student_ids).map((s) =>
      s.toLowerCase().trim()
    );
    return targets.includes(cleanStudentId);
  }

  if (targetType === "kelas") {
    const targetTokens = new Set<string>();
    normalizeStrList(agenda.target_kelas_ids).forEach((v) => addKelasTokens(targetTokens, v));
    normalizeStrList(agenda.target_kelas_names).forEach((v) => addKelasTokens(targetTokens, v));
    if (targetTokens.size === 0) return false;

    const studentTokens = new Set<string>();
    if (studentKelasInfo?.id) addKelasTokens(studentTokens, studentKelasInfo.id);
    if (studentKelasInfo?.nama_kelas) addKelasTokens(studentTokens, studentKelasInfo.nama_kelas);
    if (studentTokens.size === 0) return false;

    for (const tk of targetTokens) {
      if (studentTokens.has(tk)) return true;
    }
    return false;
  }

  if (targetType === "class") {
    if (!Array.isArray(enrolledClasses) || enrolledClasses.length === 0) {
      return false;
    }
    const targetClasses = [
      ...normalizeStrList(agenda.target_class_ids),
      ...normalizeStrList(agenda.target_class_names),
    ].map((c) => c.toLowerCase().trim());
    if (targetClasses.length === 0) return false;

    const studentClassTokens = new Set<string>();
    for (const cls of enrolledClasses) {
      if (!cls || typeof cls !== "object") continue;
      [cls.id, cls.kode_kelas, cls.subjectCode, cls.mata_pelajaran, cls.mapel, cls.nama_kelas, cls.name]
        .filter(Boolean)
        .forEach((v) => studentClassTokens.add(String(v).toLowerCase().trim()));
    }

    return targetClasses.some((tc) => studentClassTokens.has(tc));
  }

  return true;
}

export function filterAgendasForStudent<T extends Partial<TargetedAgendaRecord>>(
  agendas: T[],
  studentId?: string | null,
  enrolledClasses: any[] = [],
  studentKelasInfo?: StudentKelasInfo | null
): T[] {
  if (!Array.isArray(agendas)) return [];
  return agendas.filter((ag) =>
    isAgendaVisibleToStudent(ag, studentId, enrolledClasses, studentKelasInfo)
  );
}

export function filterAgendasExcludingInactiveClasses<
  T extends Partial<TargetedAgendaRecord>,
>(agendas: T[], isClassInactive: (idOrName?: string | null) => boolean): T[] {
  if (!Array.isArray(agendas)) return [];
  return agendas.filter((ag) => {
    if (normalizeTargetType(ag?.target_type) !== "class") return true;
    const targets = [
      ...normalizeStrList(ag.target_class_ids),
      ...normalizeStrList(ag.target_class_names),
    ];
    if (targets.length === 0) return true;
    // Sembunyikan jika seluruh target class pada agenda ini sedang diarsipkan/dihapus
    return targets.some((t) => !isClassInactive(t));
  });
}

export function removeClassTargetsFromStoredAgendas(identifiers: string[]): {
  updatedCount: number;
  deletedAgendaIds: string[];
} {
  const cleanTargets = new Set(
    identifiers.map((v) => String(v || "").toLowerCase().trim()).filter(Boolean)
  );
  if (cleanTargets.size === 0) {
    return { updatedCount: 0, deletedAgendaIds: [] };
  }

  const store = readStore();
  let updatedCount = 0;
  const deletedAgendaIds: string[] = [];
  const nextAgendas: TargetedAgendaRecord[] = [];

  for (const ag of store.agendas) {
    if (ag.target_type !== "class") {
      nextAgendas.push(ag);
      continue;
    }

    const prevIds = normalizeStrList(ag.target_class_ids);
    const prevNames = normalizeStrList(ag.target_class_names);

    const nextIds = prevIds.filter((id) => !cleanTargets.has(id.toLowerCase()));
    const nextNames = prevNames.filter((nm) => !cleanTargets.has(nm.toLowerCase()));

    const changed = nextIds.length !== prevIds.length || nextNames.length !== prevNames.length;
    if (!changed) {
      nextAgendas.push(ag);
      continue;
    }

    updatedCount++;
    if (nextIds.length === 0 && nextNames.length === 0) {
      deletedAgendaIds.push(ag.id);
      if (!store.deletedIds.includes(ag.id)) {
        store.deletedIds.push(ag.id);
      }
    } else {
      nextAgendas.push({
        ...ag,
        target_class_ids: nextIds,
        target_class_names: nextNames,
        updated_at: new Date().toISOString(),
      });
    }
  }

  if (updatedCount > 0) {
    store.agendas = nextAgendas;
    writeStore(store);
  }

  return { updatedCount, deletedAgendaIds };
}
