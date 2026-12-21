export interface SekolahLink {
  label: string;
  url: string;
  icon?: string;
}

export interface SekolahData {
  id: string;
  nama: string;
  motto?: string | null;
  deskripsi?: string | null;
  bg_image_url?: string | null;
  links?: SekolahLink[] | null;
  alamat?: string | null;
  npsn?: string | null;
  jam_masuk?: string | null;
  jam_terlambat?: string | null;
  jam_tutup?: string | null;
}

export interface PeerStudent {
  id: string;
  name: string;
  avatarUrl?: string | null;
  initials: string;
}

export interface AgendaAkademikItem {
  id: string;
  judul: string;
  deskripsi?: string | null;
  kategori: string;
  tanggal: string; // YYYY-MM-DD
  jam_mulai?: string | null;
  jam_selesai?: string | null;
  jam?: string | null;
  lokasi?: string | null;
  target_type?: "all" | "class" | "kelas" | "student";
  target_class_ids?: string[];
  target_class_names?: string[];
  target_kelas_ids?: string[];
  target_kelas_names?: string[];
  target_student_ids?: string[];
  target_student_names?: string[];
}

export interface CalendarDayItem {
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  status: "today" | "streak" | "past" | "scheduled" | "normal" | "muted";
  fullDateStr: string;
  isoDateStr?: string; // YYYY-MM-DD
  agendas?: AgendaAkademikItem[];
  schedule: {
    bab: string;
    jam: string;
    room?: string;
    teacher?: string;
  } | null;
}

export interface CalendarWeekItem {
  weekIndex: number;
  hasStreakBadge: boolean;
  streakCount: number;
  days: CalendarDayItem[];
}

export interface ChapterMaterial {
  id: string;
  judul: string;
  urutan: number;
}

export interface ChapterItem {
  id: string;
  judul: string;
  deskripsi: string | null;
  urutan: number;
  mapel?: string | null;
  kelas?: number | null;
  semester?: number | null;
  progress?: number;
  materi?: ChapterMaterial[];
}

export interface ScheduleItem {
  id: string;
  subject: string;
  teacher: string;
  day: string;
  time: string;
  room: string;
  kelas_id?: string;
  nama_kelas?: string;
  jam_mulai?: string;
  jam_selesai?: string;
  tahun_ajaran?: string;
  periode_mulai?: string;
  periode_selesai?: string;
  is_active?: boolean;
}

export interface DailyMission {
  id: string;
  title: string;
  targetCount: number;
  currentCount: number;
  rewardPoints: number;
  isCompleted: boolean;
  isClaimed: boolean;
  iconType: string;
  deskripsi?: string;
}

export interface NoteItem {
  id: string;
  judul: string;
  konten: string;
  mata_pelajaran: string;
  dibuat_pada: string;
}

export interface GlobalChatItem {
  id: string;
  nama_penulis: string;
  kelas_penulis: string;
  konten: string;
  minat_kategori: string;
  jumlah_suka: number;
  jumlah_komentar: number;
  dibuat_pada: string;
}

export interface ChatCommentItem {
  id: string;
  nama_penulis: string;
  kelas_penulis: string;
  konten: string;
  dibuat_pada: string;
}

export interface LeaderboardStudent {
  rank: number;
  id: string;
  name: string;
  points: number;
  streak?: number;
  school: string;
  isCurrentUser: boolean;
}

export interface NotificationItem {
  id: string | number;
  title: string;
  desc: string;
  time: string;
  type: string;
  dibaca?: boolean;
  link_url?: string | null;
}

export interface ToastNotificationData {
  show: boolean;
  title: string;
  message: string;
  time: string;
  type?: "success" | "alpha" | "info" | "warning";
}

export interface UjianItem {
  id: string;
  judul: string;
  deskripsi?: string | null;
  mapel: string;
  durasi_menit: number;
  passing_grade: number;
  waktu_mulai?: string;
  waktu_berakhir?: string;
  status: string; // 'draft' | 'dipublikasi' | 'ditutup'
  tipe: "ulangan" | "ujian";
  bab_id?: string | null;
  token?: string;
  score?: number | null;
  sessionStatus?: "belum_mulai" | "sedang_mengerjakan" | "terkunci" | "selesai" | "habis_waktu";
  sesiId?: string;
}

export interface ClassroomCardItem {
  id: string;
  nama_kelas: string;
  nama_guru: string;
  foto_guru?: string | null;
  email_guru?: string | null;
  banner_color?: string;
  banner_pattern?: "ai" | "science" | "orientasi" | "matematika" | "indonesia" | "inggris" | "generic" | string;
  mata_pelajaran?: string;
  kode_kelas?: string;
  subjectCode?: string;
  themeColor?: string;
  bgGradient?: string;
  bannerType?: "illustration" | "photo";
  bannerIllustration?: string;
  bannerPhotoUrl?: string;
  description?: string;
}

export interface StudentDashboardProps {
  userProfile: {
    id?: string;
    nama_lengkap: string;
    email: string;
    peran: string;
    poin: number;
    streak: number;
    rank: number;
    totalStudents: number;
    isCheckedIn: boolean;
    checkInTime: string | null;
    checkInStatus?: string | null;
    tingkat_kelas?: number;
    kelas_id?: string | null;
    nama_kelas?: string;
    wali_kelas_nama?: string | null;
    nisn?: string | null;
    nis?: string | null;
    jurusan?: string | null;
    tahun_ajaran?: string | null;
    foto_url?: string | null;
    jenis_kelamin?: string | null;
    tempat_tgl_lahir?: string | null;
  };
  sekolahData?: SekolahData | null;
  schedulesData?: ScheduleItem[];
  chapters?: ChapterItem[];
  peerStudents?: PeerStudent[];
  agendasData?: AgendaAkademikItem[];
  examsData?: UjianItem[];
  completedQuizCount?: number;
  answeredSoalCount?: number;
  totalSoalCount?: number;
  learningProgressPercent?: number;
  classesData?: ClassroomCardItem[];
}

/**
 * Normalizes subject names and removes duplicates so that
 * Matematika, IPA, Coding, etc. appear at most ONCE across the dashboard.
 */
export function deduplicateClasses<T = any>(list: T[]): T[] {
  if (!Array.isArray(list)) return [];
  const seenSubjectKeys = new Set<string>();
  const seenIds = new Set<string>();
  const result: T[] = [];

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const anyItem = item as any;
    const rawId = String(anyItem.id || "").toLowerCase().trim();
    const rawName = String(anyItem.nama_kelas || anyItem.name || "").toLowerCase().trim();
    const rawSubject = String(anyItem.mata_pelajaran || anyItem.mapel || "").toLowerCase().trim();
    const rawCode = String(anyItem.kode_kelas || anyItem.subjectCode || "").toLowerCase().trim();

    // Determine normalized subject key
    let subjectKey = rawId;
    if (rawName.includes("mat") || rawSubject.includes("mat") || rawId.includes("mat") || rawCode.includes("mtk")) {
      subjectKey = "matematika";
    } else if (rawName.includes("ipa") || rawSubject.includes("ipa") || rawId.includes("ipa")) {
      subjectKey = "ipa";
    } else if (rawName.includes("coding") || rawSubject.includes("coding") || rawId.includes("coding") || rawCode.includes("cdn")) {
      subjectKey = "coding";
    } else if (rawSubject) {
      subjectKey = rawSubject;
    } else if (rawName) {
      subjectKey = rawName;
    }

    // Skip if we already have this subject or explicit ID
    if (seenSubjectKeys.has(subjectKey) || (rawId && seenIds.has(rawId))) {
      continue;
    }

    seenSubjectKeys.add(subjectKey);
    if (rawId) seenIds.add(rawId);
    result.push(item);
  }

  return result;
}

