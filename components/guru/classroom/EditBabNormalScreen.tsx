"use client";

import { useState, useMemo } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Clock,
  Lock,
  Unlock,
  CheckCircle2,
  Sparkles,
  Check,
  Eye,
  EyeOff,
  FileText,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Bot,
  Award,
  Lightbulb,
  X,
  List,
  Loader2,
  GraduationCap,
  Copy,
  ArrowUp,
  ArrowDown,
  Bold,
  Italic,
  Heading2,
  ListOrdered,
  Quote,
} from "lucide-react";
import {
  formatDueSoonDisplay,
  saveBabDueSoonSettings,
} from "@/lib/due-soon";
import { generateTextbookModules } from "@/lib/curriculum-textbook-engine";
import MarkdownRenderer from "@/components/materi/MarkdownRenderer";
import MathSymbolToolbar from "./MathSymbolToolbar";

export interface BabMiniQuiz {
  pertanyaan: string;
  opsi: string[];
  kunciJawaban: string;
  petunjuk: string;
}

export interface BabSubMateri {
  id: string;
  urutan: number;
  judul: string;
  durasiMenit: number;
  konten_markdown: string;
  videoUrl?: string;
  dokumenUrl?: string;
  isOpen: boolean;
  isKesimpulan?: boolean;
  miniQuiz?: BabMiniQuiz | null;
}

export interface BabFeatureSettings {
  aiEnabled: boolean;
  aiMode: "sokratik" | "adaptif" | "penjelasan";
  aiTokenLimit: number;
  aiCustomPrompt: string;
  notesEnabled: boolean;
  discussionEnabled: boolean;
}

export interface BabQuizQuestion {
  id: string;
  tipe: "pilihan_ganda" | "esai";
  pertanyaan: string;
  opsi?: string[];
  kunciJawaban: string;
  bobot: number;
  pembahasan?: string;
  petunjuk?: string;
}

export interface BabQuizSettings {
  isOpen: boolean;
  isScheduledWithBab: boolean;
  passingGrade: number;
  durationMinutes: number;
  shuffleQuestions: boolean;
  aiQuizMode: "disabled" | "hint_only" | "unlimited";
  aiQuizTokenLimit: number;
  questions: BabQuizQuestion[];
}

export interface EditingBabData {
  id: string;
  nomor: number;
  judul: string;
  deskripsi: string;
  isOpen: boolean;
  supabaseId?: string;
  semester?: 1 | 2;
  tingkat?: 10 | 11 | 12;
  dueSoonDate?: string;
  isScheduled?: boolean;
  modules?: BabSubMateri[];
  features?: BabFeatureSettings;
  quiz?: BabQuizSettings;
}

interface EditBabNormalScreenProps {
  bab: EditingBabData;
  subjectName?: string;
  classNameTitle?: string;
  initialTab?: "info" | "materi" | "features" | "quiz";
  onBack: () => void;
  onSaveSuccess: (updatedBab: EditingBabData) => void;
}

function inferTingkat(raw?: string | number): 10 | 11 | 12 {
  if (raw === 11 || raw === 12 || raw === 10) return raw;
  const s = String(raw || "").toUpperCase();
  if (s.includes("XII") || s.includes("12")) return 12;
  if (s.includes("XI") || s.includes("11")) return 11;
  return 10;
}

export default function EditBabNormalScreen({
  bab,
  subjectName = "Mata Pelajaran",
  classNameTitle = "Kelas Pembelajaran",
  onBack,
  onSaveSuccess,
}: EditBabNormalScreenProps) {
  // Layout State: Split View (Kiri: Editor, Kanan: Live Preview Siswa)
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [previewReaderTab, setPreviewReaderTab] = useState<"modul" | "jurnal" | "silabus">("modul");
  const [previewJournalPage, setPreviewJournalPage] = useState<number>(0);
  const [previewHintOpen, setPreviewHintOpen] = useState<Record<string, boolean>>({});
  const [previewSelectedOpt, setPreviewSelectedOpt] = useState<Record<string, string>>({});

  // 1. IDENTITAS, SEMESTER, KELAS & AKSES BAB
  const [judul, setJudul] = useState(bab.judul || "");
  const [deskripsi, setDeskripsi] = useState(bab.deskripsi || "");
  const [nomor, setNomor] = useState(bab.nomor || 1);
  const [semester, setSemester] = useState<1 | 2>(
    bab.semester === 2 ? 2 : bab.nomor > 5 ? 2 : 1
  );
  const [tingkat, setTingkat] = useState<10 | 11 | 12>(
    bab.tingkat || inferTingkat(classNameTitle || subjectName)
  );

  const initialAccessMode = useMemo<"open" | "scheduled" | "locked">(() => {
    if (bab.isScheduled && bab.dueSoonDate) return "scheduled";
    if (bab.isOpen === false) return "locked";
    return "open";
  }, [bab.isScheduled, bab.dueSoonDate, bab.isOpen]);

  const [accessMode, setAccessMode] = useState<"open" | "scheduled" | "locked">(
    initialAccessMode
  );

  const [dueSoonDate, setDueSoonDate] = useState<string>(() => {
    if (bab.dueSoonDate) return bab.dueSoonDate;
    const d = new Date();
    d.setDate(d.getDate() + 3);
    d.setHours(8, 0, 0, 0);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}T08:00`;
  });

  const datePart = useMemo(() => (dueSoonDate ? dueSoonDate.split("T")[0] || "" : ""), [dueSoonDate]);
  const timePart = useMemo(() => (dueSoonDate ? dueSoonDate.split("T")[1]?.slice(0, 5) || "08:00" : "08:00"), [dueSoonDate]);
  const dueInfo = useMemo(() => formatDueSoonDisplay(dueSoonDate), [dueSoonDate]);

  // 2. TEMA MATERI (A, B, C, D Kesimpulan)
  const [modules, setModules] = useState<BabSubMateri[]>(() => {
    if (bab.modules && bab.modules.length > 0) return bab.modules;
    try {
      const generated = generateTextbookModules(bab.judul, subjectName, tingkat, bab.deskripsi);
      if (generated && generated.length > 0) {
        return generated.map((g, idx) => ({
          id: `${bab.id}-mod-${idx + 1}`,
          urutan: g.urutan || idx + 1,
          judul: g.judul,
          durasiMenit: g.durasiMenit || 15,
          konten_markdown: g.konten_markdown || "",
          isOpen: true,
        }));
      }
    } catch {}
    return [
      {
        id: `${bab.id}-mod-1`,
        urutan: 1,
        judul: "A. Konsep Dasar",
        durasiMenit: 15,
        konten_markdown: "",
        isOpen: true,
      },
      {
        id: `${bab.id}-mod-2`,
        urutan: 2,
        judul: "B. Pendalaman & Contoh",
        durasiMenit: 15,
        konten_markdown: "",
        isOpen: true,
      },
      {
        id: `${bab.id}-mod-3`,
        urutan: 3,
        judul: "C. Kesimpulan Bab",
        durasiMenit: 10,
        konten_markdown: "",
        isOpen: true,
        isKesimpulan: true,
      },
    ];
  });

  const [activeEditModuleId, setActiveEditModuleId] = useState<string | null>(
    modules[0]?.id || null
  );
  const [collapsedModuleIds, setCollapsedModuleIds] = useState<Record<string, boolean>>({});
  const [showMateriMathBar, setShowMateriMathBar] = useState(false);
  const [isGeneratingChapterAi, setIsGeneratingChapterAi] = useState(false);
  const [generatingMiniModuleId, setGeneratingMiniModuleId] = useState<string | null>(null);

  // 3. FITUR AI BAB
  const [features, setFeatures] = useState<BabFeatureSettings>(
    bab.features || {
      aiEnabled: true,
      aiMode: "sokratik",
      aiTokenLimit: 20,
      aiCustomPrompt: "",
      notesEnabled: true,
      discussionEnabled: true,
    }
  );

  // 4. KUIS 1 BAB (GAYA GOOGLE FORMS)
  const [quizSettings, setQuizSettings] = useState<BabQuizSettings>(
    bab.quiz || {
      isOpen: true,
      isScheduledWithBab: false,
      passingGrade: 75,
      durationMinutes: 25,
      shuffleQuestions: false,
      aiQuizMode: "hint_only",
      aiQuizTokenLimit: 2,
      questions: [],
    }
  );
  const [activeQuizQuestionId, setActiveQuizQuestionId] = useState<string | null>(
    quizSettings.questions[0]?.id || null
  );
  const [showQuizMathBar, setShowQuizMathBar] = useState(false);
  const [isGeneratingBabQuiz, setIsGeneratingBabQuiz] = useState(false);

  // Saving & Toast
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Helper sisipkan format gaya Word ke tema yang sedang aktif
  const insertFormatToActiveModule = (snippet: string) => {
    const targetId = activeEditModuleId || modules[0]?.id;
    if (!targetId) return;
    setModules((prev) =>
      prev.map((m) =>
        m.id === targetId
          ? { ...m, konten_markdown: `${m.konten_markdown || ""}${snippet}` }
          : m
      )
    );
  };

  // Generate 4 Tema Materi (A, B, C, D Kesimpulan) dengan AI
  const handleQuickGenerateMateriAi = async () => {
    const topic = judul.trim() || bab.judul || subjectName;
    if (!topic) {
      showToast("Isi Judul Bab terlebih dahulu.");
      return;
    }
    setIsGeneratingChapterAi(true);
    try {
      const res = await fetch("/api/guru/generate-materi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chapter",
          topik: topic,
          mapel: subjectName,
          kelas: tingkat,
          instruksi:
            "Susun menjadi 3 tema inti (A, B, C) dengan contoh soal singkat, ditambah bagian D sebagai Kesimpulan & Rangkuman Bab.",
        }),
      });
      const data = await res.json();
      const rawMods = Array.isArray(data?.modules) ? data.modules : [];
      if (rawMods.length > 0) {
        const mapped: BabSubMateri[] = rawMods.map((m: any, idx: number) => {
          const letter = String.fromCharCode(65 + idx);
          const clean = String(m.judul || `Tema ${letter}`).replace(/^Materi\s+\d+\s*:\s*/i, "").trim();
          const isKes =
            clean.toLowerCase().includes("kesimpulan") ||
            clean.toLowerCase().includes("rangkuman");
          return {
            id: `${bab.id}-ai-${Date.now()}-${idx}`,
            urutan: idx + 1,
            judul: /^[A-Z]\.\s+/.test(clean) ? clean : `${letter}. ${clean}`,
            durasiMenit: Number(m.durasiMenit) || 15,
            konten_markdown: String(m.konten_markdown || "").trim(),
            isOpen: true,
            isKesimpulan: isKes,
          };
        });
        setModules(mapped);
        setActiveEditModuleId(mapped[0]?.id || null);
        showToast("✨ Materi bab berhasil disusun AI! Silakan edit seperlunya.");
      } else {
        showToast(data?.error || "Gagal generate materi AI.");
      }
    } catch {
      showToast("Koneksi terganggu saat generate materi AI.");
    } finally {
      setIsGeneratingChapterAi(false);
    }
  };

  // Generate 5 Soal Kuis Bab dengan AI
  const handleGenerateBabQuizAi = async () => {
    setIsGeneratingBabQuiz(true);
    try {
      const combinedMateri = modules
        .map((m, i) => `${String.fromCharCode(65 + i)}. ${m.judul}\n${m.konten_markdown || ""}`)
        .join("\n\n")
        .slice(0, 4500);

      const res = await fetch("/api/guru/generate-soal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topik: judul || bab.judul || "Kuis Bab",
          mapel: subjectName || "Matematika",
          tipeSoal: "pilihan_ganda",
          mode: "soal",
          jumlah: 5,
          materiContext: combinedMateri,
          instruksiTambahan:
            "Buat 5 soal pilihan ganda gabungan dari seluruh tema materi di bab ini beserta petunjuk singkat di kolom pembahasan.",
        }),
      });
      const data = await res.json();
      const rawList: any[] = Array.isArray(data?.soal)
        ? data.soal
        : data?.draft
        ? [data.draft]
        : [];
      if (rawList.length > 0) {
        const letters = ["A", "B", "C", "D"];
        const generated: BabQuizQuestion[] = rawList.map((item, idx) => {
          const rawOpts: any[] = Array.isArray(item.opsi)
            ? item.opsi
            : Array.isArray(item.opsiSoal)
            ? item.opsiSoal
            : [];
          const opsiClean = letters.map((_, oIdx) => {
            const found = rawOpts[oIdx];
            const txt =
              typeof found === "string"
                ? found
                : String(found?.teks || found?.teksOpsi || "");
            return txt.replace(/^[A-D]\.\s*/i, "").trim();
          });
          const correctIdx = rawOpts.findIndex((o) => Boolean(o?.benar));
          const kunci =
            correctIdx >= 0
              ? letters[correctIdx]
              : String(item.kunciJawaban || "A").trim().toUpperCase().charAt(0) || "A";
          return {
            id: `q-ai-${Date.now()}-${idx}`,
            tipe: "pilihan_ganda",
            pertanyaan: String(item.pertanyaan || "").trim(),
            opsi: opsiClean,
            kunciJawaban: kunci,
            bobot: 20,
            petunjuk: String(item.pembahasan || "").slice(0, 180),
            pembahasan: String(item.pembahasan || ""),
          };
        });
        setQuizSettings((prev) => ({
          ...prev,
          questions: [...prev.questions, ...generated],
        }));
        setActiveQuizQuestionId(generated[0]?.id || null);
        showToast(`✨ ${generated.length} soal kuis berhasil dibuat AI!`);
      } else {
        showToast(data?.error || "Gagal membuat soal kuis AI.");
      }
    } catch {
      showToast("Gagal terhubung ke AI untuk membuat soal.");
    } finally {
      setIsGeneratingBabQuiz(false);
    }
  };

  // Simpan Semua Perubahan (Bab + Semester + Kelas + Materi + Soal Kuis + Notifikasi jika Buka Langsung)
  const handleSaveAll = async () => {
    if (!judul.trim()) {
      showToast("Judul bab wajib diisi!");
      return;
    }

    setIsSaving(true);
    const isScheduled = accessMode === "scheduled";
    const isOpen = accessMode === "open";

    const updatedData: EditingBabData = {
      ...bab,
      nomor,
      semester,
      tingkat,
      judul: judul.trim(),
      deskripsi: deskripsi.trim(),
      isOpen,
      isScheduled,
      dueSoonDate: isScheduled ? dueSoonDate : undefined,
      modules,
      features,
      quiz: quizSettings,
    };

    try {
      let resolvedSupabaseId = bab.supabaseId;
      try {
        const res = await fetch("/api/guru/bab", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: bab.supabaseId || bab.id,
            supabaseId: bab.supabaseId,
            judul: judul.trim(),
            deskripsi: deskripsi.trim(),
            urutan: nomor,
            semester,
            kelas: tingkat,
            mapel: subjectName || "Matematika Umum",
            modules: modules.map((m, idx) => ({
              judul: m.judul,
              konten_markdown: m.konten_markdown || "",
              urutan: m.urutan || idx + 1,
            })),
            quizQuestions: quizSettings.questions,
            notifyStudents: isOpen, // Hanya kirim notifikasi ke siswa jika status "Buka Langsung"
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.supabaseId) {
            resolvedSupabaseId = data.supabaseId;
            updatedData.supabaseId = data.supabaseId;
          }
        }
      } catch (err) {
        console.warn("[Save Bab API Warning]:", err);
      }

      saveBabDueSoonSettings(bab.id, {
        judul: judul.trim(),
        deskripsi: deskripsi.trim(),
        nomor,
        dueSoonDate,
        isScheduled,
        isOpen,
        supabaseId: resolvedSupabaseId,
        modules,
        features,
        quiz: quizSettings,
      });
      if (resolvedSupabaseId && resolvedSupabaseId !== bab.id) {
        saveBabDueSoonSettings(resolvedSupabaseId, {
          judul: judul.trim(),
          deskripsi: deskripsi.trim(),
          nomor,
          dueSoonDate,
          isScheduled,
          isOpen,
          supabaseId: resolvedSupabaseId,
          modules,
          features,
          quiz: quizSettings,
        });
      }

      showToast(
        isOpen
          ? "✓ Bab tersimpan & langsung tampil di dashboard siswa!"
          : isScheduled
          ? "✓ Bab tersimpan & dijadwalkan rilis!"
          : "✓ Bab tersimpan dalam keadaan terkunci (draft)!"
      );

      setTimeout(() => {
        onSaveSuccess(updatedData);
      }, 750);
    } catch (err) {
      console.error("[Save Bab Error]:", err);
      showToast("Gagal menyimpan bab, silakan coba lagi.");
    } finally {
      setIsSaving(false);
    }
  };

  // Helpers untuk Live Preview
  const rawBabTitle = (judul || bab.judul || "").trim();
  const displayBabTitle = /^bab\s+\d+/i.test(rawBabTitle)
    ? rawBabTitle
    : `Bab ${nomor}: ${rawBabTitle || "Judul Bab"}`;
  const tingkatLabel = tingkat === 12 ? "Kelas XII" : tingkat === 11 ? "Kelas XI" : "Kelas X";

  const formatCleanSubTitle = (rawTitle: string, idx: number) => {
    const stripped = String(rawTitle || "").replace(/^Materi\s+\d+\s*:\s*/i, "").trim();
    const letter = String.fromCharCode(65 + idx);
    if (/^[A-Z]\.\s+/.test(stripped)) return stripped;
    return `${letter}. ${stripped || `Tema ${letter}`}`;
  };

  const stripLeadingDupHeading = (md: string, titleText: string) => {
    const lines = (md || "").split("\n");
    if (lines.length === 0) return md;
    const firstClean = lines[0].replace(/^#+\s*/, "").trim().toLowerCase();
    if (
      firstClean &&
      (firstClean === titleText.toLowerCase() ||
        firstClean.includes(titleText.replace(/^[A-Z]\.\s*/, "").toLowerCase()))
    ) {
      return lines.slice(1).join("\n").trim();
    }
    return md;
  };

  const scrollToEditorSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-20">
      {/* ==================================================================== */}
      {/* TOP STICKY BAR — 1 LAYAR PENUH, TANPA TAB RIBET                      */}
      {/* ==================================================================== */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 sm:px-6 py-3 shadow-2xs">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Kiri: Kembali + Lompat Cepat */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali</span>
            </button>

            <div className="min-w-0 hidden sm:block">
              <div className="text-sm font-extrabold text-slate-900 truncate max-w-xs lg:max-w-sm">
                {displayBabTitle}
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                {subjectName} • {tingkatLabel} • Semester {semester}
              </div>
            </div>

            {/* Pill Lompat Cepat di 1 Halaman */}
            <div className="hidden xl:flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 ml-2">
              <button
                type="button"
                onClick={() => scrollToEditorSection("sec-identitas")}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-white hover:text-[#0B57D0] transition cursor-pointer"
              >
                Info &amp; Akses
              </button>
              <button
                type="button"
                onClick={() => scrollToEditorSection("sec-materi")}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-white hover:text-[#0B57D0] transition cursor-pointer"
              >
                Materi ({modules.length})
              </button>
              <button
                type="button"
                onClick={() => scrollToEditorSection("sec-kuis")}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-white hover:text-[#0B57D0] transition cursor-pointer"
              >
                Kuis ({quizSettings.questions.length})
              </button>
            </div>
          </div>

          {/* Kanan: Toggle Live Preview + Simpan */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLivePreview((p) => !p)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                showLivePreview
                  ? "bg-blue-50 text-[#0B57D0] border-blue-200"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
              title="Tampilkan atau sembunyikan Live Preview Siswa di sebelah kanan"
            >
              {showLivePreview ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {showLivePreview ? "Preview Aktif" : "Tampilkan Preview"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              )}
              <span>{isSaving ? "Menyimpan..." : "Simpan Bab"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* MAIN SPLIT SCREEN: KIRI (EDITOR 1 ALUR UTUH) | KANAN (LIVE PREVIEW)  */}
      {/* ==================================================================== */}
      <div
        className={`max-w-[1600px] mx-auto px-4 sm:px-6 pt-6 grid gap-6 items-start ${
          showLivePreview ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1 max-w-4xl"
        }`}
      >
        {/* ================================================================== */}
        {/* SISI KIRI: FORM EDITOR 1 HALAMAN UTUH (INFO -> MATERI -> KUIS)     */}
        {/* ================================================================== */}
        <div className={showLivePreview ? "lg:col-span-6 space-y-6" : "space-y-6"}>
          {/* ---------------------------------------------------------------- */}
          {/* BAGIAN 1: IDENTITAS, SEMESTER, KELAS & STATUS AKSES SISWA        */}
          {/* ---------------------------------------------------------------- */}
          <section
            id="sec-identitas"
            className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4 scroll-mt-20"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#0B57D0] text-white text-xs font-black flex items-center justify-center">
                  1
                </span>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Identitas, Semester, Kelas &amp; Akses Siswa
                </h2>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                Bab {nomor}
              </span>
            </div>

            {/* Judul & Deskripsi */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3">
                  <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                    Urutan Bab
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={nomor}
                    onChange={(e) => setNomor(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>
                <div className="sm:col-span-9">
                  <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                    Judul Bab <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    placeholder="Contoh: Bab 1: Aritmetika Sosial & Bunga Majemuk"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 mb-1 block">
                  Deskripsi / Informasi Singkat Bab
                </label>
                <textarea
                  rows={2}
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  placeholder="Ringkasan singkat yang muncul di bagian atas artikel siswa..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 leading-relaxed focus:outline-none focus:border-[#0B57D0] resize-none"
                />
              </div>
            </div>

            {/* Semester & Tingkat Kelas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 mb-1.5 block">
                  Semester
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {([1, 2] as const).map((sem) => (
                    <button
                      key={sem}
                      type="button"
                      onClick={() => setSemester(sem)}
                      className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        semester === sem
                          ? "bg-white text-[#0B57D0] shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Semester {sem}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 mb-1.5 block">
                  Tingkat Kelas
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {([
                    { val: 10 as const, label: "Kelas X" },
                    { val: 11 as const, label: "Kelas XI" },
                    { val: 12 as const, label: "Kelas XII" },
                  ]).map((t) => (
                    <button
                      key={t.val}
                      type="button"
                      onClick={() => setTingkat(t.val)}
                      className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        tingkat === t.val
                          ? "bg-white text-[#0B57D0] shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Status Akses ke Dashboard Siswa (3 Pilihan Jelas) */}
            <div className="space-y-2.5 pt-1">
              <label className="text-[11px] font-bold text-slate-600 block">
                Status Akses di Dashboard Siswa
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setAccessMode("open")}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    accessMode === "open"
                      ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200/70"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Buka Langsung</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Langsung masuk dashboard siswa + kirim notif.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAccessMode("scheduled")}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    accessMode === "scheduled"
                      ? "bg-blue-50 border-blue-400 ring-2 ring-blue-200/70"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-800">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Jadwalkan Rilis</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Otomatis terbuka sesuai tanggal &amp; jam.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAccessMode("locked")}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    accessMode === "locked"
                      ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200/70"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Kunci Bab</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Simpan dulu, belum dibuka untuk siswa.
                  </p>
                </button>
              </div>

              {/* Picker Tanggal & Jam jika Jadwalkan Rilis */}
              {accessMode === "scheduled" && (
                <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200/80 flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span>Jadwal Rilis:</span>
                  </div>
                  <input
                    type="date"
                    value={datePart}
                    onChange={(e) => setDueSoonDate(`${e.target.value}T${timePart}`)}
                    className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-semibold"
                  />
                  <input
                    type="time"
                    value={timePart}
                    onChange={(e) => setDueSoonDate(`${datePart || "2026-10-27"}T${e.target.value}`)}
                    className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-semibold"
                  />
                  <span className="text-[11px] font-bold text-blue-700 ml-auto">
                    {dueInfo.remainingText}
                  </span>
                </div>
              )}
            </div>

            {/* Baris Ringkas: AI Tutor Sokratik & KKM */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-purple-600" />
                <span className="font-bold text-slate-700">AI Sokratik Kuis:</span>
                <select
                  value={quizSettings.aiQuizMode}
                  onChange={(e) => {
                    const val = e.target.value as any;
                    setQuizSettings((prev) => ({ ...prev, aiQuizMode: val }));
                    setFeatures((prev) => ({ ...prev, aiEnabled: val !== "disabled" }));
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold cursor-pointer"
                >
                  <option value="hint_only">Dibatasi Petunjuk</option>
                  <option value="unlimited">Bebas</option>
                  <option value="disabled">Nonaktif</option>
                </select>
                {quizSettings.aiQuizMode === "hint_only" && (
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={quizSettings.aiQuizTokenLimit}
                    onChange={(e) =>
                      setQuizSettings((prev) => ({
                        ...prev,
                        aiQuizTokenLimit: parseInt(e.target.value, 10) || 2,
                      }))
                    }
                    className="w-12 px-2 py-1 rounded-lg border border-slate-200 text-center font-bold text-xs"
                    title="Maksimal petunjuk AI per kuis"
                  />
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">KKM:</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={quizSettings.passingGrade}
                  onChange={(e) =>
                    setQuizSettings((prev) => ({
                      ...prev,
                      passingGrade: parseInt(e.target.value, 10) || 75,
                    }))
                  }
                  className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-center font-bold text-xs"
                />
              </div>
            </div>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* BAGIAN 2: ISI TEMA MATERI (A -> B -> C -> D KESIMPULAN)          */}
          {/* ---------------------------------------------------------------- */}
          <section
            id="sec-materi"
            className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4 scroll-mt-20"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#0B57D0] text-white text-xs font-black flex items-center justify-center">
                  2
                </span>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Tema-Tema Materi ({modules.length} Bagian)
                </h2>
              </div>

              <button
                type="button"
                disabled={isGeneratingChapterAi}
                onClick={handleQuickGenerateMateriAi}
                className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
              >
                {isGeneratingChapterAi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>{isGeneratingChapterAi ? "Menyusun..." : "Generate Materi AI"}</span>
              </button>
            </div>

            {/* Toolbar Format Gaya Word (1 baris ringkas untuk semua tema) */}
            <div className="sticky top-[62px] z-20 bg-slate-50/95 backdrop-blur-xs border border-slate-200/90 rounded-xl p-1.5 flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => insertFormatToActiveModule(" **teks tebal** ")}
                title="Tebal (Bold)"
                className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatToActiveModule(" *teks miring* ")}
                title="Miring (Italic)"
                className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 text-xs flex items-center gap-1 cursor-pointer"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormatToActiveModule("\n### Subjudul\n")}
                title="Tambah Subjudul"
                className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Heading2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Subjudul</span>
              </button>
              <button
                type="button"
                onClick={() => insertFormatToActiveModule("\n- Poin 1\n- Poin 2\n")}
                title="Daftar Poin"
                className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Poin</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  insertFormatToActiveModule(
                    "\n### Contoh Soal\nTulis soal contoh di sini...\n\n**Pembahasan:**\n1. Langkah pertama...\n"
                  )
                }
                title="Sisipkan Template Contoh Soal"
                className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Quote className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Contoh</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMateriMathBar((p) => !p)}
                className={`ml-auto px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  showMateriMathBar
                    ? "bg-[#0B57D0] text-white border-[#0B57D0]"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Σ Rumus
              </button>
            </div>

            {showMateriMathBar && (
              <MathSymbolToolbar
                compact
                onInsert={(sym) => insertFormatToActiveModule(sym)}
              />
            )}

            {/* Daftar Blok Tema */}
            <div className="space-y-3">
              {modules.map((m, idx) => {
                const isCollapsed = Boolean(collapsedModuleIds[m.id]);
                const mq = m.miniQuiz || null;
                const letter = String.fromCharCode(65 + idx);
                return (
                  <div
                    key={m.id}
                    onClick={() => setActiveEditModuleId(m.id)}
                    className={`rounded-2xl border transition overflow-hidden ${
                      m.isKesimpulan
                        ? "border-emerald-200 bg-emerald-50/15"
                        : activeEditModuleId === m.id
                        ? "border-blue-300 bg-white shadow-2xs"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    {/* Header Tema */}
                    <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[#0B57D0] text-white text-[11px] font-black flex items-center justify-center shrink-0">
                          {letter}
                        </span>
                        <input
                          type="text"
                          value={m.judul}
                          onFocus={() => setActiveEditModuleId(m.id)}
                          onChange={(e) => {
                            const val = e.target.value;
                            setModules((prev) =>
                              prev.map((item) =>
                                item.id === m.id ? { ...item, judul: val } : item
                              )
                            );
                          }}
                          placeholder={`Judul Tema ${letter}...`}
                          className="flex-1 min-w-0 bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-[#0B57D0]"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(m.isKesimpulan)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setModules((prev) =>
                                prev.map((item) =>
                                  item.id === m.id
                                    ? {
                                        ...item,
                                        isKesimpulan: checked,
                                        miniQuiz: checked ? null : item.miniQuiz,
                                      }
                                    : item
                                )
                              );
                            }}
                            className="cursor-pointer"
                          />
                          <span>Kesimpulan</span>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            setModules((prev) => prev.filter((item) => item.id !== m.id))
                          }
                          title="Hapus tema"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedModuleIds((prev) => ({
                              ...prev,
                              [m.id]: !prev[m.id],
                            }))
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                        >
                          {isCollapsed ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronUp className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Isi Bacaan & Opsional 1 Latihan Mini */}
                    {!isCollapsed && (
                      <div className="p-3.5 space-y-2.5">
                        <textarea
                          rows={4}
                          value={m.konten_markdown}
                          onFocus={() => setActiveEditModuleId(m.id)}
                          onChange={(e) => {
                            const val = e.target.value;
                            setModules((prev) =>
                              prev.map((item) =>
                                item.id === m.id ? { ...item, konten_markdown: val } : item
                              )
                            );
                          }}
                          placeholder={
                            m.isKesimpulan
                              ? "Tulis rangkuman / kesimpulan dari seluruh tema..."
                              : "Tulis isi materi bacaan dan contoh pengerjaan di sini..."
                          }
                          className="w-full p-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm leading-relaxed text-slate-800 focus:outline-none focus:border-[#0B57D0]"
                        />

                        {!m.isKesimpulan && (
                          <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 px-3 py-2 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-600">
                                Latihan Mini Tema {letter} (Opsional)
                              </span>
                              <div className="flex items-center gap-1.5">
                                {!mq && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setModules((prev) =>
                                        prev.map((item) =>
                                          item.id === m.id
                                            ? {
                                                ...item,
                                                miniQuiz: {
                                                  pertanyaan: "",
                                                  opsi: ["", "", "", ""],
                                                  kunciJawaban: "A",
                                                  petunjuk: "",
                                                },
                                              }
                                            : item
                                        )
                                      )
                                    }
                                    className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-[#0B57D0] hover:bg-blue-50 cursor-pointer"
                                  >
                                    + Tambah
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={generatingMiniModuleId === m.id}
                                  onClick={async () => {
                                    setGeneratingMiniModuleId(m.id);
                                    try {
                                      const res = await fetch("/api/guru/generate-soal", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          topik: m.judul || judul || "Latihan Tema",
                                          mapel: subjectName || "Matematika",
                                          tipeSoal: "pilihan_ganda",
                                          mode: "soal",
                                          jumlah: 1,
                                          materiContext: (m.konten_markdown || "").slice(0, 2000),
                                        }),
                                      });
                                      const data = await res.json();
                                      const item = Array.isArray(data?.soal)
                                        ? data.soal[0]
                                        : data?.draft;
                                      if (item) {
                                        const rawOpts: any[] = Array.isArray(item.opsi)
                                          ? item.opsi
                                          : Array.isArray(item.opsiSoal)
                                          ? item.opsiSoal
                                          : [];
                                        const letters = ["A", "B", "C", "D"];
                                        const opsiClean = letters.map((_, oIdx) => {
                                          const f = rawOpts[oIdx];
                                          const t =
                                            typeof f === "string"
                                              ? f
                                              : String(f?.teks || f?.teksOpsi || "");
                                          return t.replace(/^[A-D]\.\s*/i, "").trim();
                                        });
                                        const cIdx = rawOpts.findIndex((o) => Boolean(o?.benar));
                                        setModules((prev) =>
                                          prev.map((mod) =>
                                            mod.id === m.id
                                              ? {
                                                  ...mod,
                                                  miniQuiz: {
                                                    pertanyaan: String(item.pertanyaan || "").trim(),
                                                    opsi: opsiClean,
                                                    kunciJawaban:
                                                      cIdx >= 0
                                                        ? letters[cIdx]
                                                        : String(item.kunciJawaban || "A")
                                                            .trim()
                                                            .toUpperCase()
                                                            .charAt(0) || "A",
                                                    petunjuk: String(item.pembahasan || "").slice(
                                                      0,
                                                      160
                                                    ),
                                                  },
                                                }
                                              : mod
                                          )
                                        );
                                      }
                                    } finally {
                                      setGeneratingMiniModuleId(null);
                                    }
                                  }}
                                  className="px-2 py-0.5 rounded-lg bg-purple-600 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  {generatingMiniModuleId === m.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-3 h-3 text-amber-300" />
                                  )}
                                  <span>AI</span>
                                </button>
                                {mq && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setModules((prev) =>
                                        prev.map((item) =>
                                          item.id === m.id ? { ...item, miniQuiz: null } : item
                                        )
                                      )
                                    }
                                    className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                )}
                              </div>
                            </div>

                            {mq && (
                              <div className="space-y-2 pt-1">
                                <input
                                  type="text"
                                  placeholder="Tulis pertanyaan latihan mini..."
                                  value={mq.pertanyaan}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setModules((prev) =>
                                      prev.map((item) =>
                                        item.id === m.id && item.miniQuiz
                                          ? {
                                              ...item,
                                              miniQuiz: { ...item.miniQuiz, pertanyaan: val },
                                            }
                                          : item
                                      )
                                    );
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#0B57D0]"
                                />
                                <div className="grid grid-cols-2 gap-1.5">
                                  {["A", "B", "C", "D"].map((lt, oIdx) => {
                                    const isKey = mq.kunciJawaban.toUpperCase() === lt;
                                    return (
                                      <div
                                        key={lt}
                                        className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border ${
                                          isKey
                                            ? "bg-emerald-50 border-emerald-300"
                                            : "bg-white border-slate-200"
                                        }`}
                                      >
                                        <input
                                          type="radio"
                                          name={`mq-${m.id}`}
                                          checked={isKey}
                                          onChange={() =>
                                            setModules((prev) =>
                                              prev.map((item) =>
                                                item.id === m.id && item.miniQuiz
                                                  ? {
                                                      ...item,
                                                      miniQuiz: {
                                                        ...item.miniQuiz,
                                                        kunciJawaban: lt,
                                                      },
                                                    }
                                                  : item
                                              )
                                            )
                                          }
                                          className="accent-emerald-600 cursor-pointer"
                                        />
                                        <input
                                          type="text"
                                          placeholder={`Opsi ${lt}`}
                                          value={mq.opsi?.[oIdx] || ""}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setModules((prev) =>
                                              prev.map((item) => {
                                                if (item.id !== m.id || !item.miniQuiz) return item;
                                                const next = [...(item.miniQuiz.opsi || ["", "", "", ""])];
                                                next[oIdx] = val;
                                                return {
                                                  ...item,
                                                  miniQuiz: { ...item.miniQuiz, opsi: next },
                                                };
                                              })
                                            );
                                          }}
                                          className="flex-1 min-w-0 text-xs bg-transparent focus:outline-none"
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                                <input
                                  type="text"
                                  placeholder="💡 Petunjuk singkat (opsional)..."
                                  value={mq.petunjuk}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setModules((prev) =>
                                      prev.map((item) =>
                                        item.id === m.id && item.miniQuiz
                                          ? {
                                              ...item,
                                              miniQuiz: { ...item.miniQuiz, petunjuk: val },
                                            }
                                          : item
                                      )
                                    );
                                  }}
                                  className="w-full px-2.5 py-1 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-950 focus:outline-none"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                const nextNum = modules.length + 1;
                const lt = String.fromCharCode(64 + Math.min(nextNum, 26));
                const newMod: BabSubMateri = {
                  id: `mod-${Date.now()}`,
                  urutan: nextNum,
                  judul: `${lt}. Tema Baru`,
                  durasiMenit: 15,
                  konten_markdown: "",
                  isOpen: true,
                  isKesimpulan: false,
                  miniQuiz: null,
                };
                setModules((prev) => [...prev, newMod]);
                setActiveEditModuleId(newMod.id);
              }}
              className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-[#0B57D0] hover:bg-blue-50/40 text-xs font-bold text-slate-600 hover:text-[#0B57D0] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Tema Berikutnya</span>
            </button>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* BAGIAN 3: KUIS 1 BAB (GAYA GOOGLE FORMS — LANGSUNG DI BAWAH)     */}
          {/* ---------------------------------------------------------------- */}
          <section
            id="sec-kuis"
            className="bg-white rounded-2xl border border-slate-200/90 border-t-4 border-t-[#0B57D0] shadow-2xs p-5 space-y-4 scroll-mt-20"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#0B57D0] text-white text-xs font-black flex items-center justify-center">
                  3
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Kuis 1 Bab ({quizSettings.questions.length} Soal)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Gaya Google Forms — klik lingkaran opsi untuk memilih kunci jawaban.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowQuizMathBar((p) => !p)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    showQuizMathBar
                      ? "bg-[#0B57D0] text-white border-[#0B57D0]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Σ Rumus
                </button>
                <button
                  type="button"
                  disabled={isGeneratingBabQuiz}
                  onClick={handleGenerateBabQuizAi}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingBabQuiz ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span>{isGeneratingBabQuiz ? "Membuat..." : "Generate AI"}</span>
                </button>
              </div>
            </div>

            {showQuizMathBar && (
              <MathSymbolToolbar
                compact
                onInsert={(sym) => {
                  const targetId =
                    activeQuizQuestionId ||
                    quizSettings.questions[quizSettings.questions.length - 1]?.id;
                  if (!targetId) return;
                  setQuizSettings((prev) => ({
                    ...prev,
                    questions: prev.questions.map((q) =>
                      q.id === targetId
                        ? { ...q, pertanyaan: `${q.pertanyaan || ""}${sym}` }
                        : q
                    ),
                  }));
                }}
              />
            )}

            {quizSettings.questions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                Belum ada soal kuis. Klik <strong>+ Tambah Pertanyaan</strong> di bawah atau <strong>Generate AI</strong>.
              </div>
            ) : (
              <div className="space-y-3">
                {quizSettings.questions.map((q, qIdx) => {
                  const isActive = activeQuizQuestionId === q.id;
                  const opts =
                    Array.isArray(q.opsi) && q.opsi.length >= 2 ? q.opsi : ["", "", "", ""];

                  return (
                    <div
                      key={q.id}
                      onClick={() => setActiveQuizQuestionId(q.id)}
                      className={`rounded-2xl border p-4 space-y-3 transition ${
                        isActive
                          ? "border-slate-300 border-l-4 border-l-[#0B57D0] bg-white shadow-xs"
                          : "border-slate-200 bg-slate-50/30"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="flex-1 flex items-start gap-2">
                          <span className="mt-1.5 w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                            {qIdx + 1}
                          </span>
                          <textarea
                            rows={2}
                            placeholder="Tulis pertanyaan..."
                            value={q.pertanyaan}
                            onFocus={() => setActiveQuizQuestionId(q.id)}
                            onChange={(e) => {
                              const val = e.target.value;
                              setQuizSettings((prev) => ({
                                ...prev,
                                questions: prev.questions.map((item) =>
                                  item.id === q.id ? { ...item, pertanyaan: val } : item
                                ),
                              }));
                            }}
                            className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border-b-2 border-slate-200 focus:border-[#0B57D0] focus:bg-white text-xs sm:text-sm font-medium focus:outline-none resize-none"
                          />
                        </div>
                        <select
                          value={q.tipe}
                          onChange={(e) => {
                            const nextType = e.target.value === "esai" ? "esai" : "pilihan_ganda";
                            setQuizSettings((prev) => ({
                              ...prev,
                              questions: prev.questions.map((item) =>
                                item.id === q.id ? { ...item, tipe: nextType } : item
                              ),
                            }));
                          }}
                          className="sm:w-36 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold h-fit cursor-pointer"
                        >
                          <option value="pilihan_ganda">◉ Pilihan Ganda</option>
                          <option value="esai">≡ Isian Singkat</option>
                        </select>
                      </div>

                      {q.tipe === "pilihan_ganda" ? (
                        <div className="pl-8 space-y-1.5">
                          {opts.map((rawOpt, oIdx) => {
                            const letter = String.fromCharCode(65 + oIdx);
                            const isKey =
                              (q.kunciJawaban || "A").toUpperCase().trim().charAt(0) === letter;
                            const cleanOpt = String(rawOpt || "").replace(/^[A-Z]\.\s*/i, "");
                            return (
                              <div key={oIdx} className="flex items-center gap-2 group">
                                <input
                                  type="radio"
                                  name={`sp-gf-key-${q.id}`}
                                  checked={isKey}
                                  onChange={() =>
                                    setQuizSettings((prev) => ({
                                      ...prev,
                                      questions: prev.questions.map((item) =>
                                        item.id === q.id
                                          ? { ...item, kunciJawaban: letter }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                                />
                                <input
                                  type="text"
                                  placeholder={`Opsi ${letter}`}
                                  value={cleanOpt}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setQuizSettings((prev) => ({
                                      ...prev,
                                      questions: prev.questions.map((item) => {
                                        if (item.id !== q.id) return item;
                                        const nextOpts = [...opts];
                                        nextOpts[oIdx] = val;
                                        return { ...item, opsi: nextOpts };
                                      }),
                                    }));
                                  }}
                                  className={`flex-1 py-1 px-2 text-xs border-b focus:outline-none ${
                                    isKey
                                      ? "border-emerald-400 bg-emerald-50/40 font-semibold text-emerald-950 rounded-t"
                                      : "border-transparent hover:border-slate-200 focus:border-[#0B57D0]"
                                  }`}
                                />
                                {isKey && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    ✓ Kunci
                                  </span>
                                )}
                                {opts.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQuizSettings((prev) => ({
                                        ...prev,
                                        questions: prev.questions.map((item) =>
                                          item.id === q.id
                                            ? { ...item, opsi: opts.filter((_, i) => i !== oIdx) }
                                            : item
                                        ),
                                      }))
                                    }
                                    className="p-1 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                          {opts.length < 5 && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuizSettings((prev) => ({
                                  ...prev,
                                  questions: prev.questions.map((item) =>
                                    item.id === q.id ? { ...item, opsi: [...opts, ""] } : item
                                  ),
                                }))
                              }
                              className="text-[11px] font-semibold text-slate-400 hover:text-[#0B57D0] inline-flex items-center gap-1 pt-0.5 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Tambah opsi</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="pl-8">
                          <input
                            type="text"
                            placeholder="Kunci jawaban singkat..."
                            value={q.kunciJawaban}
                            onChange={(e) => {
                              const val = e.target.value;
                              setQuizSettings((prev) => ({
                                ...prev,
                                questions: prev.questions.map((item) =>
                                  item.id === q.id ? { ...item, kunciJawaban: val } : item
                                ),
                              }));
                            }}
                            className="w-full py-1 px-2 text-xs border-b border-dashed border-slate-300 focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                      )}

                      <div className="pl-8">
                        <input
                          type="text"
                          placeholder="💡 Petunjuk untuk siswa (opsional)..."
                          value={q.petunjuk || q.pembahasan || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuizSettings((prev) => ({
                              ...prev,
                              questions: prev.questions.map((item) =>
                                item.id === q.id
                                  ? { ...item, petunjuk: val, pembahasan: val }
                                  : item
                              ),
                            }));
                          }}
                          className="w-full py-1 px-2.5 rounded-lg bg-amber-50/50 border border-amber-200/70 text-xs text-amber-950 focus:outline-none"
                        />
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-1 text-slate-500">
                        <button
                          type="button"
                          disabled={qIdx === 0}
                          onClick={() =>
                            setQuizSettings((prev) => {
                              const arr = [...prev.questions];
                              [arr[qIdx - 1], arr[qIdx]] = [arr[qIdx], arr[qIdx - 1]];
                              return { ...prev, questions: arr };
                            })
                          }
                          title="Naik"
                          className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={qIdx === quizSettings.questions.length - 1}
                          onClick={() =>
                            setQuizSettings((prev) => {
                              const arr = [...prev.questions];
                              [arr[qIdx], arr[qIdx + 1]] = [arr[qIdx + 1], arr[qIdx]];
                              return { ...prev, questions: arr };
                            })
                          }
                          title="Turun"
                          className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const dup: BabQuizQuestion = {
                              ...q,
                              id: `q-${Date.now()}`,
                              opsi: q.opsi ? [...q.opsi] : ["", "", "", ""],
                            };
                            setQuizSettings((prev) => {
                              const arr = [...prev.questions];
                              arr.splice(qIdx + 1, 0, dup);
                              return { ...prev, questions: arr };
                            });
                            setActiveQuizQuestionId(dup.id);
                          }}
                          title="Duplikat"
                          className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setQuizSettings((prev) => ({
                              ...prev,
                              questions: prev.questions.filter((item) => item.id !== q.id),
                            }))
                          }
                          title="Hapus"
                          className="p-1.5 rounded-lg hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const newQ: BabQuizQuestion = {
                  id: `q-${Date.now()}`,
                  tipe: "pilihan_ganda",
                  pertanyaan: "",
                  opsi: ["", "", "", ""],
                  kunciJawaban: "A",
                  bobot: 20,
                  petunjuk: "",
                  pembahasan: "",
                };
                setQuizSettings((prev) => ({
                  ...prev,
                  questions: [...prev.questions, newQ],
                }));
                setActiveQuizQuestionId(newQ.id);
              }}
              className="w-full py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pertanyaan</span>
            </button>
          </section>
        </div>

        {/* ================================================================== */}
        {/* SISI KANAN: LIVE PREVIEW REAL-TIME TAMPILAN SISWA (STICKY)         */}
        {/* ================================================================== */}
        {showLivePreview && (
          <aside className="lg:col-span-6 lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto space-y-4 pr-0.5">
            {/* Header Bar Preview 1:1 Siswa */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPreviewReaderTab("modul")}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                    previewReaderTab === "modul"
                      ? "bg-[#0B57D0] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Modul Digital</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewReaderTab("jurnal")}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                    previewReaderTab === "jurnal"
                      ? "bg-[#0B57D0] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Jurnal Belajar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewReaderTab("silabus")}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                    previewReaderTab === "silabus"
                      ? "bg-[#0B57D0] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Silabus Bab</span>
                </button>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                  accessMode === "open"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : accessMode === "scheduled"
                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                {accessMode === "open"
                  ? "✓ Live di Siswa"
                  : accessMode === "scheduled"
                  ? `🕒 Rilis ${dueInfo.dayDate}`
                  : "🔒 Terkunci (Draft)"}
              </span>
            </div>

            {/* TAB 1: MODUL DIGITAL — 1 LEMBAR ARTIKEL SCROLL REAL-TIME */}
            {previewReaderTab === "modul" && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                  <div className="h-1 w-full bg-blue-600/85" />
                  {/* Cover Artikel */}
                  <div className="px-6 pt-6 pb-5 border-b border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200/60">
                        <GraduationCap className="w-3 h-3 text-blue-600" />
                        <span>Kurikulum Merdeka</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                        {subjectName} • {tingkatLabel}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700">
                        Semester {semester} • Bab {nomor}
                      </span>
                    </div>

                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                      {displayBabTitle}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {deskripsi ||
                        "Deskripsi singkat bab akan tampil di sini secara real-time saat Anda mengetik di sebelah kiri."}
                    </p>
                  </div>

                  {/* Isi Artikel Mengalir A -> B -> C -> D */}
                  <div className="divide-y divide-slate-100">
                    {modules.map((m, idx) => {
                      const cleanTitle = formatCleanSubTitle(m.judul, idx);
                      const bodyMd = stripLeadingDupHeading(m.konten_markdown || "", cleanTitle);
                      const mq = m.miniQuiz;
                      const chosen = previewSelectedOpt[m.id] || "";
                      const hintVisible = Boolean(previewHintOpen[m.id]);

                      return (
                        <article
                          key={m.id}
                          id={`live-prev-${m.id}`}
                          className="px-6 py-6 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                                {cleanTitle.replace(/^[A-Z]\.\s+/, "")}
                              </h2>
                            </div>
                            {m.isKesimpulan && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                Kesimpulan
                              </span>
                            )}
                          </div>

                          <div
                            className={`prose prose-sm max-w-none text-slate-700 leading-relaxed ${
                              m.isKesimpulan
                                ? "p-4 rounded-xl bg-emerald-50/50 border border-emerald-200/70"
                                : ""
                            }`}
                          >
                            {bodyMd.trim() ? (
                              <MarkdownRenderer content={bodyMd} />
                            ) : (
                              <p className="text-xs italic text-slate-400">
                                Ketik isi materi di sebelah kiri untuk melihat pratinjau langsung...
                              </p>
                            )}
                          </div>

                          {!m.isKesimpulan && mq && mq.pertanyaan?.trim() && (
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#0B57D0] flex items-center gap-1">
                                  <Award className="w-3.5 h-3.5" />
                                  <span>Latihan Cepat</span>
                                </span>
                                {mq.petunjuk?.trim() && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewHintOpen((prev) => ({
                                        ...prev,
                                        [m.id]: !prev[m.id],
                                      }))
                                    }
                                    className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Lightbulb className="w-3 h-3" />
                                    <span>{hintVisible ? "Tutup" : "Petunjuk"}</span>
                                  </button>
                                )}
                              </div>
                              <div className="text-xs font-bold text-slate-900">
                                <MarkdownRenderer content={mq.pertanyaan} isCompact />
                              </div>
                              {hintVisible && mq.petunjuk?.trim() && (
                                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                                  💡 {mq.petunjuk}
                                </div>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {["A", "B", "C", "D"].map((lt, oIdx) => {
                                  const txt = mq.opsi?.[oIdx] || "";
                                  if (!txt.trim()) return null;
                                  const picked = chosen === lt;
                                  const right = mq.kunciJawaban.toUpperCase() === lt;
                                  return (
                                    <button
                                      key={lt}
                                      type="button"
                                      onClick={() =>
                                        setPreviewSelectedOpt((prev) => ({
                                          ...prev,
                                          [m.id]: lt,
                                        }))
                                      }
                                      className={`p-2 rounded-lg border text-left text-xs font-medium flex items-center gap-2 cursor-pointer ${
                                        picked
                                          ? right
                                            ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                                            : "bg-rose-50 border-rose-400 text-rose-900"
                                          : "bg-white border-slate-200 hover:border-blue-300"
                                      }`}
                                    >
                                      <span className="w-4 h-4 rounded-full bg-slate-100 text-[10px] font-black flex items-center justify-center shrink-0">
                                        {lt}
                                      </span>
                                      <span className="flex-1">{txt}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>

                {/* Kartu CTA Kuis Bab di Bawah Artikel */}
                <div className="p-5 rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/80 via-indigo-50/40 to-white flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                        Kuis Bab {nomor}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-blue-200 text-blue-800 text-[10px] font-bold">
                        {quizSettings.questions.length} Soal • KKM {quizSettings.passingGrade}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{displayBabTitle}</div>
                    <div className="text-[11px] text-slate-500">
                      {quizSettings.aiQuizMode === "disabled"
                        ? "Tanpa AI Tutor"
                        : quizSettings.aiQuizMode === "unlimited"
                        ? "AI Tutor Sokratik Bebas"
                        : `AI Tutor Sokratik (${quizSettings.aiQuizTokenLimit}× petunjuk)`}
                    </div>
                  </div>
                  <span className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold shrink-0">
                    Mulai Kuis →
                  </span>
                </div>
              </div>
            )}

            {/* TAB 2: JURNAL BELAJAR */}
            {previewReaderTab === "jurnal" && (() => {
              const safeIdx = Math.min(previewJournalPage, Math.max(0, modules.length - 1));
              const cur = modules[safeIdx];
              if (!cur) return null;
              const cleanTitle = formatCleanSubTitle(cur.judul, safeIdx);
              const bodyMd = stripLeadingDupHeading(cur.konten_markdown || "", cleanTitle);
              return (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-blue-600">
                        Halaman {safeIdx + 1} dari {modules.length}
                      </span>
                      <h2 className="text-lg font-bold text-slate-900">{cleanTitle}</h2>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeIdx === 0}
                        onClick={() => setPreviewJournalPage(Math.max(0, safeIdx - 1))}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={safeIdx >= modules.length - 1}
                        onClick={() =>
                          setPreviewJournalPage(Math.min(modules.length - 1, safeIdx + 1))
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#0B57D0] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        →
                      </button>
                    </div>
                  </div>
                  <div className="prose prose-sm max-w-none text-slate-700 min-h-[240px]">
                    {bodyMd.trim() ? (
                      <MarkdownRenderer content={bodyMd} />
                    ) : (
                      <p className="text-xs italic text-slate-400">Belum ada isi pada halaman ini.</p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* TAB 3: SILABUS BAB */}
            {previewReaderTab === "silabus" && (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
                <div className="pb-2 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    Silabus — {displayBabTitle}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Semester {semester} • {tingkatLabel} • {modules.length} Bagian Materi
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {modules.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setPreviewReaderTab("modul");
                        setTimeout(() => {
                          const el = document.getElementById(`live-prev-${m.id}`);
                          if (el) el.scrollIntoView({ behavior: "smooth" });
                        }, 60);
                      }}
                      className="w-full py-2.5 px-2 hover:bg-slate-50 rounded-lg flex items-center justify-between text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-md bg-blue-50 text-[#0B57D0] text-xs font-black flex items-center justify-center">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="text-xs font-bold text-slate-800">
                          {formatCleanSubTitle(m.judul, idx)}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-[#0B57D0]">Lihat →</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* TOAST NOTIFIKASI */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
