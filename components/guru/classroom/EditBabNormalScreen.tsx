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
  AlertCircle,
  Check,
  RefreshCw,
  Eye,
  Sliders,
  Layers,
  FileText,
  Info,
  Plus,
  Trash2,
  Edit3,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Bot,
  Bookmark,
  Award,
  Lightbulb,
  Shuffle,
  X,
  ExternalLink,
  Code,
  List,
  Loader2,
  GraduationCap,
  Copy,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import {
  formatDueSoonDisplay,
  saveBabDueSoonSettings,
} from "@/lib/due-soon";
import { generateTextbookModules } from "@/lib/curriculum-textbook-engine";
import SubMateriNormalEditorScreen from "./SubMateriNormalEditorScreen";
import QuestionNormalEditorScreen from "./QuestionNormalEditorScreen";
import MarkdownRenderer from "@/components/materi/MarkdownRenderer";
import { ScheduleToCalendarButton } from "./ScheduleToCalendarModal";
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

export default function EditBabNormalScreen({
  bab,
  subjectName = "Mata Pelajaran",
  classNameTitle = "Kelas Pembelajaran",
  initialTab = "info",
  onBack,
  onSaveSuccess,
}: EditBabNormalScreenProps) {
  // Navigation Tab State: 'info' | 'materi' | 'features' | 'quiz'
  const [activeTab, setActiveTab] = useState<"info" | "materi" | "features" | "quiz">(initialTab);
  const [isGeneratingBabQuiz, setIsGeneratingBabQuiz] = useState(false);
  const [activeQuizQuestionId, setActiveQuizQuestionId] = useState<string | null>(null);
  const [materiViewMode, setMateriViewMode] = useState<"edit" | "preview">("edit");
  const [collapsedModuleIds, setCollapsedModuleIds] = useState<Record<string, boolean>>({});
  const [generatingMiniModuleId, setGeneratingMiniModuleId] = useState<string | null>(null);
  const [previewHintOpen, setPreviewHintOpen] = useState<Record<string, boolean>>({});
  const [previewSelectedOpt, setPreviewSelectedOpt] = useState<Record<string, string>>({});
  const [previewReaderTab, setPreviewReaderTab] = useState<"modul" | "jurnal" | "silabus">("modul");
  const [previewJournalPage, setPreviewJournalPage] = useState<number>(0);
  const [activeEditModuleId, setActiveEditModuleId] = useState<string | null>(null);
  const [showMateriMathBar, setShowMateriMathBar] = useState(false);
  const [showQuizMathBar, setShowQuizMathBar] = useState(false);
  const [showQuizAdvanced, setShowQuizAdvanced] = useState(false);

  // 1. INFO & DUE SOON STATE
  const [judul, setJudul] = useState(bab.judul || "");
  const [deskripsi, setDeskripsi] = useState(bab.deskripsi || "");
  const [nomor, setNomor] = useState(bab.nomor || 1);

  const initialMode = useMemo(() => {
    if (bab.isScheduled && bab.dueSoonDate) return "scheduled";
    if (bab.isOpen === false) return "locked";
    return "open";
  }, [bab.isScheduled, bab.dueSoonDate, bab.isOpen]);

  const [accessMode, setAccessMode] = useState<"open" | "scheduled" | "locked">(initialMode);

  const [dueSoonDate, setDueSoonDate] = useState<string>(() => {
    if (bab.dueSoonDate) return bab.dueSoonDate;
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 3);
    defaultDate.setHours(8, 0, 0, 0);
    const year = defaultDate.getFullYear();
    const month = String(defaultDate.getMonth() + 1).padStart(2, "0");
    const day = String(defaultDate.getDate()).padStart(2, "0");
    const hours = String(defaultDate.getHours()).padStart(2, "0");
    const minutes = String(defaultDate.getMinutes()).padStart(2, "0");
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  });

  const [previewSimulation, setPreviewSimulation] = useState<"locked" | "open">(
    accessMode === "scheduled" ? "locked" : "open"
  );

  const datePart = useMemo(() => {
    if (!dueSoonDate) return "";
    return dueSoonDate.split("T")[0] || "";
  }, [dueSoonDate]);

  const timePart = useMemo(() => {
    if (!dueSoonDate) return "08:00";
    return dueSoonDate.split("T")[1]?.slice(0, 5) || "08:00";
  }, [dueSoonDate]);

  const handleDateChange = (newDate: string) => {
    setDueSoonDate(`${newDate}T${timePart || "08:00"}`);
  };

  const handleTimeChange = (newTime: string) => {
    setDueSoonDate(`${datePart || "2026-10-27"}T${newTime}`);
  };

  const applyPreset = (daysAhead: number, hour: number = 8, minute: number = 0) => {
    const target = new Date();
    target.setDate(target.getDate() + daysAhead);
    target.setHours(hour, minute, 0, 0);
    const year = target.getFullYear();
    const month = String(target.getMonth() + 1).padStart(2, "0");
    const day = String(target.getDate()).padStart(2, "0");
    const hours = String(hour).padStart(2, "0");
    const minutes = String(minute).padStart(2, "0");
    setDueSoonDate(`${year}-${month}-${day}T${hours}:${minutes}`);
    setAccessMode("scheduled");
    setPreviewSimulation("locked");
  };

  const dueInfo = useMemo(() => {
    return formatDueSoonDisplay(dueSoonDate);
  }, [dueSoonDate]);

  // 2. SUB-MATERI STATE
  const [modules, setModules] = useState<BabSubMateri[]>(() => {
    if (bab.modules && bab.modules.length > 0) return bab.modules;
    try {
      const generated = generateTextbookModules(bab.judul, subjectName, 8, bab.deskripsi);
      if (generated && generated.length > 0) {
        return generated.map((g, idx) => ({
          id: `${bab.id}-mod-${idx + 1}`,
          urutan: g.urutan || idx + 1,
          judul: g.judul,
          durasiMenit: g.durasiMenit || 20,
          konten_markdown: g.konten_markdown || "",
          isOpen: true,
        }));
      }
    } catch {}
    return [
      {
        id: `${bab.id}-mod-1`,
        urutan: 1,
        judul: "1. Konsep & Definisi Dasar",
        durasiMenit: 20,
        konten_markdown: `# Konsep & Definisi Dasar\n\nPenjelasan materi awal mengenai konsep dasar, definisi penting, dan contoh sederhana dalam kehidupan sehari-hari.`,
        isOpen: true,
      },
      {
        id: `${bab.id}-mod-2`,
        urutan: 2,
        judul: "2. Pendalaman Materi & Sifat Operasi",
        durasiMenit: 25,
        konten_markdown: `# Pendalaman Materi & Sifat Operasi\n\nPenjabaran rumus, sifat-sifat operasi perhitungan, serta langkah-langkah penyelesaian bertahap.`,
        isOpen: true,
      },
      {
        id: `${bab.id}-mod-3`,
        urutan: 3,
        judul: "3. Latihan Penalaran & Pembahasan Soal",
        durasiMenit: 30,
        konten_markdown: `# Latihan Penalaran & Pembahasan Soal\n\nKumpulan studi kasus kontekstual dan pemecahan masalah Kurikulum Merdeka.`,
        isOpen: true,
      },
    ];
  });

  // Sub-Screen Modes: 'none' | 'edit_module' | 'edit_question' (Normal Screens)
  const [subScreenMode, setSubScreenMode] = useState<"none" | "edit_module" | "edit_question">("none");
  const [editingModule, setEditingModule] = useState<BabSubMateri | null>(null);

  // ══════════════════════════════════════════════════════════════════════════
  // AI MULTI-MODULE CHAPTER GENERATOR STATE & HANDLERS
  // ══════════════════════════════════════════════════════════════════════════
  const [isAiChapterModalOpen, setIsAiChapterModalOpen] = useState(false);
  const [aiChapterTopic, setAiChapterTopic] = useState(bab.judul || "");
  const [aiChapterInstruction, setAiChapterInstruction] = useState("");
  const [isGeneratingChapterAi, setIsGeneratingChapterAi] = useState(false);
  const [aiChapterError, setAiChapterError] = useState<string | null>(null);
  const [aiGeneratedChapterModules, setAiGeneratedChapterModules] = useState<BabSubMateri[] | null>(null);

  const handleGenerateChapterModulesWithAi = async () => {
    setIsGeneratingChapterAi(true);
    setAiChapterError(null);

    try {
      const res = await fetch("/api/guru/generate-materi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topik: aiChapterTopic.trim() || bab.judul,
          babJudul: bab.judul,
          mapel: subjectName,
          kelas: 10,
          durasiMenit: 25,
          instruksiKhusus: aiChapterInstruction.trim(),
          mode: "full_chapter_modules",
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.modules)) {
        throw new Error(data.error || "Gagal menyusun modul bab.");
      }

      const mapped: BabSubMateri[] = data.modules.map((m: any, idx: number) => ({
        id: `${bab.id}-mod-${Date.now().toString().slice(-4)}-${idx + 1}`,
        urutan: idx + 1,
        judul: m.judul || `Materi ${idx + 1}`,
        durasiMenit: Number(m.durasiMenit) || 20,
        konten_markdown: m.kontenMarkdown || m.konten_markdown || "",
        isOpen: true,
      }));

      setAiGeneratedChapterModules(mapped);
    } catch (err: any) {
      setAiChapterError(err.message || "Gagal menyusun modul bab dengan AI.");
    } finally {
      setIsGeneratingChapterAi(false);
    }
  };

  const handleApplyChapterAiModules = () => {
    if (!aiGeneratedChapterModules || aiGeneratedChapterModules.length === 0) return;
    setModules(aiGeneratedChapterModules);
    showToast("✨ 3 Sub-Materi berhasil disusun dengan AI dan ditambahkan ke bab!");
    setIsAiChapterModalOpen(false);
    setAiGeneratedChapterModules(null);
  };

  // 3. FITUR BAB & AI TUTOR STATE
  const [features, setFeatures] = useState<BabFeatureSettings>(() => {
    if (bab.features) return bab.features;
    return {
      aiEnabled: true,
      aiMode: "sokratik",
      aiTokenLimit: 20,
      aiCustomPrompt: "",
      notesEnabled: true,
      discussionEnabled: true,
    };
  });

  // 4. KONTROL KUIS BAB STATE
  const [quizSettings, setQuizSettings] = useState<BabQuizSettings>(() => {
    if (bab.quiz) return bab.quiz;
    return {
      isOpen: bab.isOpen !== false,
      isScheduledWithBab: true,
      passingGrade: 75,
      durationMinutes: 30,
      shuffleQuestions: true,
      aiQuizMode: "hint_only",
      aiQuizTokenLimit: 2,
      questions: [
        {
          id: `q-${bab.id}-1`,
          tipe: "pilihan_ganda",
          pertanyaan: "Berapakah hasil perhitungan dari $2^4 \\times 2^3$?",
          opsi: [
            "A. $2^7 = 128$",
            "B. $2^{12} = 4096$",
            "C. $4^7 = 16384$",
            "D. $2^1 = 2$",
          ],
          kunciJawaban: "A",
          bobot: 20,
          pembahasan:
            "Berdasarkan sifat perkalian bilangan berpangkat dengan basis yang sama: $a^m \\times a^n = a^{m+n}$, maka $2^4 \\times 2^3 = 2^{4+3} = 2^7 = 128$.",
        },
        {
          id: `q-${bab.id}-2`,
          tipe: "pilihan_ganda",
          pertanyaan: "Bentuk sederhana dari bentuk akar $\\sqrt{72}$ adalah...",
          opsi: [
            "A. $6\\sqrt{2}$",
            "B. $3\\sqrt{8}$",
            "C. $2\\sqrt{6}$",
            "D. $9\\sqrt{2}$",
          ],
          kunciJawaban: "A",
          bobot: 20,
          pembahasan:
            "$\\sqrt{72} = \\sqrt{36 \\times 2} = \\sqrt{36} \\times \\sqrt{2} = 6\\sqrt{2}$.",
        },
        {
          id: `q-${bab.id}-3`,
          tipe: "pilihan_ganda",
          pertanyaan: "Hasil dari operasi $(-3)^3 + (-3)^2$ adalah...",
          opsi: ["A. -18", "B. 18", "C. -36", "D. 0"],
          kunciJawaban: "A",
          bobot: 20,
          pembahasan:
            "$(-3)^3 = -27$ dan $(-3)^2 = 9$. Maka $-27 + 9 = -18$.",
        },
        {
          id: `q-${bab.id}-4`,
          tipe: "pilihan_ganda",
          pertanyaan: "Rasionalkan penyebut dari pecahan $\\frac{6}{\\sqrt{3}}$!",
          opsi: [
            "A. $2\\sqrt{3}$",
            "B. $3\\sqrt{3}$",
            "C. $6\\sqrt{3}$",
            "D. $\\frac{1}{2}\\sqrt{3}$",
          ],
          kunciJawaban: "A",
          bobot: 20,
          pembahasan:
            "$\\frac{6}{\\sqrt{3}} \\times \\frac{\\sqrt{3}}{\\sqrt{3}} = \\frac{6\\sqrt{3}}{3} = 2\\sqrt{3}$.",
        },
        {
          id: `q-${bab.id}-5`,
          tipe: "esai",
          pertanyaan:
            "Sebuah partikel memiliki massa $0,0000456\\text{ kg}$. Tuliskan massa partikel tersebut ke dalam bentuk notasi ilmiah baku beserta langkah penyederhanaannya!",
          kunciJawaban:
            "$4,56 \\times 10^{-5}\\text{ kg}$. Tanda koma digeser ke kanan sebanyak 5 kali agar berada di antara 1 dan 10.",
          bobot: 20,
          pembahasan:
            "Bentuk baku notasi ilmiah adalah $a \\times 10^n$ dengan $1 \\le a < 10$. Menggeser tanda koma 5 tempat ke kanan menghasilkan $4,56 \\times 10^{-5}$.",
        },
      ],
    };
  });

  const [editingQuestion, setEditingQuestion] = useState<BabQuizQuestion | null>(null);

  // Global Save State
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessToast, setSaveSuccessToast] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Handle Save All Bab Changes
  const handleSaveAll = async () => {
    if (!judul.trim()) {
      alert("Judul bab wajib diisi!");
      return;
    }

    setIsSaving(true);

    const isScheduled = accessMode === "scheduled";
    const isOpen = accessMode === "open";

    const updatedData: EditingBabData = {
      ...bab,
      nomor,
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
      // 1. Selalu simpan ke database Supabase (PUT /api/guru/bab) + sinkron materi + kirim notif ke siswa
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
            mapel: subjectName || "Matematika Umum",
            kelas: classNameTitle || "X",
            modules: modules.map((m, idx) => ({
              judul: m.judul,
              konten_markdown: m.konten_markdown || "",
              urutan: m.urutan || idx + 1,
            })),
            notifyStudents: true,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.supabaseId) {
            resolvedSupabaseId = data.supabaseId;
            updatedData.supabaseId = data.supabaseId;
          }
        }
      } catch (supabaseErr) {
        console.warn("[Save Bab Supabase Error]:", supabaseErr);
      }

      // 2. Simpan ke localStorage dengan format lengkap (termasuk supabaseId)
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

      // 3. Beri feedback dan panggil onSaveSuccess
      setSaveSuccessToast(true);
      setTimeout(() => {
        setSaveSuccessToast(false);
        onSaveSuccess(updatedData);
      }, 1000);
    } catch (err) {
      console.error("[Save Bab Error]:", err);
      alert("Gagal menyimpan bab, silakan periksa koneksi.");
    } finally {
      setIsSaving(false);
    }
  };

  // Sub-Materi Actions
  const handleOpenAddModule = () => {
    const nextUrutan = modules.length + 1;
    setEditingModule({
      id: `${bab.id}-mod-${Date.now()}`,
      urutan: nextUrutan,
      judul: `Materi ${nextUrutan}: `,
      durasiMenit: 20,
      konten_markdown: `# Materi ${nextUrutan}\n\nTuliskan penjelasan materi lengkap di sini...`,
      isOpen: true,
    });
    setSubScreenMode("edit_module");
  };

  const handleSaveModule = (mod: BabSubMateri) => {
    setModules((prev) => {
      const exists = prev.some((m) => m.id === mod.id);
      if (exists) {
        return prev.map((m) => (m.id === mod.id ? mod : m));
      }
      return [...prev, mod];
    });
    setSubScreenMode("none");
    setEditingModule(null);
  };

  const handleDeleteModule = (modId: string) => {
    if (confirm("Apakah Anda yakin ingin menghapus materi ini dari bab?")) {
      setModules((prev) => prev.filter((m) => m.id !== modId));
    }
  };

  const handleToggleModuleStatus = (modId: string) => {
    setModules((prev) =>
      prev.map((m) => (m.id === modId ? { ...m, isOpen: !m.isOpen } : m))
    );
  };

  // Butir Soal Kuis Actions
  const handleOpenAddQuestion = () => {
    const nextNum = quizSettings.questions.length + 1;
    setEditingQuestion({
      id: `q-${bab.id}-${Date.now()}`,
      tipe: "pilihan_ganda",
      pertanyaan: `Pertanyaan Soal ${nextNum}: `,
      opsi: ["A. ", "B. ", "C. ", "D. "],
      kunciJawaban: "A",
      bobot: 20,
      pembahasan: "",
    });
    setSubScreenMode("edit_question");
  };

  const handleSaveQuestion = (q: BabQuizQuestion) => {
    setQuizSettings((prev) => {
      const exists = prev.questions.some((item) => item.id === q.id);
      let updatedQuestions: BabQuizQuestion[];
      if (exists) {
        updatedQuestions = prev.questions.map((item) => (item.id === q.id ? q : item));
      } else {
        updatedQuestions = [...prev.questions, q];
      }
      return {
        ...prev,
        questions: updatedQuestions,
      };
    });
    setSubScreenMode("none");
    setEditingQuestion(null);
  };

  const handleDeleteQuestion = (qId: string) => {
    if (confirm("Hapus butir soal kuis ini?")) {
      setQuizSettings((prev) => ({
        ...prev,
        questions: prev.questions.filter((item) => item.id !== qId),
      }));
    }
  };

  // ─── SUB-SCREEN 1: EDITOR SUB-MATERI (NORMAL SCREEN) ───────────────────────
  if (subScreenMode === "edit_module" && editingModule) {
    return (
      <SubMateriNormalEditorScreen
        module={editingModule}
        babNomor={nomor}
        babJudul={judul}
        subjectName={subjectName}
        classNameTitle={classNameTitle}
        onSave={handleSaveModule}
        onBack={() => {
          setSubScreenMode("none");
          setEditingModule(null);
        }}
      />
    );
  }

  // ─── SUB-SCREEN 2: EDITOR BUTIR SOAL KUIS (NORMAL SCREEN) ──────────────────
  if (subScreenMode === "edit_question" && editingQuestion) {
    const qIndex = quizSettings.questions.findIndex((item) => item.id === editingQuestion.id);
    return (
      <QuestionNormalEditorScreen
        question={editingQuestion}
        questionNumber={qIndex >= 0 ? qIndex + 1 : quizSettings.questions.length + 1}
        babNomor={nomor}
        babJudul={judul}
        subjectName={subjectName}
        classNameTitle={classNameTitle}
        onSave={handleSaveQuestion}
        onBack={() => {
          setSubScreenMode("none");
          setEditingQuestion(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-6 w-full animate-in fade-in duration-150 pb-20">
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* 1. TOP HEADER & BREADCRUMBS                                            */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <button
            type="button"
            onClick={onBack}
            className="text-slate-600 hover:text-[#1967D2] transition cursor-pointer flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Kelas</span>
          </button>
          <span>/</span>
          <span className="text-slate-600 truncate max-w-[200px]">
            {classNameTitle}
          </span>
          <span>/</span>
          <span className="text-[#1967D2] font-bold">
            Edit Bab Pembelajaran (Normal Screen)
          </span>
        </div>

        {/* Title Bar & Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-[#1967D2] flex items-center justify-center font-black text-lg shadow-xs shrink-0">
              {nomor}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  Edit Bab: {judul || `Bab ${nomor}`}
                </h1>
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                    accessMode === "open"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : accessMode === "scheduled"
                      ? "bg-amber-50 text-amber-800 border-amber-300"
                      : "bg-slate-100 text-slate-700 border-slate-300"
                  }`}
                >
                  {accessMode === "open"
                    ? "✓ Terbuka Langsung"
                    : accessMode === "scheduled"
                    ? "⏱️ Terjadwal Due Soon"
                    : "🔒 Terkunci Manual"}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Kelola materi pokok, jadwal rilis Due Soon, kontrol AI Tutor, serta bank soal kuis bab.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onBack}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-[#1967D2] hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan Seluruh Perubahan...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Simpan Perubahan Bab</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB NAVIGATION BAR (4 TABS LENGKAP & FOKUS)                           */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        <div className="pt-2 border-t border-slate-100 flex items-center gap-2 overflow-x-auto">
          {[
            {
              id: "info",
              label: "1. Info & Jadwal Due Soon",
              icon: Clock,
              badge: accessMode === "scheduled" ? "Terjadwal" : undefined,
            },
            {
              id: "materi",
              label: "2. Isi Materi Bab",
              icon: BookOpen,
              count: modules.length,
            },
            {
              id: "features",
              label: "3. Kontrol Fitur & AI Bab",
              icon: Bot,
              badge: features.aiEnabled ? "AI Aktif" : "AI Nonaktif",
            },
            {
              id: "quiz",
              label: "4. Kontrol Kuis Bab",
              icon: Award,
              count: quizSettings.questions.length,
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? "bg-[#1967D2] text-white shadow-xs"
                    : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-500"}`} />
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isActive ? "bg-white/20 text-white" : "bg-white text-slate-700 border border-slate-200"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                      isActive
                        ? "bg-white/25 text-white"
                        : "bg-amber-100 text-amber-900 border border-amber-200"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Toast Feedback Sukses */}
      {saveSuccessToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#041E49] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-blue-400/30 animate-in slide-in-from-bottom duration-200">
          <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <Check className="w-4 h-4 stroke-[3]" />
          </div>
          <div>
            <div className="text-xs font-bold">Perubahan Bab Berhasil Disimpan!</div>
            <div className="text-[11px] text-slate-300">
              Seluruh materi, jadwal Due Soon, fitur AI, dan kuis telah disinkronkan ke siswa.
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#041E49] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-blue-400/30 animate-in slide-in-from-bottom duration-200">
          <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <Check className="w-4 h-4 stroke-[3]" />
          </div>
          <div className="text-xs font-bold">{toastMessage}</div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: INFORMASI POKOK & JADWAL DUE SOON                               */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "info" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kolom Kiri: Form Informasi Bab & Scheduler (7 Kolom) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Card: Informasi Utama Bab */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <BookOpen className="w-5 h-5 text-[#1967D2]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Informasi & Identitas Bab
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-1">
                  <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                    Urutan Bab *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={nomor}
                    onChange={(e) => setNomor(parseInt(e.target.value, 10) || 1)}
                    className="w-full text-xs font-bold px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#1967D2] focus:ring-2 focus:ring-blue-100 text-center"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                    Judul Bab Pembelajaran *
                  </label>
                  <input
                    type="text"
                    required
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    placeholder="Contoh: Bab 1: Bilangan Berpangkat & Bentuk Akar"
                    className="w-full text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#1967D2] focus:ring-2 focus:ring-blue-100 transition"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                  Deskripsi / Capaian Pembelajaran (CP)
                </label>
                <textarea
                  rows={4}
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  placeholder="Ringkasan kompetensi, capaian pembelajaran, atau tujuan materi pokok bab ini..."
                  className="w-full text-xs font-medium p-3.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#1967D2] focus:ring-2 focus:ring-blue-100 transition resize-none leading-relaxed"
                />
              </div>
            </div>

            {/* Card: Pengaturan Status Akses & Due Soon */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Clock className="w-5 h-5 text-amber-600" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Pengaturan Status Akses & Due Soon Siswa
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Tentukan kapan bab ini dapat diakses oleh siswa di dashboard mereka.
                    </p>
                  </div>
                </div>
              </div>

              {/* 3 Mode Akses */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. Buka Sekarang */}
                <button
                  type="button"
                  onClick={() => {
                    setAccessMode("open");
                    setPreviewSimulation("open");
                  }}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    accessMode === "open"
                      ? "bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-300 shadow-2xs"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        accessMode === "open"
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Unlock className="w-4 h-4" />
                    </div>
                    {accessMode === "open" && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900">Buka Sekarang</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Siswa langsung bisa membuka dan membaca bab ini
                    </div>
                  </div>
                </button>

                {/* 2. Jadwalkan Due Soon */}
                <button
                  type="button"
                  onClick={() => {
                    setAccessMode("scheduled");
                    setPreviewSimulation("locked");
                  }}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    accessMode === "scheduled"
                      ? "bg-amber-50/80 border-amber-400 ring-2 ring-amber-300 shadow-2xs"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        accessMode === "scheduled"
                          ? "bg-amber-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                    </div>
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-200 text-amber-900">
                      Due Soon
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900">
                      Jadwalkan Due Soon
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Terkunci abu-abu di siswa sampai tanggal rilis tiba
                    </div>
                  </div>
                </button>

                {/* 3. Terkunci Manual */}
                <button
                  type="button"
                  onClick={() => {
                    setAccessMode("locked");
                    setPreviewSimulation("locked");
                  }}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    accessMode === "locked"
                      ? "bg-slate-100 border-slate-400 ring-2 ring-slate-300 shadow-2xs"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        accessMode === "locked"
                          ? "bg-slate-800 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Lock className="w-4 h-4" />
                    </div>
                    {accessMode === "locked" && (
                      <CheckCircle2 className="w-4 h-4 text-slate-700" />
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900">Terkunci Manual</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Akses ditutup sampai guru membuka secara manual
                    </div>
                  </div>
                </button>
              </div>

              {/* Jika Mode Scheduled: Tampilkan Form Pemilih Tanggal & Waktu Lengkap */}
              {accessMode === "scheduled" && (
                <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200/90 space-y-4 animate-in fade-in duration-150">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                    <Calendar className="w-4 h-4 text-amber-700" />
                    <span>Konfigurasi Waktu Rilis Otomatis (Hari, Tanggal, Jam WIB):</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 mb-1 block">
                        Tanggal Rilis (Hari, Tanggal, Bulan, Tahun)
                      </label>
                      <input
                        type="date"
                        value={datePart}
                        onChange={(e) => handleDateChange(e.target.value)}
                        className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-white border border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-500/30 text-slate-800 shadow-2xs"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-700 mb-1 block">
                        Jam Rilis (WIB)
                      </label>
                      <input
                        type="time"
                        value={timePart}
                        onChange={(e) => handleTimeChange(e.target.value)}
                        className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-white border border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-500/30 text-slate-800 shadow-2xs"
                      />
                    </div>
                  </div>

                  {/* Preset Waktu Cepat */}
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
                      Pilihan Preset Waktu Cepat:
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => applyPreset(1, 7, 30)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-amber-100 text-amber-900 border border-amber-200 transition cursor-pointer"
                      >
                        Besok Pagi (07:30 WIB)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset(3, 8, 0)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-amber-100 text-amber-900 border border-amber-200 transition cursor-pointer"
                      >
                        3 Hari Lagi (08:00 WIB)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset(7, 7, 30)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-amber-100 text-amber-900 border border-amber-200 transition cursor-pointer"
                      >
                        1 Pekan Lagi (07:30 WIB)
                      </button>
                    </div>
                  </div>

                  {/* Rangkuman Jadwal Rilis Terpilih */}
                  <div className="p-3 bg-white/90 rounded-xl border border-amber-300/80 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Jadwal Terpilih: <strong>{dueInfo.full}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-200">
                        {dueInfo.remainingText}
                      </span>
                      <ScheduleToCalendarButton
                        label="Agendakan"
                        defaults={{
                          judul: `Rilis Bab ${nomor}: ${judul}`,
                          deskripsi: deskripsi || `Jadwal pembukaan materi ${judul}.`,
                          kategori: "tugas",
                          tanggal: datePart || undefined,
                          jam: `${timePart || "08:00"} WIB`,
                          lokasi: "Ruang Belajar Online",
                          target_type: "all",
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Kolom Kanan: Pratinjau Interaktif Dashboard Siswa (5 Kolom) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                  <Eye className="w-4 h-4 text-[#1967D2]" />
                  <span>Pratinjau Nyata di Dashboard Siswa</span>
                </div>
              </div>

              {/* Simulasi Toggle Preview */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-slate-100 text-xs">
                <span className="font-semibold text-slate-600 pl-1">
                  Simulasikan Tampilan Siswa:
                </span>
                <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-200 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setPreviewSimulation("locked")}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      previewSimulation === "locked"
                        ? "bg-slate-800 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Saat Belum Rilis (Abu-abu)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSimulation("open")}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      previewSimulation === "open"
                        ? "bg-[#1967D2] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Saat Waktu Tiba (Aktif)
                  </button>
                </div>
              </div>

              {/* Tampilan Visual Kartu Siswa */}
              <div className="space-y-2 pt-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Tampilan di Bagian &quot;Due Soon&quot; Siswa:
                </div>

                {previewSimulation === "locked" ? (
                  // Kartu Saat Terkunci Abu-Abu (Unclickable)
                  <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-slate-400 select-none cursor-not-allowed shadow-2xs space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-400 flex items-center justify-center shrink-0">
                        <Lock className="w-5 h-5 text-slate-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs text-slate-600 truncate">
                            {judul || `Bab ${nomor}`}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-200 text-slate-500">
                            Bab {nomor}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {subjectName} • Bab {nomor}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Rilis: {accessMode === "scheduled" ? dueInfo.dayDate : "Menunggu Guru"}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-500">
                        🔒 Belum Dibuka
                      </span>
                    </div>
                  </div>
                ) : (
                  // Kartu Saat Aktif / Terbuka
                  <div className="p-4 rounded-2xl bg-white border border-blue-200 text-slate-800 shadow-sm hover:border-blue-400 transition cursor-pointer space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#1967D2] text-white flex items-center justify-center shrink-0 shadow-xs">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-xs text-slate-900 truncate">
                            {judul || `Bab ${nomor}`}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">
                            ✨ Tersedia
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {subjectName} • Bab {nomor}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <div className="text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Akses Dibuka: {dueInfo.dayDate}</span>
                      </div>
                      <span className="text-[#1967D2] font-bold">Siap Dipelajari</span>
                    </div>

                    <button
                      type="button"
                      className="w-full py-2 rounded-xl bg-[#1967D2] hover:bg-blue-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <span>Masuk ke Kelas & Pelajari Bab Ini</span>
                      <span>→</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Notifikasi Realtime Supabase */}
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
                  <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Integrasi Realtime Thinksy</span>
                </div>
                <p className="text-[11px] text-blue-800 leading-relaxed">
                  Saat disimpan, konfigurasi ini otomatis disinkronkan ke tabel <strong>bab</strong> Supabase
                  dan dashboard seluruh siswa tanpa perlu refresh halaman.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: ISI & MATERI PEMBELAJARAN (SUB-BAB)                            */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "materi" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#1967D2]" />
                  <span>Isi Materi Bab &amp; Pratinjau Siswa ({modules.length} Tema)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Edit seluruh tema (A, B, C, Kesimpulan) langsung di 1 halaman, lalu cek tampilannya di mode <strong>Pratinjau Siswa</strong>.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Toggle Mode: Edit Semua vs Pratinjau Siswa */}
                <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setMateriViewMode("edit")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      materiViewMode === "edit"
                        ? "bg-white text-[#0B57D0] shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Semua</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMateriViewMode("preview")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                      materiViewMode === "preview"
                        ? "bg-[#0B57D0] text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Pratinjau Siswa</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAiChapterTopic(bab.judul || "");
                    setIsAiChapterModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Generate AI</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextNum = modules.length + 1;
                    const letter = String.fromCharCode(64 + Math.min(nextNum, 26));
                    const newMod: BabSubMateri = {
                      id: `mod-${Date.now()}`,
                      urutan: nextNum,
                      judul: `${letter}. Tema Baru`,
                      durasiMenit: 15,
                      konten_markdown: "",
                      isOpen: true,
                      isKesimpulan: false,
                      miniQuiz: null,
                    };
                    setModules((prev) => [...prev, newMod]);
                    setMateriViewMode("edit");
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#1967D2] hover:bg-blue-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Tema</span>
                </button>
              </div>
            </div>

            {modules.length === 0 ? (
              <div className="py-12 text-center text-slate-500 space-y-4 max-w-md mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 mx-auto flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-purple-600" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-800">Belum ada tema materi dalam bab ini</p>
                  <p className="text-xs text-slate-500">
                    Susun materi pembelajaran secara otomatis dengan Thinksy AI atau klik <strong>+ Tambah Tema</strong>.
                  </p>
                </div>
              </div>
            ) : materiViewMode === "preview" ? (
              /* ============================================================ */
              /* MODE PRATINJAU TAMPILAN SISWA: 1 LEMBAR ARTIKEL FULL SCROLL  */
              /* + TAB BUTTON NAVIGASI LOMPAT CEPAT (A, B, C, D, KUIS)        */
              /* ============================================================ */
              (() => {
                const rawBabTitle = (judul || bab.judul || "").trim();
                const displayBabTitle = /^bab\s+\d+/i.test(rawBabTitle)
                  ? rawBabTitle
                  : `Bab ${nomor}: ${rawBabTitle}`;

                const formatCleanSubTitle = (rawTitle: string, idx: number) => {
                  const stripped = String(rawTitle || "")
                    .replace(/^Materi\s+\d+\s*:\s*/i, "")
                    .trim();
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

                const scrollToSection = (elId: string) => {
                  const el = document.getElementById(elId);
                  if (el) {
                    el.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                };

                return (
                  <div className="space-y-4">
                    {/* HEADER BAR PRATINJAU 1:1 HALAMAN SISWA (3 TAB: Modul Digital | Jurnal Belajar | Silabus Bab) */}
                    <div className="sticky top-2 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 p-2 shadow-xs flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setPreviewReaderTab("modul")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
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
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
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
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                            previewReaderTab === "silabus"
                              ? "bg-[#0B57D0] text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <List className="w-3.5 h-3.5" />
                          <span>Silabus Bab</span>
                        </button>
                      </div>

                      {/* Info fitur penanda teks siswa yang aktif */}
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 px-2">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" />
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-300 inline-block" />
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
                          <span className="ml-0.5">Stabilo • Bold • Garis Bawah aktif di siswa</span>
                        </span>
                      </div>
                    </div>

                    {/* TAB 1: MODUL DIGITAL — SESUAI DESAIN ARTIKEL CLASS SISWA ASLI (1 LEMBAR SCROLL) */}
                    {previewReaderTab === "modul" && (
                      <div className="w-full space-y-6 bg-[#F8FAFC] p-4 sm:p-6 rounded-3xl border border-slate-200/80">
                        {/* E-Book Document Cover Header (Putih bersih + garis biru tipis atas, 1:1 DaftarMateriClient) */}
                        <div className="p-5 sm:p-6 rounded-xl bg-white shadow-[0_4px_20px_rgba(0,0,0,0.02)] border border-slate-100 relative overflow-hidden">
                          <div className="absolute top-0 left-0 right-0 h-1 bg-blue-600/80" />
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-blue-50 text-blue-700 border border-blue-200/60">
                                <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
                                <span>Kurikulum Merdeka</span>
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                                {subjectName} • {classNameTitle}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
                                Bab {nomor}
                              </span>
                            </div>

                            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug text-slate-900">
                              {displayBabTitle}
                            </h1>

                            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                              {deskripsi ||
                                "Buku teks modul ajar komprehensif memuat apersepsi kontekstual, konsep materi terperinci, contoh soal bertahap, dan rangkuman intisari."}
                            </p>
                          </div>
                        </div>

                        {/* 1 Lembar Artikel Panjang Scroll (A -> B -> C -> D) */}
                        <div className="rounded-2xl bg-white shadow-[0_4px_20px_rgba(0,0,0,0.02)] border border-slate-100 overflow-hidden divide-y divide-slate-200/80">
                          {modules.map((m, idx) => {
                            const cleanTitle = formatCleanSubTitle(m.judul, idx);
                            const bodyMd = stripLeadingDupHeading(
                              m.konten_markdown || "",
                              cleanTitle
                            );
                            const mq = m.miniQuiz;
                            const chosen = previewSelectedOpt[m.id] || "";
                            const hintVisible = Boolean(previewHintOpen[m.id]);

                            return (
                              <article
                                key={m.id}
                                id={`preview-sec-${m.id}`}
                                className="p-6 sm:p-8 scroll-mt-20 space-y-4"
                              >
                                {/* Section Header 1:1 DaftarMateriClient */}
                                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                  <div className="flex items-center gap-2.5">
                                    <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                                      {idx + 1}
                                    </span>
                                    <div>
                                      <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                                        {m.isKesimpulan
                                          ? "Kesimpulan Bab"
                                          : `Sub-Bab ${idx + 1} dari ${modules.length}`}
                                      </div>
                                      <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                                        {cleanTitle}
                                      </h2>
                                    </div>
                                  </div>

                                  {features.aiEnabled && (
                                    <span className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-50 text-xs font-medium text-slate-600 border border-slate-200/60">
                                      <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                                      <span>Tanya Tutor AI</span>
                                    </span>
                                  )}
                                </div>

                                <div
                                  className={`prose max-w-none text-sm sm:text-base text-slate-600 leading-relaxed ${
                                    m.isKesimpulan
                                      ? "p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200/80"
                                      : ""
                                  }`}
                                >
                                  {bodyMd.trim() ? (
                                    <MarkdownRenderer content={bodyMd} />
                                  ) : (
                                    <p className="text-xs italic text-slate-400">
                                      (Belum ada isi bacaan pada bagian ini — klik &quot;Edit Semua&quot; di atas untuk mengisi.)
                                    </p>
                                  )}
                                </div>

                                {/* 1 Kuis Simpel + Petunjuk langsung di akhir bagian A / B / C */}
                                {!m.isKesimpulan && mq && mq.pertanyaan?.trim() && (
                                  <div className="mt-4 p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-bold text-[#0B57D0] flex items-center gap-1.5">
                                        <Award className="w-4 h-4" />
                                        <span>Latihan Cepat: {cleanTitle}</span>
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
                                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                                        >
                                          <Lightbulb className="w-3.5 h-3.5" />
                                          <span>
                                            {hintVisible ? "Sembunyikan Petunjuk" : "Lihat Petunjuk"}
                                          </span>
                                        </button>
                                      )}
                                    </div>

                                    <div className="text-sm font-bold text-slate-900">
                                      <MarkdownRenderer content={mq.pertanyaan} isCompact />
                                    </div>

                                    {hintVisible && mq.petunjuk?.trim() && (
                                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                                        <strong>💡 Petunjuk:</strong> {mq.petunjuk}
                                      </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {["A", "B", "C", "D"].map((lt, oIdx) => {
                                        const optText = mq.opsi?.[oIdx] || "";
                                        if (!optText.trim()) return null;
                                        const isPicked = chosen === lt;
                                        const isRight = mq.kunciJawaban.toUpperCase() === lt;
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
                                            className={`p-3 rounded-xl border text-left text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer ${
                                              isPicked
                                                ? isRight
                                                  ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                                                  : "bg-rose-50 border-rose-400 text-rose-900"
                                                : "bg-white border-slate-200 hover:border-blue-300 text-slate-700"
                                            }`}
                                          >
                                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[10px] font-black shrink-0">
                                              {lt}
                                            </span>
                                            <span className="flex-1">{optText}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Section Footer 1:1 DaftarMateriClient */}
                                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                                  <span className="font-medium text-slate-500">
                                    Sub-Bab {idx + 1} dari {modules.length}
                                  </span>
                                  <span className="inline-flex items-center gap-1.5 py-1 px-3 rounded-lg bg-blue-50 text-blue-700 font-semibold text-xs border border-blue-200/60">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Tandai Sub-Bab Selesai</span>
                                  </span>
                                </div>
                              </article>
                            );
                          })}
                        </div>

                        {/* Bottom CTA Card: Kuis Bab (1:1 DaftarMateriClient) */}
                        <div
                          id="preview-sec-quiz-bab"
                          className="p-5 sm:p-6 rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-slate-50 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600 text-white text-[11px] font-bold">
                                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                                <span>Kuis Bab {nomor}</span>
                              </span>
                              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-900 border border-blue-300/60">
                                {quizSettings.questions.length} Soal • KKM {quizSettings.passingGrade}
                              </span>
                              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {quizSettings.aiQuizMode === "disabled"
                                  ? "Tanpa AI Tutor"
                                  : quizSettings.aiQuizMode === "unlimited"
                                  ? "AI Sokratik Bebas"
                                  : `AI Sokratik (${quizSettings.aiQuizTokenLimit}× petunjuk)`}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900">
                              Kuis 1 Bab: {displayBabTitle}
                            </h3>
                            <p className="text-xs text-slate-600">
                              Evaluasi gabungan dari seluruh {modules.length} bagian materi di atas.
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setActiveTab("quiz")}
                            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0"
                          >
                            <span>Edit Soal Kuis Bab →</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: JURNAL BELAJAR (Halaman per Halaman) */}
                    {previewReaderTab === "jurnal" && (() => {
                      const safeIdx = Math.min(previewJournalPage, Math.max(0, modules.length - 1));
                      const curMod = modules[safeIdx];
                      if (!curMod) return null;
                      const cleanTitle = formatCleanSubTitle(curMod.judul, safeIdx);
                      const bodyMd = stripLeadingDupHeading(curMod.konten_markdown || "", cleanTitle);
                      return (
                        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-6 sm:p-10 space-y-6">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                            <div>
                              <span className="text-[11px] font-bold text-amber-700 uppercase">
                                Jurnal Halaman {safeIdx + 1} dari {modules.length}
                              </span>
                              <h2 className="text-xl font-black text-slate-900 mt-0.5">
                                {cleanTitle}
                              </h2>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={safeIdx === 0}
                                onClick={() => setPreviewJournalPage(Math.max(0, safeIdx - 1))}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                              >
                                ← Sebelumnya
                              </button>
                              <button
                                type="button"
                                disabled={safeIdx >= modules.length - 1}
                                onClick={() => setPreviewJournalPage(Math.min(modules.length - 1, safeIdx + 1))}
                                className="px-3 py-1.5 rounded-xl bg-[#0B57D0] text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
                              >
                                Berikutnya →
                              </button>
                            </div>
                          </div>
                          <div className="text-sm sm:text-[15px] text-slate-700 leading-7 min-h-[260px]">
                            {bodyMd.trim() ? (
                              <MarkdownRenderer content={bodyMd} />
                            ) : (
                              <p className="text-xs italic text-slate-400">Belum ada isi bacaan pada halaman ini.</p>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* TAB 3: SILABUS BAB (Daftar Isi Ringkas — Klik Lompat ke Bagian di Modul Digital) */}
                    {previewReaderTab === "silabus" && (
                      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-6 sm:p-8 space-y-4">
                        <div className="pb-3 border-b border-slate-100">
                          <h2 className="text-lg font-black text-slate-900">
                            Silabus &amp; Daftar Isi — {displayBabTitle}
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Klik salah satu bagian untuk langsung membuka di Modul Digital.
                          </p>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {modules.map((m, idx) => {
                            const cleanTitle = formatCleanSubTitle(m.judul, idx);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setPreviewReaderTab("modul");
                                  setTimeout(() => scrollToSection(`preview-sec-${m.id}`), 80);
                                }}
                                className="w-full py-3.5 px-3 hover:bg-slate-50 rounded-xl flex items-center justify-between gap-3 text-left transition cursor-pointer"
                              >
                                <div className="flex items-center gap-3">
                                  <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#0B57D0] font-black text-xs flex items-center justify-center shrink-0">
                                    {String.fromCharCode(65 + idx)}
                                  </span>
                                  <div>
                                    <div className="text-sm font-bold text-slate-900">{cleanTitle}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {m.isKesimpulan
                                        ? "Kesimpulan & Rangkuman Bab"
                                        : m.miniQuiz?.pertanyaan
                                        ? "Bacaan Materi + 1 Latihan Mini & Petunjuk"
                                        : "Bacaan Materi"}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-xs font-bold text-[#0B57D0]">Buka →</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              /* ============================================================ */
              /* MODE EDIT LANGSUNG SEMUA TEMA (RINGKAS & CEPAT DI 1 HALAMAN) */
              /* ============================================================ */
              <div className="space-y-4">
                {/* 1 Bar Simbol Matematika Opsional (tidak diulang di tiap kartu agar rapi) */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Klik kotak bacaan lalu tulis langsung. Klik <strong>Simbol Matematika</strong> jika butuh rumus.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMateriMathBar((prev) => !prev)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      showMateriMathBar
                        ? "bg-[#0B57D0] text-white border-[#0B57D0]"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Σ {showMateriMathBar ? "Tutup Simbol Matematika" : "Simbol Matematika"}
                  </button>
                </div>

                {showMateriMathBar && (
                  <MathSymbolToolbar
                    compact
                    onInsert={(sym) => {
                      const targetId = activeEditModuleId || modules[0]?.id;
                      if (!targetId) return;
                      setModules((prev) =>
                        prev.map((item) =>
                          item.id === targetId
                            ? {
                                ...item,
                                konten_markdown: `${item.konten_markdown || ""}${sym}`,
                              }
                            : item
                        )
                      );
                    }}
                  />
                )}

                {modules.map((m, idx) => {
                  const isCollapsed = Boolean(collapsedModuleIds[m.id]);
                  const mq = m.miniQuiz || null;
                  return (
                    <div
                      key={m.id}
                      onClick={() => setActiveEditModuleId(m.id)}
                      className={`rounded-2xl border transition-all overflow-hidden ${
                        m.isKesimpulan
                          ? "border-emerald-200 bg-emerald-50/20"
                          : activeEditModuleId === m.id
                          ? "border-blue-300 bg-white"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      {/* Header Bar Tema */}
                      <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                          <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                            {String.fromCharCode(65 + idx)}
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
                            placeholder={`Judul Tema ${String.fromCharCode(65 + idx)}...`}
                            className="flex-1 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer">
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
                              className="rounded cursor-pointer"
                            />
                            <span>Kesimpulan</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => handleToggleModuleStatus(m.id)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                              m.isOpen
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {m.isOpen ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            <span>{m.isOpen ? "Terbuka" : "Terkunci"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteModule(m.id)}
                            title="Hapus tema ini"
                            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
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
                            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                          >
                            {isCollapsed ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronUp className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Body Inline Editor Tema */}
                      {!isCollapsed && (
                        <div className="p-4 space-y-3">
                          <textarea
                            rows={4}
                            value={m.konten_markdown}
                            onFocus={() => setActiveEditModuleId(m.id)}
                            onChange={(e) => {
                              const val = e.target.value;
                              setModules((prev) =>
                                prev.map((item) =>
                                  item.id === m.id
                                    ? { ...item, konten_markdown: val }
                                    : item
                                )
                              );
                            }}
                            placeholder={
                              m.isKesimpulan
                                ? "Tuliskan rangkuman / kesimpulan dari seluruh tema A, B, C di sini..."
                                : "Tuliskan isi bacaan materi & contoh pengerjaan di sini..."
                            }
                            className="w-full p-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm leading-relaxed text-slate-800 focus:outline-none focus:border-blue-500"
                          />

                          {/* 1 Kuis Simpel + Petunjuk langsung di bawah isi tema */}
                          {!m.isKesimpulan && (
                            <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  1 Kuis Simpel &amp; Petunjuk Tema Ini
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {!mq && (
                                    <button
                                      type="button"
                                      onClick={() => {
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
                                        );
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-xs font-bold text-[#0B57D0] cursor-pointer"
                                    >
                                      + Tambah Kuis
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
                                            materiContext: (m.konten_markdown || "").slice(0, 2500),
                                            instruksiTambahan:
                                              "Buat 1 soal pilihan ganda singkat untuk tema ini beserta petunjuk singkat.",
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
                                                        180
                                                      ),
                                                    },
                                                  }
                                                : mod
                                            )
                                          );
                                        }
                                      } catch {
                                      } finally {
                                        setGeneratingMiniModuleId(null);
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    {generatingMiniModuleId === m.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Sparkles className="w-3 h-3 text-amber-300" />
                                    )}
                                    <span>{mq ? "Buat Ulang AI" : "Generate AI"}</span>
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
                                      className="text-[11px] font-bold text-rose-600 hover:underline px-1 cursor-pointer"
                                    >
                                      Hapus
                                    </button>
                                  )}
                                </div>
                              </div>

                              {mq && (
                                <div className="space-y-2.5">
                                  <input
                                    type="text"
                                    placeholder="Pertanyaan 1 kuis simpel untuk tema ini..."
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
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:border-blue-500"
                                  />

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {["A", "B", "C", "D"].map((lt, oIdx) => {
                                      const isKey = mq.kunciJawaban.toUpperCase() === lt;
                                      return (
                                        <div
                                          key={lt}
                                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${
                                            isKey
                                              ? "bg-emerald-50 border-emerald-300"
                                              : "bg-white border-slate-200"
                                          }`}
                                        >
                                          <input
                                            type="radio"
                                            name={`inline-mq-${m.id}`}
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
                                            className="cursor-pointer accent-emerald-600"
                                          />
                                          <span className="text-xs font-black text-slate-600 w-4">
                                            {lt}.
                                          </span>
                                          <input
                                            type="text"
                                            placeholder={`Pilihan ${lt}...`}
                                            value={mq.opsi?.[oIdx] || ""}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setModules((prev) =>
                                                prev.map((item) => {
                                                  if (item.id !== m.id || !item.miniQuiz)
                                                    return item;
                                                  const nextOpts = [...(item.miniQuiz.opsi || ["", "", "", ""])];
                                                  nextOpts[oIdx] = val;
                                                  return {
                                                    ...item,
                                                    miniQuiz: { ...item.miniQuiz, opsi: nextOpts },
                                                  };
                                                })
                                              );
                                            }}
                                            className="flex-1 text-xs font-medium bg-transparent focus:outline-none"
                                          />
                                        </div>
                                      );
                                    })}
                                  </div>

                                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50/70 border border-amber-200">
                                    <span className="text-[11px] font-bold text-amber-800 shrink-0">
                                      💡 Petunjuk:
                                    </span>
                                    <input
                                      type="text"
                                      placeholder="Petunjuk singkat untuk membantu siswa..."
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
                                      className="flex-1 text-xs font-medium bg-transparent focus:outline-none text-amber-950"
                                    />
                                  </div>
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
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: KONTROL FITUR BAB & AI TUTOR SISWA                             */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "features" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Panel Utama: Kontrol AI Tutor Sokratik di Bab Ini (8 Kolom) */}
            <div className="md:col-span-8 bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-5">
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-black shrink-0">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>Kontrol AI Tutor Sokratik Bab Ini</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                        Thinksy AI
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Atur apakah siswa dapat bertanya ke asisten AI Tutor saat mempelajari materi bab ini.
                    </p>
                  </div>
                </div>

                {/* Switch Toggle */}
                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                  <input
                    type="checkbox"
                    checked={features.aiEnabled}
                    onChange={(e) => setFeatures({ ...features, aiEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                </label>
              </div>

              {features.aiEnabled ? (
                <div className="space-y-4 pt-1 animate-in fade-in duration-150">
                  {/* Gaya Bimbingan AI */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                      Gaya Bimbingan AI di Bab Ini
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        {
                          id: "sokratik",
                          title: "Sokratik Murni (Rekomendasi)",
                          desc: "Menuntun dengan pertanyaan pemantik, tidak langsung memberi jawaban akhir.",
                        },
                        {
                          id: "adaptif",
                          title: "Tutor Adaptif",
                          desc: "Menyesuaikan penjelasan bertahap sesuai tingkat kesulitan siswa.",
                        },
                        {
                          id: "penjelasan",
                          title: "Penjelasan Lengkap",
                          desc: "Menjelaskan konsep secara menyeluruh beserta contoh soal langkah demi langkah.",
                        },
                      ].map((mode) => {
                        const isSelected = features.aiMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setFeatures({ ...features, aiMode: mode.id as any })}
                            className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
                              isSelected
                                ? "bg-purple-50/80 border-purple-400 ring-2 ring-purple-200"
                                : "bg-white border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <div className="font-bold text-xs text-slate-900 mb-1">{mode.title}</div>
                            <div className="text-[11px] text-slate-500 leading-relaxed">{mode.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Batasan Kuota Token / Pertanyaan Siswa di Bab Ini */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                      Batasan Pertanyaan / Token AI Siswa di Bab Ini
                    </label>
                    <select
                      value={features.aiTokenLimit}
                      onChange={(e) =>
                        setFeatures({ ...features, aiTokenLimit: parseInt(e.target.value, 10) })
                      }
                      className="w-full text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-purple-600 bg-white"
                    >
                      <option value={0}>Bebas (Tanpa Batasan Pertanyaan)</option>
                      <option value={20}>Standar (Maksimal 20 Pertanyaan per Siswa) - Rekomendasi</option>
                      <option value={10}>Sedang (Maksimal 10 Pertanyaan per Siswa)</option>
                      <option value={5}>Ketat (Maksimal 5 Pertanyaan per Siswa)</option>
                    </select>
                  </div>

                  {/* Instruksi Khusus Guru untuk AI di Bab Ini */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                      Instruksi Tambahan Guru untuk AI (System Directive Bab Ini)
                    </label>
                    <textarea
                      rows={3}
                      value={features.aiCustomPrompt}
                      onChange={(e) => setFeatures({ ...features, aiCustomPrompt: e.target.value })}
                      placeholder='Contoh: "Bimbing siswa fokus pada sifat eksponen perkalian dan pembagian. Jika siswa bertanya soal bentuk akar, ajak mereka memfaktorkan bilangan kuadrat terlebih dahulu."'
                      className="w-full text-xs font-medium p-3.5 rounded-xl border border-slate-200 focus:outline-none focus:border-purple-600 resize-none leading-relaxed"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                  AI Tutor dinonaktifkan khusus untuk bab ini. Siswa akan belajar murni secara mandiri melalui teks materi yang tersedia.
                </div>
              )}
            </div>

            {/* Panel Kanan: Fitur Jurnal & Diskusi Siswa (4 Kolom) */}
            <div className="md:col-span-4 space-y-4">
              {/* Catatan & Stabilo Digital Siswa */}
              <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-amber-600" />
                    <h4 className="text-xs font-bold text-slate-900">Catatan & Stabilo Siswa</h4>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={features.notesEnabled}
                      onChange={(e) =>
                        setFeatures({ ...features, notesEnabled: e.target.checked })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Izinkan siswa menyeleksi bacaan, menandai stabilo aneka warna, dan menyalin kutipan ke buku catatan digital mereka.
                </p>
              </div>

              {/* Forum Diskusi Materi */}
              <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold text-slate-900">Diskusi Materi Bab</h4>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={features.discussionEnabled}
                      onChange={(e) =>
                        setFeatures({ ...features, discussionEnabled: e.target.checked })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Buka forum tanya-jawab dan diskusi antarteman sekelas khusus materi bab ini di bawah pantauan guru.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: BUAT & EDIT KUIS BAB — GAYA GOOGLE FORMS (RINGKAS & MUDAH)      */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === "quiz" && (
        <div className="max-w-3xl mx-auto space-y-4 animate-in fade-in duration-150">
          {/* Header Kartu Kuis (seperti kartu judul atas Google Forms) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 border-t-4 border-t-[#0B57D0] shadow-2xs p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Kuis Bab {nomor}: {judul || bab.judul}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {quizSettings.questions.length} Soal • KKM {quizSettings.passingGrade} •{" "}
                  {quizSettings.isOpen ? "Terbuka untuk siswa" : "Terkunci"} •{" "}
                  {quizSettings.aiQuizMode === "disabled"
                    ? "Tanpa AI"
                    : quizSettings.aiQuizMode === "unlimited"
                    ? "AI Sokratik Bebas"
                    : `AI Sokratik (${quizSettings.aiQuizTokenLimit}× petunjuk)`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuizAdvanced((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    showQuizAdvanced
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Pengaturan</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowQuizMathBar((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    showQuizMathBar
                      ? "bg-[#0B57D0] text-white border-[#0B57D0]"
                      : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  Σ Simbol
                </button>

                <button
                  type="button"
                  disabled={isGeneratingBabQuiz}
                  onClick={async () => {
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
                        const generated: BabQuizQuestion[] = rawList.map((item, idx) => {
                          const rawOpts: any[] = Array.isArray(item.opsi)
                            ? item.opsi
                            : Array.isArray(item.opsiSoal)
                            ? item.opsiSoal
                            : [];
                          const letters = ["A", "B", "C", "D"];
                          const opsiClean = letters.map((lt, oIdx) => {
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
                      }
                    } catch {
                    } finally {
                      setIsGeneratingBabQuiz(false);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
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

            {/* Panel Pengaturan Ringkas (Hanya muncul saat tombol Pengaturan diklik) */}
            {showQuizAdvanced && (
              <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 animate-in fade-in duration-150">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 mb-1 block">Status Kuis</label>
                  <select
                    value={quizSettings.isOpen ? "open" : "locked"}
                    onChange={(e) =>
                      setQuizSettings({ ...quizSettings, isOpen: e.target.value === "open" })
                    }
                    className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-white cursor-pointer"
                  >
                    <option value="open">✓ Terbuka untuk Siswa</option>
                    <option value="locked">🔒 Terkunci Sementara</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 mb-1 block">KKM / Nilai Minimum</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={quizSettings.passingGrade}
                    onChange={(e) =>
                      setQuizSettings({
                        ...quizSettings,
                        passingGrade: parseInt(e.target.value, 10) || 75,
                      })
                    }
                    className="w-full text-xs font-bold px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 mb-1 block">AI Tutor Sokratik</label>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={quizSettings.aiQuizMode}
                      onChange={(e) =>
                        setQuizSettings({ ...quizSettings, aiQuizMode: e.target.value as any })
                      }
                      className="flex-1 text-xs font-semibold px-2.5 py-2 rounded-xl border border-slate-200 bg-white cursor-pointer"
                    >
                      <option value="hint_only">Petunjuk Terbatas</option>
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
                          setQuizSettings({
                            ...quizSettings,
                            aiQuizTokenLimit: parseInt(e.target.value, 10) || 2,
                          })
                        }
                        title="Maksimal kesempatan bertanya AI"
                        className="w-12 px-2 py-2 text-xs font-bold text-center rounded-xl border border-slate-200"
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Toolbar Simbol Matematika (opsional) */}
            {showQuizMathBar && (
              <div className="pt-2">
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
              </div>
            )}
          </div>

          {/* Daftar Kartu Soal Gaya Google Forms */}
          {quizSettings.questions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-12 px-6 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">Belum ada pertanyaan kuis</p>
              <p className="text-xs text-slate-500">
                Klik <strong>+ Tambah Pertanyaan</strong> di bawah untuk mulai mengetik soal seperti Google Forms, atau gunakan <strong>Generate AI</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {quizSettings.questions.map((q, qIdx) => {
                const isActive = activeQuizQuestionId === q.id;
                const opts =
                  Array.isArray(q.opsi) && q.opsi.length >= 2
                    ? q.opsi
                    : ["", "", "", ""];

                return (
                  <div
                    key={q.id}
                    onClick={() => setActiveQuizQuestionId(q.id)}
                    className={`bg-white rounded-2xl border transition-all p-5 space-y-4 ${
                      isActive
                        ? "border-slate-300 border-l-4 border-l-[#0B57D0] shadow-sm"
                        : "border-slate-200/90 hover:border-slate-300 shadow-2xs"
                    }`}
                  >
                    {/* Baris 1: Pertanyaan + Dropdown Tipe (persis Google Forms) */}
                    <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                      <div className="flex-1 flex items-start gap-2.5">
                        <span className="mt-2 w-6 h-6 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-xs shrink-0">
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
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-50/80 border-b-2 border-slate-200 focus:border-[#0B57D0] focus:bg-white text-sm font-medium text-slate-900 focus:outline-none resize-none transition"
                        />
                      </div>

                      <select
                        value={q.tipe}
                        onChange={(e) => {
                          const nextType =
                            e.target.value === "esai" ? "esai" : "pilihan_ganda";
                          setQuizSettings((prev) => ({
                            ...prev,
                            questions: prev.questions.map((item) =>
                              item.id === q.id ? { ...item, tipe: nextType } : item
                            ),
                          }));
                        }}
                        className="sm:w-40 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                      >
                        <option value="pilihan_ganda">◉ Pilihan Ganda</option>
                        <option value="esai">≡ Jawaban Singkat</option>
                      </select>
                    </div>

                    {/* Baris 2: Daftar Opsi Vertikal (Gaya Google Forms — klik radio = Kunci Jawaban) */}
                    {q.tipe === "pilihan_ganda" ? (
                      <div className="pl-8 space-y-2">
                        {opts.map((rawOpt, oIdx) => {
                          const letter = String.fromCharCode(65 + oIdx);
                          const isKey =
                            (q.kunciJawaban || "A").toUpperCase().trim().charAt(0) === letter;
                          const cleanOpt = String(rawOpt || "").replace(/^[A-Z]\.\s*/i, "");
                          return (
                            <div key={oIdx} className="flex items-center gap-2.5 group">
                              <input
                                type="radio"
                                name={`gf-key-${q.id}`}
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
                                title={`Pilih ${letter} sebagai kunci jawaban benar`}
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
                                className={`flex-1 py-1.5 px-2 text-xs sm:text-sm border-b focus:outline-none transition ${
                                  isKey
                                    ? "border-emerald-400 text-emerald-950 font-semibold bg-emerald-50/40 rounded-t-md"
                                    : "border-transparent hover:border-slate-200 focus:border-[#0B57D0] text-slate-800"
                                }`}
                              />
                              {isKey && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                                  ✓ Kunci
                                </span>
                              )}
                              {opts.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuizSettings((prev) => ({
                                      ...prev,
                                      questions: prev.questions.map((item) => {
                                        if (item.id !== q.id) return item;
                                        const nextOpts = opts.filter((_, i) => i !== oIdx);
                                        return { ...item, opsi: nextOpts };
                                      }),
                                    }));
                                  }}
                                  title="Hapus opsi"
                                  className="p-1 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition cursor-pointer"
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
                            onClick={() => {
                              setQuizSettings((prev) => ({
                                ...prev,
                                questions: prev.questions.map((item) =>
                                  item.id === q.id
                                    ? { ...item, opsi: [...opts, ""] }
                                    : item
                                ),
                              }));
                            }}
                            className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-slate-400 hover:text-[#0B57D0] transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Tambah opsi</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="pl-8">
                        <input
                          type="text"
                          placeholder="Tulis kunci jawaban singkat..."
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
                          className="w-full py-1.5 px-2 text-xs sm:text-sm border-b border-dashed border-slate-300 focus:border-emerald-500 focus:outline-none text-slate-800"
                        />
                      </div>
                    )}

                    {/* Baris 3: Petunjuk opsional 1 baris */}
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
                        className="w-full py-1.5 px-3 rounded-lg bg-amber-50/50 border border-amber-200/60 text-xs text-amber-950 placeholder:text-amber-700/60 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    {/* Footer Kartu (Persis Google Forms: Naik/Turun, Duplikat, Hapus) */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span className="text-[11px] text-slate-400">
                        Klik lingkaran di kiri opsi untuk memilih kunci jawaban benar.
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={qIdx === 0}
                          onClick={() => {
                            setQuizSettings((prev) => {
                              const arr = [...prev.questions];
                              [arr[qIdx - 1], arr[qIdx]] = [arr[qIdx], arr[qIdx - 1]];
                              return { ...prev, questions: arr };
                            });
                          }}
                          title="Pindah ke atas"
                          className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={qIdx === quizSettings.questions.length - 1}
                          onClick={() => {
                            setQuizSettings((prev) => {
                              const arr = [...prev.questions];
                              [arr[qIdx], arr[qIdx + 1]] = [arr[qIdx + 1], arr[qIdx]];
                              return { ...prev, questions: arr };
                            });
                          }}
                          title="Pindah ke bawah"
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
                          title="Duplikat pertanyaan"
                          className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          title="Hapus pertanyaan"
                          className="p-1.5 rounded-lg hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tombol Tambah Pertanyaan tepat di bawah kartu terakhir (seperti Google Forms) */}
          <div className="flex items-center justify-center gap-2.5 pt-1">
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
              className="px-5 py-2.5 rounded-2xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold shadow-xs flex items-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pertanyaan</span>
            </button>
          </div>
        </div>
      )}

      {/* Sub-screens (Editor Sub-Materi & Editor Soal Kuis) are rendered as full normal screens at the top */}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL: GENERATE SELURUH SUB-MATERI BAB DENGAN AI (3 MODUL)            */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {isAiChapterModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150 overflow-y-auto"
          onClick={() => {
            if (!isGeneratingChapterAi) {
              setIsAiChapterModalOpen(false);
              setAiGeneratedChapterModules(null);
            }
          }}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 my-auto text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4.5 border-b border-slate-100 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
                  <Sparkles className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <span>Generate 3 Sub-Materi Bab dengan AI</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                      Thinksy AI
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Secara otomatis menyusun 3 modul terstruktur dari konsep dasar, pendalaman, hingga studi kasus.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!isGeneratingChapterAi) {
                    setIsAiChapterModalOpen(false);
                    setAiGeneratedChapterModules(null);
                  }
                }}
                disabled={isGeneratingChapterAi}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {aiChapterError && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-start gap-2.5 animate-in fade-in duration-150">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{aiChapterError}</span>
                </div>
              )}

              {!aiGeneratedChapterModules ? (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                      <span>Judul Bab / Fokus Utama Kurikulum <span className="text-red-500">*</span></span>
                      <span className="text-[11px] text-slate-400 font-normal">
                        Mata Pelajaran: <strong className="text-slate-700">{subjectName}</strong>
                      </span>
                    </label>
                    <input
                      type="text"
                      value={aiChapterTopic}
                      onChange={(e) => setAiChapterTopic(e.target.value)}
                      placeholder="Contoh: Bab 1: Dasar Pemrograman & Logika Algoritma"
                      className="w-full text-xs font-semibold px-4 py-2.5 rounded-2xl border border-slate-200 focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-100 transition"
                    />
                  </div>

                  {/* Penjelasan 3 Modul yang akan dibuat */}
                  <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200/80 space-y-2.5 text-xs text-purple-950">
                    <span className="font-bold flex items-center gap-1.5 text-purple-900">
                      <Sparkles className="w-4 h-4 text-purple-600" />
                      <span>Alur 3 Modul Pembelajaran yang Akan Disusun:</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                      <div className="p-2.5 bg-white rounded-xl border border-purple-100 shadow-2xs">
                        <span className="font-bold text-purple-800 block">Modul 1</span>
                        <span className="text-slate-600">Pengenalan konsep dasar, analogi nyata & capaian awal.</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-xl border border-purple-100 shadow-2xs">
                        <span className="font-bold text-purple-800 block">Modul 2</span>
                        <span className="text-slate-600">Pendalaman teori, rumus/kode, dan sifat mekanisme.</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-xl border border-purple-100 shadow-2xs">
                        <span className="font-bold text-purple-800 block">Modul 3</span>
                        <span className="text-slate-600">Studi kasus, contoh terapan dan pemecahan masalah.</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                      <span>Catatan / Instruksi Khusus (Opsional)</span>
                      <span className="text-[10px] text-slate-400 font-normal">Misal: fokus bahasa Python untuk pemula</span>
                    </label>
                    <textarea
                      rows={2}
                      value={aiChapterInstruction}
                      onChange={(e) => setAiChapterInstruction(e.target.value)}
                      placeholder="Contoh: Sertakan contoh kode Python sederhana di modul 2 dan 3..."
                      className="w-full text-xs font-medium p-3 rounded-2xl border border-slate-200 focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-100 transition resize-none placeholder:text-slate-400"
                    />
                  </div>
                </div>
              ) : (
                /* Preview hasil 3 modul */
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Berhasil menyusun 3 modul pembelajaran terstruktur!</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAiGeneratedChapterModules(null)}
                      className="text-xs font-bold text-purple-700 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Ubah Parameter</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {aiGeneratedChapterModules.map((m) => (
                      <div
                        key={m.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-900">
                            {m.judul}
                          </span>
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                            ⏱️ {m.durasiMenit} Menit
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono line-clamp-2">
                          {m.konten_markdown.slice(0, 150)}...
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  if (!isGeneratingChapterAi) {
                    setIsAiChapterModalOpen(false);
                    setAiGeneratedChapterModules(null);
                  }
                }}
                disabled={isGeneratingChapterAi}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
              >
                Batal
              </button>

              {!aiGeneratedChapterModules ? (
                <button
                  type="button"
                  onClick={handleGenerateChapterModulesWithAi}
                  disabled={isGeneratingChapterAi}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingChapterAi ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sedang Menyusun 3 Modul...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>✨ Generate 3 Modul Sekarang</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateChapterModulesWithAi}
                    disabled={isGeneratingChapterAi}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Generate Ulang</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleApplyChapterAiModules}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition flex items-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Terapkan Semua ke Bab</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
