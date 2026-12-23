import fs from "fs";
import path from "path";

export interface SharedClassRecord {
  id: string;
  name: string;
  nama_kelas?: string;
  mapel: string;
  mata_pelajaran?: string;
  section?: string;
  room?: string;
  ruang?: string;
  subjectCode: string;
  kode_kelas?: string;
  themeColor: string;
  banner_color?: string;
  bgGradient: string;
  bannerType: "illustration" | "photo";
  bannerIllustration: string;
  banner_pattern?: string;
  bannerPhotoUrl?: string;
  teacherName?: string;
  nama_guru?: string;
  studentCount?: number;
  description?: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const CLASSES_FILE = path.join(DATA_DIR, "classes_registry.json");
const DELETED_CLASSES_FILE = path.join(DATA_DIR, "deleted_classes.json");
const ARCHIVED_CLASSES_FILE = path.join(DATA_DIR, "archived_classes.json");

export interface ArchivedClassRecord {
  id: string;
  name?: string;
  mapel?: string;
  subjectCode?: string;
  kode_kelas?: string;
  archivedAt: string;
}

export function getArchivedClassRecords(): ArchivedClassRecord[] {
  try {
    if (fs.existsSync(ARCHIVED_CLASSES_FILE)) {
      const content = fs.readFileSync(ARCHIVED_CLASSES_FILE, "utf8");
      const list = JSON.parse(content);
      if (Array.isArray(list)) return list;
    }
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal membaca archived_classes.json:", err);
  }
  return [];
}

export function getArchivedClassIds(): string[] {
  const records = getArchivedClassRecords();
  const ids: string[] = [];
  for (const r of records) {
    if (r.id) ids.push(r.id.toLowerCase().trim());
    if (r.subjectCode) ids.push(r.subjectCode.toLowerCase().trim());
    if (r.kode_kelas) ids.push(r.kode_kelas.toLowerCase().trim());
  }
  return Array.from(new Set(ids));
}

export function isClassArchived(identifier: string): boolean {
  if (!identifier) return false;
  const clean = identifier.toLowerCase().trim();
  const archived = getArchivedClassIds();
  return archived.includes(clean);
}

export function archiveSharedClass(classIdOrCode: string): boolean {
  ensureDataFile();
  if (!classIdOrCode) return false;
  const clean = classIdOrCode.toLowerCase().trim();
  const current = getAllSharedClasses();

  const target = current.find(
    (c) =>
      c.id.toLowerCase() === clean ||
      (c.subjectCode && c.subjectCode.toLowerCase() === clean) ||
      (c.kode_kelas && c.kode_kelas.toLowerCase() === clean) ||
      (c.name && c.name.toLowerCase() === clean) ||
      (clean.includes("ipa") && (c.id.includes("ipa") || c.mapel.toLowerCase().includes("ipa"))) ||
      (clean.includes("mat") && (c.id.includes("mat") || c.mapel.toLowerCase().includes("mat")))
  );

  const matchedId = target ? target.id : classIdOrCode;
  const targetCode = target?.subjectCode || target?.kode_kelas;
  const targetName = target?.name || target?.nama_kelas;
  const targetMapel = target?.mapel || target?.mata_pelajaran || targetName;

  try {
    const existing = getArchivedClassRecords();
    const newRecord: ArchivedClassRecord = {
      id: matchedId,
      name: targetName,
      mapel: targetMapel,
      subjectCode: targetCode || (clean.length < 15 ? clean : undefined),
      kode_kelas: targetCode || (clean.length < 15 ? clean : undefined),
      archivedAt: new Date().toISOString(),
    };
    const nextList = [
      newRecord,
      ...existing.filter(
        (a) => a.id.toLowerCase() !== matchedId.toLowerCase() && a.id.toLowerCase() !== clean
      ),
    ];
    fs.writeFileSync(ARCHIVED_CLASSES_FILE, JSON.stringify(nextList, null, 2), "utf8");
    return true;
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal menyimpan archived class:", err);
    return false;
  }
}

export function restoreSharedClass(classIdOrCode: string): boolean {
  ensureDataFile();
  if (!classIdOrCode) return false;
  const clean = classIdOrCode.toLowerCase().trim();
  try {
    const existing = getArchivedClassRecords();
    const nextList = existing.filter((a) => {
      const aId = a.id.toLowerCase();
      const aCode = (a.subjectCode || "").toLowerCase();
      const aKode = (a.kode_kelas || "").toLowerCase();
      const aName = (a.name || "").toLowerCase();
      if (aId === clean || aId.includes(clean) || clean.includes(aId)) return false;
      if (aCode && (aCode === clean || aCode.includes(clean) || clean.includes(aCode))) return false;
      if (aKode && (aKode === clean || aKode.includes(clean) || clean.includes(aKode))) return false;
      if (aName && (aName === clean || clean.includes(aName))) return false;
      if (clean.includes("ipa") && (aId.includes("ipa") || aName.includes("ipa"))) return false;
      if (clean.includes("mat") && (aId.includes("mat") || aName.includes("mat"))) return false;
      return true;
    });
    fs.writeFileSync(ARCHIVED_CLASSES_FILE, JSON.stringify(nextList, null, 2), "utf8");
    return true;
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal restore archived class:", err);
    return false;
  }
}

export interface DeletedClassRecord {
  id: string;
  name?: string;
  mapel?: string;
  subjectCode?: string;
  kode_kelas?: string;
  deletedAt: string;
}

export function getDeletedClassRecords(): DeletedClassRecord[] {
  try {
    if (fs.existsSync(DELETED_CLASSES_FILE)) {
      const content = fs.readFileSync(DELETED_CLASSES_FILE, "utf8");
      const list = JSON.parse(content);
      if (Array.isArray(list)) return list;
    }
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal membaca deleted_classes.json:", err);
  }
  return [];
}

export function getDeletedClassIds(): string[] {
  const records = getDeletedClassRecords();
  const ids: string[] = [];
  for (const r of records) {
    if (r.id) ids.push(r.id.toLowerCase().trim());
    if (r.subjectCode) ids.push(r.subjectCode.toLowerCase().trim());
    if (r.kode_kelas) ids.push(r.kode_kelas.toLowerCase().trim());
  }
  return Array.from(new Set(ids));
}

export function isClassDeleted(identifier: string): boolean {
  if (!identifier) return false;
  const clean = identifier.toLowerCase().trim();
  const deleted = getDeletedClassIds();
  return deleted.includes(clean);
}

export const DEFAULT_CLASSES: SharedClassRecord[] = [];

let inMemoryClasses: SharedClassRecord[] = [...DEFAULT_CLASSES];

function ensureDataFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const deletedIds = new Set(getDeletedClassIds());
    if (!fs.existsSync(CLASSES_FILE)) {
      const activeDefaults = DEFAULT_CLASSES.filter(
        (c) =>
          !deletedIds.has(c.id.toLowerCase()) &&
          (!c.subjectCode || !deletedIds.has(c.subjectCode.toLowerCase()))
      );
      fs.writeFileSync(CLASSES_FILE, JSON.stringify(activeDefaults, null, 2), "utf8");
    }
    if (!fs.existsSync(DELETED_CLASSES_FILE)) {
      fs.writeFileSync(DELETED_CLASSES_FILE, JSON.stringify([], null, 2), "utf8");
    }
    if (!fs.existsSync(ARCHIVED_CLASSES_FILE)) {
      fs.writeFileSync(ARCHIVED_CLASSES_FILE, JSON.stringify([], null, 2), "utf8");
    }
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal inisialisasi file data:", err);
  }
}

export function getAllSharedClasses(): SharedClassRecord[] {
  try {
    ensureDataFile();
    const deletedIds = new Set(getDeletedClassIds());
    if (fs.existsSync(CLASSES_FILE)) {
      const content = fs.readFileSync(CLASSES_FILE, "utf8");
      const list = JSON.parse(content);
      if (Array.isArray(list)) {
        const filtered = list.filter((c: SharedClassRecord) => {
          if (deletedIds.has(c.id.toLowerCase())) return false;
          if (c.subjectCode && deletedIds.has(c.subjectCode.toLowerCase())) return false;
          if (c.kode_kelas && deletedIds.has(c.kode_kelas.toLowerCase())) return false;
          return true;
        });
        inMemoryClasses = filtered;
        return filtered;
      }
    }
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal membaca data kelas:", err);
  }
  return inMemoryClasses.filter((c) => !isClassDeleted(c.id));
}

export function findClassRecordInAnyStore(
  classIdOrToken: string
): {
  id: string;
  name?: string;
  mapel?: string;
  subjectCode?: string;
  kode_kelas?: string;
} | null {
  if (!classIdOrToken) return null;
  const clean = classIdOrToken.toLowerCase().trim();
  const active = getAllSharedClasses().find(
    (c) =>
      c.id.toLowerCase() === clean ||
      (c.subjectCode && c.subjectCode.toLowerCase() === clean) ||
      (c.kode_kelas && c.kode_kelas.toLowerCase() === clean) ||
      (c.name && c.name.toLowerCase() === clean)
  );
  if (active) {
    return {
      id: active.id,
      name: active.name || active.nama_kelas,
      mapel: active.mapel || active.mata_pelajaran,
      subjectCode: active.subjectCode,
      kode_kelas: active.kode_kelas,
    };
  }
  const archived = getArchivedClassRecords().find(
    (a) =>
      a.id.toLowerCase() === clean ||
      (a.subjectCode && a.subjectCode.toLowerCase() === clean) ||
      (a.kode_kelas && a.kode_kelas.toLowerCase() === clean) ||
      (a.name && a.name.toLowerCase() === clean)
  );
  if (archived) return archived;

  const deleted = getDeletedClassRecords().find(
    (d) =>
      d.id.toLowerCase() === clean ||
      (d.subjectCode && d.subjectCode.toLowerCase() === clean) ||
      (d.kode_kelas && d.kode_kelas.toLowerCase() === clean) ||
      (d.name && d.name.toLowerCase() === clean)
  );
  return deleted || null;
}

export function deleteSharedClassWithMeta(classIdOrToken: string): {
  deleted: boolean;
  deletedRecord: DeletedClassRecord | null;
} {
  ensureDataFile();
  if (!classIdOrToken) return { deleted: false, deletedRecord: null };
  const clean = classIdOrToken.toLowerCase().trim();

  // 1. Ambil data saat ini
  let current: SharedClassRecord[] = [];
  try {
    if (fs.existsSync(CLASSES_FILE)) {
      current = JSON.parse(fs.readFileSync(CLASSES_FILE, "utf8"));
    }
  } catch {
    current = [...inMemoryClasses];
  }

  const target = current.find(
    (c) =>
      c.id.toLowerCase() === clean ||
      (c.subjectCode && c.subjectCode.toLowerCase() === clean) ||
      (c.kode_kelas && c.kode_kelas.toLowerCase() === clean) ||
      (c.name && c.name.toLowerCase() === clean) ||
      (clean.includes("ipa") && (c.id.includes("ipa") || c.mapel.toLowerCase().includes("ipa"))) ||
      (clean.includes("mat") && (c.id.includes("mat") || c.mapel.toLowerCase().includes("mat")))
  );

  const archivedFallback = !target
    ? getArchivedClassRecords().find(
        (a) =>
          a.id.toLowerCase() === clean ||
          (a.subjectCode && a.subjectCode.toLowerCase() === clean) ||
          (a.kode_kelas && a.kode_kelas.toLowerCase() === clean)
      )
    : undefined;

  const matchedId = target ? target.id : archivedFallback?.id || classIdOrToken;
  const targetCode = target?.subjectCode || target?.kode_kelas || archivedFallback?.subjectCode || archivedFallback?.kode_kelas;
  const targetName = target?.name || target?.nama_kelas || archivedFallback?.name;
  const targetMapel = target?.mapel || target?.mata_pelajaran || archivedFallback?.mapel || targetName;

  // 2. Filter keluar kelas yang dihapus
  const updatedList = current.filter((c) => {
    if (c.id.toLowerCase() === clean || c.id.toLowerCase() === matchedId.toLowerCase()) return false;
    if (targetCode && (c.subjectCode?.toLowerCase() === targetCode.toLowerCase() || c.kode_kelas?.toLowerCase() === targetCode.toLowerCase())) return false;
    return true;
  });

  inMemoryClasses = updatedList;

  try {
    fs.writeFileSync(CLASSES_FILE, JSON.stringify(updatedList, null, 2), "utf8");
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal menulis ke CLASSES_FILE pasca delete:", err);
  }

  // 3. Rekam ke data/deleted_classes.json
  const newRecord: DeletedClassRecord = {
    id: matchedId,
    name: targetName,
    mapel: targetMapel,
    subjectCode: targetCode || (clean.length < 15 ? clean : undefined),
    kode_kelas: targetCode || (clean.length < 15 ? clean : undefined),
    deletedAt: new Date().toISOString(),
  };

  try {
    const existingDeleted = getDeletedClassRecords();
    const nextDeleted = [
      newRecord,
      ...existingDeleted.filter(
        (d) => d.id.toLowerCase() !== matchedId.toLowerCase() && d.id.toLowerCase() !== clean
      ),
    ];
    fs.writeFileSync(DELETED_CLASSES_FILE, JSON.stringify(nextDeleted, null, 2), "utf8");
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal update deleted_classes.json:", err);
  }

  // 3b. Hapus dari data/archived_classes.json jika ada
  try {
    const existingArchived = getArchivedClassRecords();
    const nextArchived = existingArchived.filter(
      (a) => a.id.toLowerCase() !== matchedId.toLowerCase() && a.id.toLowerCase() !== clean
    );
    fs.writeFileSync(ARCHIVED_CLASSES_FILE, JSON.stringify(nextArchived, null, 2), "utf8");
  } catch {}

  // 4. Update data/unenroll_requests.json: tandai semua request kelas ini sebagai approved
  try {
    const unenrollFile = path.join(DATA_DIR, "unenroll_requests.json");
    if (fs.existsSync(unenrollFile)) {
      const content = fs.readFileSync(unenrollFile, "utf8");
      const list = JSON.parse(content);
      if (Array.isArray(list)) {
        const updatedRequests = list.map((r: any) => {
          if (
            r.classId?.toLowerCase() === clean ||
            r.classId?.toLowerCase() === matchedId.toLowerCase() ||
            (targetName && r.className?.toLowerCase() === targetName.toLowerCase()) ||
            (targetCode && r.classId?.toLowerCase().includes(targetCode.toLowerCase()))
          ) {
            return {
              ...r,
              status: "approved",
              processedAt: new Date().toISOString(),
              autoDeleted: true,
            };
          }
          return r;
        });
        fs.writeFileSync(unenrollFile, JSON.stringify(updatedRequests, null, 2), "utf8");
      }
    }
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal update unenroll requests pasca delete:", err);
  }

  return { deleted: true, deletedRecord: newRecord };
}

export function deleteSharedClass(classIdOrToken: string): boolean {
  return deleteSharedClassWithMeta(classIdOrToken).deleted;
}

export function saveSharedClass(newClass: Partial<SharedClassRecord>): SharedClassRecord {
  ensureDataFile();
  const current = getAllSharedClasses();

  const code = (newClass.subjectCode || newClass.kode_kelas || "").toLowerCase().trim();
  const id = newClass.id || `cls-${Date.now()}`;
  const mapel = newClass.mapel || newClass.mata_pelajaran || "Mata Pelajaran";
  const name = newClass.name || newClass.nama_kelas || mapel;

  const completeRecord: SharedClassRecord = {
    id,
    name,
    nama_kelas: name,
    mapel,
    mata_pelajaran: mapel,
    section: newClass.section || "Kurikulum Merdeka",
    room: newClass.room || newClass.ruang || (mapel.toLowerCase().includes("ipa") ? "Lab IPA" : "Ruang Kelas"),
    ruang: newClass.room || newClass.ruang || (mapel.toLowerCase().includes("ipa") ? "Lab IPA" : "Ruang Kelas"),
    subjectCode: code,
    kode_kelas: code,
    themeColor: newClass.themeColor || newClass.banner_color || (mapel.toLowerCase().includes("ipa") ? "#0F9D58" : "#1967D2"),
    banner_color: newClass.themeColor || newClass.banner_color || (mapel.toLowerCase().includes("ipa") ? "#0F9D58" : "#1967D2"),
    bgGradient: newClass.bgGradient || (mapel.toLowerCase().includes("ipa") ? "from-emerald-600 via-teal-600 to-slate-950" : "from-blue-700 via-indigo-700 to-slate-950"),
    bannerType: newClass.bannerType || (newClass.bannerPhotoUrl ? "photo" : "illustration"),
    bannerIllustration: newClass.bannerIllustration || (mapel.toLowerCase().includes("ipa") ? "science" : "math"),
    banner_pattern: newClass.bannerIllustration || (mapel.toLowerCase().includes("ipa") ? "science" : "matematika"),
    bannerPhotoUrl: newClass.bannerPhotoUrl || "",
    teacherName: newClass.teacherName || newClass.nama_guru || "Guru Pengampu",
    nama_guru: newClass.teacherName || newClass.nama_guru || "Guru Pengampu",
    studentCount: newClass.studentCount || 0,
    description: newClass.description || `Kelas pembelajaran aktif berbasis AI Sokratik materi ${mapel}.`,
  };

  // Cek apakah token atau id sudah ada
  const existingIdx = current.findIndex(
    (c) => c.id === id || (code && c.subjectCode.toLowerCase() === code)
  );

  let updatedList: SharedClassRecord[];
  if (existingIdx >= 0) {
    updatedList = [...current];
    updatedList[existingIdx] = { ...updatedList[existingIdx], ...completeRecord };
  } else {
    updatedList = [completeRecord, ...current];
  }

  inMemoryClasses = updatedList;

  try {
    fs.writeFileSync(CLASSES_FILE, JSON.stringify(updatedList, null, 2), "utf8");
  } catch (err) {
    console.warn("[SHARED CLASSES] Gagal menulis ke file registry:", err);
  }

  // Hapus dari data/deleted_classes.json jika guru secara aktif membuat/mengedit kembali
  try {
    const existingDeleted = getDeletedClassRecords();
    const cleanedDeleted = existingDeleted.filter(
      (d) =>
        d.id.toLowerCase() !== id.toLowerCase() &&
        (!code || d.subjectCode?.toLowerCase() !== code)
    );
    fs.writeFileSync(DELETED_CLASSES_FILE, JSON.stringify(cleanedDeleted, null, 2), "utf8");
  } catch {}

  return completeRecord;
}

export function findSharedClassByToken(token: string): SharedClassRecord | null {
  if (!token) return null;
  const clean = token.toLowerCase().trim();
  if (isClassDeleted(clean) || isClassArchived(clean)) return null;

  const list = getAllSharedClasses();

  // 1. Exact match pada subjectCode atau kode_kelas
  const exact = list.find(
    (c) =>
      c.subjectCode.toLowerCase() === clean ||
      (c.kode_kelas && c.kode_kelas.toLowerCase() === clean)
  );
  if (exact) return exact;

  // 2. Prefix mapel umum (bin, ing, inf, cdn, ips)
  const mapelPrefixMap: Record<string, { name: string; mapel: string; room: string; color: string; illu: string }> = {
    bin: { name: "Bahasa Indonesia", mapel: "Bahasa Indonesia", room: "Ruang TKR", color: "#7C3AED", illu: "literature" },
    ing: { name: "Bahasa Inggris", mapel: "Bahasa Inggris", room: "Lab Bahasa", color: "#E11D48", illu: "english" },
    inf: { name: "Informatika / TIK", mapel: "Informatika", room: "Lab Komputer", color: "#0284C7", illu: "tech" },
    cdn: { name: "Coding", mapel: "Coding", room: "Lab Komputer", color: "#2563EB", illu: "tech" },
    ips: { name: "IPS (Ilmu Pengetahuan Sosial)", mapel: "IPS", room: "Ruang PBS", color: "#D97706", illu: "social" },
  };

  for (const [prefix, meta] of Object.entries(mapelPrefixMap)) {
    if (clean.startsWith(prefix)) {
      return saveSharedClass({
        name: meta.name,
        nama_kelas: meta.name,
        mapel: meta.mapel,
        mata_pelajaran: meta.mapel,
        section: "Kurikulum Merdeka",
        room: meta.room,
        subjectCode: clean,
        themeColor: meta.color,
        bgGradient: "from-slate-700 via-slate-800 to-slate-950",
        bannerIllustration: meta.illu,
        bannerType: "illustration",
        teacherName: "Guru Pengampu",
      });
    }
  }

  // 5. Match by ID, Name, or Mapel
  const byNameOrId = list.find(
    (c) =>
      c.id.toLowerCase() === clean ||
      c.name.toLowerCase() === clean ||
      (c.nama_kelas && c.nama_kelas.toLowerCase() === clean) ||
      (c.mapel && c.mapel.toLowerCase() === clean)
  );
  if (byNameOrId) return byNameOrId;

  return null;
}

/**
 * Pencarian STRICT hanya berdasarkan kode kelas persis (subjectCode / kode_kelas)
 * untuk kelas aktif yang belum dihapus atau diarsipkan oleh guru.
 * Tidak melakukan alias otomatis maupun auto-create kelas baru.
 */
export function findSharedClassByCodeExact(
  code: string
): SharedClassRecord | null {
  if (!code) return null;
  const clean = code.toLowerCase().trim();
  if (!clean) return null;
  if (isClassDeleted(clean) || isClassArchived(clean)) return null;

  const list = getAllSharedClasses();
  const exact = list.find((c) => {
    const subCode = (c.subjectCode || "").toLowerCase().trim();
    const kode = (c.kode_kelas || "").toLowerCase().trim();
    return subCode === clean || kode === clean;
  });

  if (!exact) return null;
  if (isClassDeleted(exact.id) || isClassArchived(exact.id)) return null;

  return exact;
}

