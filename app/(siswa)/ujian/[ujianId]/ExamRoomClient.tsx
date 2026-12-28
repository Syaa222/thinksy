"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  Loader2,
  Award,
  BookOpen,
  Sparkles,
  HelpCircle,
  Save,
  Check,
  RotateCcw,
  PlayCircle,
  X,
  MessageSquare,
  Lightbulb,
  Maximize2,
  Minimize2,
  Lock,
  CheckCircle,
  XCircle,
  CheckCheck,
  FileText,
  ShieldCheck,
  ShieldAlert,
  User,
} from "lucide-react";
import MarkdownRenderer from "@/components/materi/MarkdownRenderer";
import {
  getStoredAiSettings,
  getQuizTokensRemaining,
  decrementQuizToken,
} from "@/lib/ai-config";

interface OpsiItem {
  id: string;
  teks_opsi: string;
  urutan: number;
  benar?: boolean;
}

interface QuestionItem {
  id: string;
  urutan: number;
  pertanyaan: string;
  tipe_soal: string;
  poin_bobot: number;
  pembahasan?: string | null;
  kunci_jawaban?: string | null;
  opsi: OpsiItem[];
}

interface AnswerItem {
  opsiId?: string;
  jawabanEsai?: string;
  isBenar?: boolean | null;
  skorDiperoleh?: number;
  koreksiAi?: string;
}

interface UjianData {
  id: string;
  judul: string;
  deskripsi?: string;
  mapel: string;
  tipe?: string;
  durasi_menit: number;
  passing_grade: number;
  status: string;
  tampilkan_nilai?: boolean;
}

interface SesiData {
  id: string;
  ujian_id: string;
  siswa_id: string;
  server_start_time: string;
  server_end_time: string;
  status: string;
  nilai_akhir?: number;
  skor_objektif?: number;
  dikumpulkan_pada?: string;
}

interface ExamRoomClientProps {
  ujian: UjianData;
  initialQuestions: QuestionItem[];
  initialSession: SesiData | null;
  initialSavedAnswers?: Record<string, AnswerItem>;
  initialRemainingSeconds?: number;
  requiresToken?: boolean;
  userId?: string;
}

export default function ExamRoomClient({
  ujian,
  initialQuestions,
  initialSession,
  initialSavedAnswers = {},
  initialRemainingSeconds,
  requiresToken = false,
  userId = "",
}: ExamRoomClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const isUjianResmi =
    ujian.tipe === "ujian" ||
    (!/ulangan|formatif/i.test(ujian.judul || "") && ujian.tipe !== "ulangan");

  // Session state
  const [session, setSession] = useState<SesiData | null>(initialSession);
  const [isExamStarted, setIsExamStarted] = useState(
    initialSession?.status === "sedang_mengerjakan" || initialSession?.status === "selesai"
  );
  const [isCompleted, setIsCompleted] = useState(
    initialSession?.status === "selesai" || initialSession?.status === "habis_waktu"
  );
  const [isExitWarningOpen, setIsExitWarningOpen] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<"semua" | "benar" | "parsial" | "salah">("semua");
  const [finalResult, setFinalResult] = useState<{
    nilaiAkhir: number | null;
    isPassed: boolean | null;
    passingGrade: number;
    totalQuestions: number;
    correctCount: number | null;
    partialCount: number | null;
    wrongCount: number | null;
    bonusPoin: number;
    tampilkanNilai?: boolean;
  } | null>(() => {
    if (initialSession?.status === "selesai" || initialSession?.status === "habis_waktu") {
      const canShowScore = !isUjianResmi || ujian.tampilkan_nilai !== false;
      const hasSavedScore =
        initialSession.nilai_akhir !== null && initialSession.nilai_akhir !== undefined;
      const finalScoreVal =
        canShowScore && hasSavedScore ? Number(initialSession.nilai_akhir) : null;

      return {
        nilaiAkhir: finalScoreVal,
        isPassed:
          finalScoreVal !== null ? finalScoreVal >= (ujian.passing_grade || 75) : null,
        passingGrade: ujian.passing_grade || 75,
        totalQuestions: initialQuestions.length,
        correctCount: null,
        partialCount: null,
        wrongCount: null,
        bonusPoin: canShowScore ? 50 : 0,
        tampilkanNilai: canShowScore,
      };
    }
    return null;
  });
  const [submittedPreview, setSubmittedPreview] = useState<
    Array<{
      nomor: number;
      soalId: string;
      pertanyaan: string;
      tipeSoal: string;
      jawabanSiswa: string;
      opsiDipilihId: string | null;
    }>
  >([]);

  // Timer state (Sesuai settingan guru di ujian.durasi_menit)
  const defaultSeconds = (Number(ujian.durasi_menit) || 60) * 60;
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    initialRemainingSeconds !== undefined && initialRemainingSeconds > 0
      ? initialRemainingSeconds
      : defaultSeconds
  );
  const [isTimerWarning, setIsTimerWarning] = useState(false);

  // Question navigation state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerItem>>(initialSavedAnswers);
  const [flaggedQuestions, setFlaggedQuestions] = useState<Set<string>>(new Set());

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isStartingExam, setIsStartingExam] = useState(false);
  const [lobbyToken, setLobbyToken] = useState("");
  const [lobbyPasswordKartu, setLobbyPasswordKartu] = useState("");
  const [lobbyTokenError, setLobbyTokenError] = useState<string | null>(null);
  const [hasStoredToken, setHasStoredToken] = useState(false);
  const [hasStoredCardPass, setHasStoredCardPass] = useState(false);

  const draftStorageKey = `thinksy_exam_draft_${userId || "u"}_${ujian.id}`;
  const tokenStorageKey = `thinksy_verified_token_${ujian.id}`;
  const cardPassStorageKey = `thinksy_verified_card_pass_${ujian.id}`;

  // Restore localStorage draft backup & verified token/card password from DaftarUjianClient
  useEffect(() => {
    try {
      const storedTok = sessionStorage.getItem(tokenStorageKey);
      if (storedTok) {
        setLobbyToken(storedTok);
        setHasStoredToken(true);
      }
      const storedPass = sessionStorage.getItem(cardPassStorageKey);
      if (storedPass) {
        setLobbyPasswordKartu(storedPass);
        setHasStoredCardPass(true);
      }
      if (!isCompleted && Object.keys(initialSavedAnswers).length === 0) {
        const rawDraft = localStorage.getItem(draftStorageKey);
        if (rawDraft) {
          const parsed = JSON.parse(rawDraft);
          if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
            setAnswers(parsed);
          }
        }
      }
    } catch {}
  }, [draftStorageKey, tokenStorageKey]);

  // Persist local draft backup on every answer change (protects non-UUID exams on refresh)
  useEffect(() => {
    try {
      if (isCompleted) {
        localStorage.removeItem(draftStorageKey);
      } else if (Object.keys(answers).length > 0) {
        localStorage.setItem(draftStorageKey, JSON.stringify(answers));
      }
    } catch {}
  }, [answers, isCompleted, draftStorageKey]);

  // Fullscreen state & handler
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobilePaletteOpen, setIsMobilePaletteOpen] = useState(false);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  };

  // Socratic Guidance State & Quiz Token Control
  const [aiSettings, setAiSettings] = useState(() => getStoredAiSettings());
  const maxQuizTokens = aiSettings.kuis?.tokensPerQuiz || 5;
  const [quizTokensLeft, setQuizTokensLeft] = useState(() =>
    getQuizTokensRemaining(ujian.id, maxQuizTokens)
  );

  const [isSocraticDrawerOpen, setIsSocraticDrawerOpen] = useState(false);
  const [socraticChat, setSocraticChat] = useState<
    Record<string, Array<{ sender: "user" | "ai"; text: string }>>
  >({});
  const [socraticInput, setSocraticInput] = useState("");
  const [isAskingSocratic, setIsAskingSocratic] = useState(false);
  const socraticChatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleSettingsChange = (e: any) => {
      const updated = e.detail || getStoredAiSettings();
      setAiSettings(updated);
    };
    window.addEventListener("thinksy_ai_settings_change", handleSettingsChange);
    return () => window.removeEventListener("thinksy_ai_settings_change", handleSettingsChange);
  }, []);

  useEffect(() => {
    if (isSocraticDrawerOpen) {
      socraticChatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [socraticChat, isSocraticDrawerOpen, currentIndex, isAskingSocratic]);

  const currentQuestion = initialQuestions[currentIndex];

  const handleSendSocratic = async (customText?: string) => {
    if (isUjianResmi) return;
    const textToSend = (customText || socraticInput).trim();
    if (!textToSend || !currentQuestion || isAskingSocratic || quizTokensLeft <= 0) return;

    const qId = currentQuestion.id;
    const previousHistory = socraticChat[qId] || [];

    const updatedWithUser = [
      ...previousHistory,
      { sender: "user" as const, text: textToSend },
    ];
    setSocraticChat((prev) => ({
      ...prev,
      [qId]: updatedWithUser,
    }));
    setSocraticInput("");
    setIsAskingSocratic(true);

    // Decrement quiz token
    const newTokens = decrementQuizToken(ujian.id, maxQuizTokens);
    setQuizTokensLeft(newTokens);

    try {
      const res = await fetch("/api/tutor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: textToSend,
          soalId: qId,
          pertanyaan: currentQuestion.pertanyaan,
          mapel: ujian.mapel,
          history: previousHistory.map((m) => ({
            role: m.sender === "user" ? "user" : "model",
            content: m.text,
          })),
        }),
      });

      const data = await res.json();
      if (res.ok && data.reply) {
        setSocraticChat((prev) => ({
          ...prev,
          [qId]: [
            ...(prev[qId] || []),
            { sender: "ai" as const, text: data.reply },
          ],
        }));
      } else {
        setSocraticChat((prev) => ({
          ...prev,
          [qId]: [
            ...(prev[qId] || []),
            {
              sender: "ai" as const,
              text:
                data.error ||
                "Coba perhatikan kata kunci utama pada soal. Rumus atau definisi apa yang menghubungkan komponen tersebut?",
            },
          ],
        }));
      }
    } catch (err: any) {
      setSocraticChat((prev) => ({
        ...prev,
        [qId]: [
          ...(prev[qId] || []),
          {
            sender: "ai" as const,
            text:
              "Perhatikan konsep dasarnya. Cobalah mulai dengan menuliskan apa yang diketahui dan apa yang ditanyakan.",
          },
        ],
      }));
    } finally {
      setIsAskingSocratic(false);
    }
  };

  // 1. Timer Countdown Effect
  useEffect(() => {
    if (!isExamStarted || isCompleted) return;

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAutoSubmitOnTimeout();
          return 0;
        }
        if (prev <= 300) {
          setIsTimerWarning(true);
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isExamStarted, isCompleted]);

  // 2. Periodic Auto-Save Effect (Every 25 seconds)
  useEffect(() => {
    if (!isExamStarted || isCompleted || !session?.id) return;

    const saveInterval = setInterval(() => {
      saveDraftAnswers();
    }, 25000);

    return () => clearInterval(saveInterval);
  }, [isExamStarted, isCompleted, session?.id, answers]);

  // 3. Official Exam Security: Lock exam if student exits the screen (tab switch, window blur, unload)
  useEffect(() => {
    if (!isUjianResmi || !isExamStarted || isCompleted) return;

    const lockSessionDueToScreenExit = () => {
      try {
        saveDraftAnswers();
        navigator.sendBeacon("/api/siswa/ujian/lock", JSON.stringify({ ujianId: ujian.id }));
        fetch("/api/siswa/ujian/lock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ujianId: ujian.id }),
        }).catch(() => {});
      } catch {}
      setSession((prev) => (prev ? { ...prev, status: "terkunci" } : null));
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        lockSessionDueToScreenExit();
      }
    };

    const handleWindowBlur = () => {
      lockSessionDueToScreenExit();
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      lockSessionDueToScreenExit();
      e.preventDefault();
      e.returnValue = "";
    };

    const handlePopState = () => {
      lockSessionDueToScreenExit();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isUjianResmi, isExamStarted, isCompleted, ujian.id]);

  const handleConfirmExitAndLock = async () => {
    try {
      setIsExiting(true);
      await saveDraftAnswers();
      await fetch("/api/siswa/ujian/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ujianId: ujian.id }),
      });
    } catch {}
    router.push("/ujian");
  };

  // Start Exam Action
  const handleStartExam = async () => {
    try {
      setLobbyTokenError(null);
      let effectiveToken = lobbyToken.trim().toUpperCase();
      let effectiveCardPass = lobbyPasswordKartu.trim().toUpperCase();
      if (typeof window !== "undefined") {
        try {
          if (!effectiveToken) {
            effectiveToken = (sessionStorage.getItem(tokenStorageKey) || "").trim().toUpperCase();
          }
          if (!effectiveCardPass) {
            effectiveCardPass = (sessionStorage.getItem(cardPassStorageKey) || "").trim().toUpperCase();
          }
        } catch {}
      }

      if (requiresToken && !initialSession && !effectiveToken) {
        setLobbyTokenError("Masukkan token ujian dari Guru / Admin Sekolah terlebih dahulu.");
        return;
      }

      if (isUjianResmi && !initialSession && !effectiveCardPass) {
        setLobbyTokenError("Masukkan Password Kartu Ujian pribadi Anda terlebih dahulu.");
        return;
      }

      setIsStartingExam(true);
      const res = await fetch("/api/siswa/ujian/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ujianId: ujian.id,
          token: effectiveToken || undefined,
          passwordKartu: isUjianResmi ? effectiveCardPass || undefined : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        if (data.isLocked || data.status === "terkunci") {
          setSession((prev) => (prev ? { ...prev, status: "terkunci" } : null));
          alert(data.error || "Sesi ujian resmi Anda terkunci. Hubungi Guru di Dashboard Guru.");
          return;
        }
        setLobbyTokenError(data.error || "Gagal memulai ujian.");
        return;
      }

      if (data.session) {
        setSession(data.session);
        setRemainingSeconds(data.remaining_seconds);
        setIsExamStarted(true);
        if (data.status === "selesai" || data.status === "habis_waktu") {
          setIsCompleted(true);
        }
      }
    } catch (err) {
      console.error("Failed to start exam:", err);
      setLobbyTokenError("Gagal menghubungi server. Coba lagi.");
    } finally {
      setIsStartingExam(false);
    }
  };

  // Auto-start when arriving with ?start=true from token verification
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("start") === "true" && !isExamStarted && !isCompleted && !isStartingExam) {
        handleStartExam();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      }
    }
  }, []);

  // Save Draft Action
  const saveDraftAnswers = async () => {
    if (!session?.id || isCompleted) return;

    try {
      setIsAutoSaving(true);
      const answersPayload = Object.entries(answers).map(([soalId, val]) => ({
        soalId,
        opsiId: val.opsiId,
        jawabanEsai: val.jawabanEsai,
      }));

      const res = await fetch("/api/siswa/ujian/save-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sesiId: session.id,
          ujianId: ujian.id,
          answers: answersPayload,
        }),
      });

      const data = await res.json();
      if (data.isExpired) {
        setIsCompleted(true);
        alert("Waktu ujian telah habis. Jawaban Anda telah otomatis tersimpan.");
      } else if (data.success) {
        const now = new Date();
        setLastSavedTime(
          now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        );
      }
    } catch (err) {
      console.error("Failed to save draft:", err);
    } finally {
      setIsAutoSaving(false);
    }
  };

  // Select Option
  const handleSelectOption = (soalId: string, opsiId: string) => {
    if (isCompleted) return;
    setAnswers((prev) => ({
      ...prev,
      [soalId]: {
        ...prev[soalId],
        opsiId,
      },
    }));
  };

  // Essay Input
  const handleEssayChange = (soalId: string, jawabanEsai: string) => {
    if (isCompleted) return;
    setAnswers((prev) => ({
      ...prev,
      [soalId]: {
        ...prev[soalId],
        jawabanEsai,
      },
    }));
  };

  // Toggle Flag
  const toggleFlagQuestion = (soalId: string) => {
    setFlaggedQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(soalId)) {
        next.delete(soalId);
      } else {
        next.add(soalId);
      }
      return next;
    });
  };

  // Submit Final Exam
  const handleSubmitExam = async () => {
    if (!session?.id || isSubmitting) return;

    try {
      setIsSubmitting(true);
      const answersPayload = Object.entries(answers).map(([soalId, val]) => ({
        soalId,
        opsiId: val.opsiId,
        jawabanEsai: val.jawabanEsai,
      }));

      const res = await fetch("/api/siswa/ujian/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sesiId: session.id,
          ujianId: ujian.id,
          answers: answersPayload,
        }),
      });

      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.evaluations) && !data.isUjianResmi) {
          setAnswers((prev) => {
            const updated = { ...prev };
            data.evaluations.forEach((ev: any) => {
              updated[ev.soalId] = {
                ...(updated[ev.soalId] || {}),
                isBenar: ev.isBenar,
                skorDiperoleh: ev.skorDiperoleh,
                koreksiAi: ev.koreksiAi,
              };
            });
            return updated;
          });
        }
        if (Array.isArray(data.studentPreview)) {
          setSubmittedPreview(data.studentPreview);
        }
        setFinalResult({
          nilaiAkhir: data.nilaiAkhir ?? null,
          isPassed: data.isPassed ?? null,
          passingGrade: data.passingGrade,
          totalQuestions: data.totalQuestions || initialQuestions.length,
          correctCount: data.correctCount ?? null,
          partialCount: data.partialCount ?? null,
          wrongCount: data.wrongCount ?? null,
          bonusPoin: data.bonusPoin || 0,
          tampilkanNilai:
            typeof data.tampilkanNilai === "boolean"
              ? data.tampilkanNilai
              : !isUjianResmi || ujian.tampilkan_nilai !== false,
        });
        setIsCompleted(true);
        setIsConfirmModalOpen(false);
      } else {
        alert(data.error || "Gagal mengumpulkan ujian.");
      }
    } catch (err: any) {
      alert("Terjadi kesalahan saat mengumpulkan ujian.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Auto Submit on Timeout
  const handleAutoSubmitOnTimeout = async () => {
    if (!session?.id || isCompleted) return;
    await handleSubmitExam();
  };

  // Format Timer mm:ss atau hh:mm:ss
  const formatTime = (totalSeconds: number) => {
    const safeSecs = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(safeSecs / 3600);
    const minutes = Math.floor((safeSecs % 3600) / 60);
    const seconds = safeSecs % 60;
    if (hours > 0) {
      return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
    }
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  };

  // Count answered questions
  const answeredCount = Object.keys(answers).filter((k) => {
    const ans = answers[k];
    return Boolean(ans?.opsiId || (ans?.jawabanEsai && ans.jawabanEsai.trim().length > 0));
  }).length;

  // Lockout view for locked official exams
  if (isUjianResmi && session?.status === "terkunci") {
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-red-200 shadow-xl text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto text-3xl shadow-inner">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-red-50 text-red-600 border border-red-200 text-xs font-black uppercase tracking-wider">
              Ujian Resmi Terkunci
            </span>
            <h2 className="text-xl font-black text-[#0F172A]">
              Sesi Ujian Resmi Terkunci
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Anda terdeteksi keluar dari ruang ujian resmi <strong>&quot;{ujian.judul}&quot;</strong>. Demi menjaga standar pengawasan CBT, Anda tidak dapat melanjutkan pengerjaan sendiri.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              <span>Instruksi untuk Siswa:</span>
            </div>
            <p className="text-amber-800 leading-relaxed">
              Silakan hubungi <strong>Guru Pengawas</strong> di kelas/ruang ujian. Pengawas dapat menghapus nama dan meng-invit kembali Anda melalui <strong>Dashboard Guru (Live Monitor)</strong> untuk membuka kembali akses pengerjaan ujian Anda.
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/ujian"
              className="block w-full py-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
            >
              ← Kembali ke Ruang Ujian
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ==========================================
  // VIEW 1: LOBBY / PRE-EXAM BRIEFING
  // ==========================================
  if (!isExamStarted) {
    return (
      <main className="min-h-screen bg-mesh-gradient text-slate-900 pb-16 flex items-center justify-center p-4">
        <div className="max-w-2xl w-full saas-card rounded-3xl p-6 sm:p-8 bg-white border border-slate-200 shadow-xl space-y-6">
          <Link
            href="/ujian"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Ujian</span>
          </Link>

          <div className="space-y-2 border-b border-slate-100 pb-5">
            <span className="text-[11px] font-extrabold px-3 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 inline-block">
              {ujian.mapel} • {isUjianResmi ? "Ujian Resmi" : "Ulangan"}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
              {ujian.judul}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {(ujian.deskripsi || "").replace(/<!--[\s\S]*?-->/g, "").trim() ||
                "Asesmen kompetensi pembelajaran terstandar."}
            </p>
          </div>

          {/* Exam Rules Card */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Petunjuk & Peraturan Ujian</span>
            </div>
            <ul className="text-xs text-slate-600 space-y-2 leading-relaxed list-disc list-inside">
              <li>
                Durasi waktu pengerjaan: <strong>{ujian.durasi_menit || 60} Menit</strong> (Sesuai pengaturan Guru).
              </li>
              <li>
                Jumlah Soal: <strong>{initialQuestions.length} Butir Soal</strong>.
              </li>
              <li>
                Kriteria Ketuntasan Minimal (KKM): <strong>{ujian.passing_grade || 75} Poin</strong>.
              </li>
              <li>
                Jawaban Anda akan <strong>otomatis tersimpan</strong> secara berkala.
              </li>
              <li>
                Bila waktu habis, lembar jawaban akan <strong>otomatis dikumpulkan</strong> oleh sistem.
              </li>
              <li>
                Sesuai tata tertib asesmen, <strong>nilai akhir serta rincian benar dan salah hanya dapat dilihat oleh Guru</strong> melalui Dashboard Guru.
              </li>
            </ul>
          </div>

          {((requiresToken && !initialSession && !hasStoredToken) ||
            (isUjianResmi && !initialSession && !hasStoredCardPass)) && (
            <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-3">
              {requiresToken && !initialSession && !hasStoredToken && (
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-purple-950 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-purple-600" />
                    <span>Token Akses Ujian (dari Pengawas / Admin Sekolah)</span>
                  </label>
                  <input
                    type="text"
                    value={lobbyToken}
                    onChange={(e) => {
                      setLobbyToken(e.target.value.toUpperCase());
                      setLobbyTokenError(null);
                    }}
                    placeholder="Masukkan token ujian..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-purple-200 text-xs font-mono font-bold uppercase tracking-wider text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              {isUjianResmi && !initialSession && !hasStoredCardPass && (
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-purple-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                    <span>Password Kartu Ujian (Pribadi Siswa)</span>
                  </label>
                  <input
                    type="password"
                    value={lobbyPasswordKartu}
                    onChange={(e) => {
                      setLobbyPasswordKartu(e.target.value.toUpperCase());
                      setLobbyTokenError(null);
                    }}
                    placeholder="Contoh: THK-4821"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-purple-200 text-xs font-mono font-bold uppercase tracking-wider text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}
            </div>
          )}

          {lobbyTokenError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{lobbyTokenError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400" />
              <span>Waktu mulai dihitung saat tombol ditekan.</span>
            </div>

            <button
              onClick={handleStartExam}
              disabled={isStartingExam}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-extrabold text-xs flex items-center justify-center gap-2.5 transition shadow-md cursor-pointer disabled:opacity-50"
            >
              {isStartingExam ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Mempersiapkan Lembar Ujian...</span>
                </>
              ) : (
                <>
                  <PlayCircle className="w-4 h-4 text-amber-400" />
                  <span>Mulai Kerjakan Ujian Sekarang</span>
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ==========================================
  // VIEW 2: EXAM COMPLETED / PREVIEW JAWABAN SISWA (+ NILAI OPSIONAL SESUAI SETTING ADMIN, TANPA PEMBAHASAN)
  // ==========================================
  if (isCompleted) {
    const isUlangan = ujian.tipe === "ulangan" || /ulangan/i.test(ujian.judul || "");
    const examLabel = isUlangan ? "Ulangan Harian" : "Ujian Resmi CBT";
    const canShowScore =
      finalResult?.tampilkanNilai !== undefined
        ? finalResult.tampilkanNilai
        : !isUjianResmi || ujian.tampilkan_nilai !== false;
    const scoreValue =
      canShowScore && finalResult?.nilaiAkhir !== null && finalResult?.nilaiAkhir !== undefined
        ? finalResult.nilaiAkhir
        : canShowScore && session?.nilai_akhir !== null && session?.nilai_akhir !== undefined
        ? Number(session.nilai_akhir)
        : null;
    const passedFlag =
      scoreValue !== null ? scoreValue >= (ujian.passing_grade || 75) : null;

    // Susun Preview Jawaban Saya (dari response submit atau fallback dari initialQuestions + answers)
    const previewList =
      submittedPreview.length > 0
        ? submittedPreview
        : initialQuestions.map((q, idx) => {
            const ans = answers[q.id];
            const chosenOpt = ans?.opsiId
              ? q.opsi?.find((o) => o.id === ans.opsiId)
              : null;
            const chosenLetterIdx = ans?.opsiId
              ? q.opsi?.findIndex((o) => o.id === ans.opsiId)
              : -1;
            const letterPrefix =
              chosenLetterIdx !== undefined && chosenLetterIdx >= 0
                ? `${String.fromCharCode(65 + chosenLetterIdx)}. `
                : "";
            const jawabanText = chosenOpt
              ? `${letterPrefix}${chosenOpt.teks_opsi}`
              : String(ans?.jawabanEsai || "").trim();
            return {
              nomor: idx + 1,
              soalId: q.id,
              pertanyaan: q.pertanyaan,
              tipeSoal: q.tipe_soal,
              jawabanSiswa: jawabanText,
              opsiDipilihId: ans?.opsiId || null,
            };
          });

    return (
      <main className="min-h-screen bg-slate-50 text-slate-900 pb-24 font-sans overflow-x-hidden">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs relative">
          <div className="absolute left-3.5 sm:left-4 md:left-6 top-1/2 -translate-y-1/2 z-10">
            <Link
              href="/dashboard"
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition flex items-center gap-1.5 cursor-pointer border border-slate-200 shadow-2xs"
              title="Kembali ke Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden min-[1360px]:inline">Dashboard</span>
            </Link>
          </div>

          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 pl-11 sm:pl-12 min-[1150px]:pl-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                    {ujian.mapel}
                  </span>
                  <span className="text-xs font-bold text-slate-400">{examLabel} • CBT Sekolah</span>
                </div>
                <h1 className="text-sm sm:text-base font-black text-[#0F172A] line-clamp-1">
                  Bukti Pengumpulan: {ujian.judul}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/ujian"
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Daftar Ujian</span>
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-black transition shadow-xs"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>Beranda Siswa</span>
              </Link>
            </div>
          </div>
        </header>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
          {/* Lockout Notice Banner */}
          <div className="p-5 rounded-3xl bg-[#0F172A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg border border-slate-800">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 shadow-xs font-black">
                <CheckCircle2 className="w-5 h-5 text-white" />
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-black text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                  <span>Status: {examLabel} Telah Dikumpulkan & Terkunci</span>
                </div>
                <p className="text-xs text-slate-300 font-medium leading-relaxed">
                  Lembar jawaban Anda telah tersimpan aman di sistem database sekolah. Di bawah ini adalah rekap jawaban yang telah Anda kirimkan.
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2 self-end sm:self-center">
              <span className="px-3.5 py-1.5 rounded-xl bg-white/10 text-slate-200 text-xs font-bold border border-white/10">
                {previewList.length} Soal • {ujian.durasi_menit || 60} Menit
              </span>
            </div>
          </div>

          {/* Hero Confirmation Card (+ Nilai Langsung bila diaktifkan Admin, TANPA Pembahasan) */}
          <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200 shadow-sm text-center space-y-5">
            {canShowScore && scoreValue !== null ? (
              <div className="space-y-4">
                <div
                  className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto border shadow-2xs ${
                    passedFlag
                      ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                      : "bg-amber-50 border-amber-200 text-amber-600"
                  }`}
                >
                  <Award className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                    Nilai Akhir Ujian Resmi
                  </span>
                  <div className="text-5xl font-black text-[#0F172A] tracking-tight">
                    {scoreValue}
                    <span className="text-lg font-bold text-slate-400"> / 100</span>
                  </div>
                  <div className="pt-1">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold border ${
                        passedFlag
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {passedFlag
                        ? `Tuntas (KKM ${ujian.passing_grade || 75})`
                        : `Di Bawah KKM (${ujian.passing_grade || 75})`}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-500 max-w-lg mx-auto">
                  Ujian resmi tidak menampilkan kunci jawaban maupun pembahasan. Anda dapat meninjau kembali jawaban yang telah Anda pilih di bagian <strong>Preview Jawaban Saya</strong> di bawah ini.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-2xs">
                  <ShieldCheck className="w-8 h-8 text-emerald-600" />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                    Konfirmasi Penyerahan Asesmen
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight">
                    Lembar Jawaban Berhasil Dikumpulkan
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
                    Seluruh butir jawaban untuk <strong className="text-slate-800">&quot;{ujian.judul}&quot;</strong> telah terkirim ke server.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-left flex items-start gap-3 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                    <Lock className="w-4 h-4 text-amber-700" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-amber-950 uppercase tracking-wider">
                      Nilai Menunggu Publikasi Admin Sekolah
                    </h4>
                    <p className="text-xs text-amber-900 leading-relaxed font-medium">
                      Admin Sekolah menonaktifkan tampilan nilai langsung pada ujian ini. Nilai akhir terekam di server dan akan diumumkan secara resmi oleh Admin / Guru pengampu. Ujian resmi tidak menyediakan pembahasan.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Grid Detail Sesi */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-left pt-2">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Status Sesi
                </div>
                <div className="text-sm font-black text-emerald-700 mt-1 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Terkumpul</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Soal Terjawab
                </div>
                <div className="text-sm font-black text-slate-900 mt-1">
                  {previewList.filter((p) => p.jawabanSiswa.trim().length > 0).length}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    / {previewList.length} Soal
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 col-span-2 sm:col-span-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Mode Ujian
                </div>
                <div className="text-sm font-black text-slate-900 mt-1">
                  Pure CBT (Tanpa Pembahasan)
                </div>
              </div>
            </div>
          </div>

          {/* PREVIEW JAWABAN SAYA (TANPA KUNCI JAWABAN & TANPA PEMBAHASAN) */}
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>Preview Jawaban Saya</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rekap lengkap jawaban yang Anda pilih saat mengumpulkan ujian (tanpa kunci jawaban &amp; pembahasan).
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                {previewList.length} Butir Soal
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {previewList.map((item) => {
                const hasAns = item.jawabanSiswa.trim().length > 0;
                return (
                  <div key={item.soalId} className="p-5 sm:p-6 space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {item.nomor}
                      </span>
                      <div className="flex-1 min-w-0 text-sm font-semibold text-slate-800 leading-relaxed">
                        <MarkdownRenderer content={item.pertanyaan} isCompact />
                      </div>
                    </div>

                    <div
                      className={`sm:ml-10 p-3.5 rounded-2xl border text-xs break-words ${
                        hasAns
                          ? "bg-blue-50/70 border-blue-200 text-slate-900"
                          : "bg-slate-50 border-slate-200 text-slate-500 italic"
                      }`}
                    >
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        Jawaban Anda
                      </div>
                      {hasAns ? (
                        <div className="font-bold text-slate-900 text-xs sm:text-sm">
                          <MarkdownRenderer content={item.jawabanSiswa} isCompact />
                        </div>
                      ) : (
                        <span>Tidak dijawab</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Navigation CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/dashboard"
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>Kembali ke Beranda Siswa</span>
            </Link>

            <Link
              href="/ujian"
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-600" />
              <span>Lihat Daftar Ujian Lainnya</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ==========================================
  // VIEW 3: LIVE ACTIVE EXAM ROOM
  // ==========================================
  const getSubjectMeta = (mapel: string) => {
    const m = (mapel || "").toLowerCase();
    if (m.includes("matematika") || m.includes("math")) {
      return {
        tag: "MTK",
        badgeColor: "bg-indigo-600 text-white",
        lightBg: "bg-indigo-50 border-indigo-200 text-indigo-700",
        barColor: "bg-indigo-600",
      };
    }
    if (m.includes("indonesia")) {
      return {
        tag: "IND",
        badgeColor: "bg-emerald-600 text-white",
        lightBg: "bg-emerald-50 border-emerald-200 text-emerald-700",
        barColor: "bg-emerald-600",
      };
    }
    if (m.includes("inggris") || m.includes("english")) {
      return {
        tag: "ENG",
        badgeColor: "bg-sky-600 text-white",
        lightBg: "bg-sky-50 border-sky-200 text-sky-700",
        barColor: "bg-sky-600",
      };
    }
    return {
      tag: "EXAM",
      badgeColor: "bg-slate-900 text-white",
      lightBg: "bg-slate-100 border-slate-200 text-slate-700",
      barColor: "bg-slate-900",
    };
  };

  const subjectMeta = getSubjectMeta(ujian.mapel);

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col selection:bg-indigo-100 selection:text-indigo-900 font-sans overflow-x-hidden">
      {/* Sticky Exam Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-3.5 sm:px-6 py-2.5 sm:py-3 gap-2">
          {/* Left: Brand/Mapel badge + Title */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl ${subjectMeta.badgeColor} flex items-center justify-center font-black text-xs sm:text-sm shrink-0 shadow-xs tracking-wider`}
            >
              {subjectMeta.tag}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xs sm:text-sm font-black text-[#0F172A] truncate max-w-[150px] sm:max-w-xs md:max-w-md">
                  {ujian.judul}
                </h1>
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                  {ujian.mapel}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 hidden sm:flex pt-0.5">
                <span className="font-semibold text-slate-700">
                  Soal {currentIndex + 1} dari {initialQuestions.length}
                </span>
                <span>•</span>
                <span>
                  KKM: <strong className="text-slate-800">{ujian.passing_grade || 75}</strong>
                </span>
                <span>•</span>
                <span className="text-slate-400">CBT Sekolah</span>
              </div>
            </div>
          </div>

          {/* Right: Actions, Sokratik AI & Timer */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Auto save indicator (Tablet / Desktop) */}
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-500 font-semibold px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200/60">
              {isAutoSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                  <span>Menyimpan...</span>
                </>
              ) : lastSavedTime ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-slate-600">Tersimpan {lastSavedTime}</span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="text-slate-600">Auto-Save Aktif</span>
                </>
              )}
            </div>


            {/* Tombol Keluar Ujian Resmi */}
            {isUjianResmi && (
              <button
                type="button"
                onClick={() => setIsExitWarningOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-600 text-xs font-bold transition border border-slate-200 cursor-pointer"
                title="Keluar dari Ruang Ujian Resmi"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            )}

            {/* Fullscreen Toggle Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition border border-slate-200 cursor-pointer"
              title={isFullscreen ? "Keluar Layar Penuh" : "Mode Layar Penuh (Fullscreen)"}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-amber-600" />
                  <span className="hidden md:inline">Normal</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
                  <span className="hidden md:inline">Layar Penuh</span>
                </>
              )}
            </button>

            {/* Countdown Badge */}
            <div
              className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl font-mono text-xs sm:text-sm font-black tracking-wider shadow-inner transition duration-300 border ${
                isTimerWarning
                  ? "bg-rose-600 text-white border-rose-700 animate-pulse"
                  : "bg-[#0F172A] text-amber-400 border-slate-800"
              }`}
            >
              <Clock className={`w-3.5 h-3.5 ${isTimerWarning ? "text-white" : "text-amber-400"}`} />
              <span>{formatTime(remainingSeconds)}</span>
            </div>

            {/* Kumpulkan Ujian Button */}
            <button
              onClick={() => setIsConfirmModalOpen(true)}
              className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center gap-1.5 transition shadow-xs hover:shadow-sm cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kumpulkan Ujian</span>
              <span className="sm:hidden">Kumpul</span>
            </button>
          </div>
        </div>

        {/* Mobile Sub-Bar (< sm screens only): Socratic AI + Nomor Soal + Fullscreen */}
        <div className="sm:hidden flex items-center justify-between px-3.5 py-2 bg-slate-50/95 border-t border-slate-200 text-xs gap-2">
          {/* Quick Palette Trigger */}
          <button
            type="button"
            onClick={() => setIsMobilePaletteOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-extrabold text-slate-800 shadow-2xs text-[11px]"
          >
            <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
            <span>
              Soal {currentIndex + 1}/{initialQuestions.length}
            </span>
          </button>



          {/* Mobile Right Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600"
              title="Fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Exam Content Grid */}
      <div className="flex-1 mx-auto max-w-7xl w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT / CENTER: Question & Answer Workspace (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col space-y-6">
          {currentQuestion ? (
            <div className="rounded-3xl p-6 sm:p-8 bg-white border border-slate-200/90 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.06)] flex-1 flex flex-col justify-between relative overflow-hidden">
              {/* Top Accent Solid Line */}
              <div
                className={`absolute top-0 left-0 right-0 h-1 ${subjectMeta.barColor}`}
              />

              <div className="space-y-6 flex-1 flex flex-col">
                {/* Question Text with Typography & KaTeX rendering */}
                <div className="text-slate-900 text-base sm:text-lg font-semibold leading-relaxed tracking-normal font-sans">
                  <MarkdownRenderer content={currentQuestion.pertanyaan} />
                </div>

                {/* Options Selector / Essay Field */}
                {currentQuestion.tipe_soal === "pilihan_ganda" ? (
                  <div className="space-y-3 pt-2 flex-1">
                    <div className="flex items-center justify-between">
                      <div className="text-[11px] font-black text-slate-400 uppercase tracking-widest">
                        PILIHAN JAWABAN
                      </div>
                      <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
                        Pilih salah satu jawaban yang paling tepat
                      </span>
                    </div>

                    <div className="space-y-3">
                      {currentQuestion.opsi?.map((opsi, optIdx) => {
                        const letter = String.fromCharCode(65 + optIdx);
                        const isSelected = answers[currentQuestion.id]?.opsiId === opsi.id;

                        return (
                          <button
                            key={opsi.id}
                            onClick={() => handleSelectOption(currentQuestion.id, opsi.id)}
                            className={`group w-full text-left p-4 sm:p-4.5 rounded-2xl border transition-all duration-150 flex items-start gap-4 cursor-pointer relative ${
                              isSelected
                                ? "bg-indigo-50/80 border-2 border-indigo-600 shadow-sm shadow-indigo-100 ring-2 ring-indigo-500/20"
                                : "bg-white hover:bg-slate-50/80 border-slate-200/90 hover:border-indigo-300 shadow-2xs hover:shadow-xs"
                            }`}
                          >
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 transition-all ${
                                isSelected
                                  ? "bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-600 ring-offset-1"
                                  : "bg-slate-100 border border-slate-200/80 text-slate-700 group-hover:bg-indigo-50 group-hover:text-indigo-700 group-hover:border-indigo-200"
                              }`}
                            >
                              {letter}
                            </div>
                            <div
                              className={`text-sm sm:text-base leading-snug flex-1 pt-0.5 ${
                                isSelected ? "text-indigo-950 font-bold" : "text-slate-800 font-medium"
                              }`}
                            >
                              <MarkdownRenderer content={opsi.teks_opsi} isCompact />
                            </div>
                            {isSelected && (
                              <div className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs ml-auto self-center animate-in zoom-in-50 duration-150">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 pt-2 flex-1">
                    {currentQuestion.tipe_soal === "isian_singkat" ? (
                      <div className="space-y-2">
                        <label className="text-xs font-extrabold text-amber-600 uppercase tracking-wider">
                          Jawaban Singkat (Kata / Angka):
                        </label>
                        <input
                          type="text"
                          value={answers[currentQuestion.id]?.jawabanEsai || ""}
                          onChange={(e) => handleEssayChange(currentQuestion.id, e.target.value)}
                          placeholder="Ketikkan jawaban singkat Anda di sini..."
                          className="w-full p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition"
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="text-xs font-extrabold text-purple-600 uppercase tracking-wider">
                          Jawaban Panjang (Esai) / Langkah Pengerjaan:
                        </label>
                        <textarea
                          rows={6}
                          value={answers[currentQuestion.id]?.jawabanEsai || ""}
                          onChange={(e) => handleEssayChange(currentQuestion.id, e.target.value)}
                          placeholder="Tuliskan jawaban lengkap dan langkah penyelesaian Anda di sini..."
                          className="w-full p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Navigation Bar (Prev / Next) */}
              <div className="flex flex-wrap items-center justify-between border-t border-slate-100 pt-4 sm:pt-5 gap-2 sm:gap-3 mt-6">
                <button
                  onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                  disabled={currentIndex === 0}
                  className="px-3.5 sm:px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 shadow-2xs"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Soal Sebelumnya</span>
                  <span className="sm:hidden">Sebelumnya</span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 ml-auto">
                  {/* Tandai Ragu Button */}
                  <button
                    type="button"
                    onClick={() => toggleFlagQuestion(currentQuestion.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 sm:px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                      flaggedQuestions.has(currentQuestion.id)
                        ? "bg-amber-100 text-amber-900 border border-amber-300 font-extrabold shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 border border-slate-200"
                    }`}
                    title="Tandai ragu untuk ditinjau nanti"
                  >
                    <Flag
                      className={`w-3.5 h-3.5 ${
                        flaggedQuestions.has(currentQuestion.id)
                          ? "text-amber-700 fill-amber-500"
                          : "text-slate-400"
                      }`}
                    />
                    <span className="hidden sm:inline">
                      {flaggedQuestions.has(currentQuestion.id) ? "Ditandai Ragu" : "Tandai Ragu"}
                    </span>
                  </button>

                  <button
                    onClick={saveDraftAnswers}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                    title="Simpan Jawaban Draft"
                  >
                    <Save className="w-3.5 h-3.5 text-slate-500" />
                    <span className="hidden sm:inline">Simpan Draft</span>
                  </button>

                  {currentIndex < initialQuestions.length - 1 ? (
                    <button
                      onClick={() =>
                        setCurrentIndex((prev) => Math.min(initialQuestions.length - 1, prev + 1))
                      }
                      className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-extrabold text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer shrink-0"
                    >
                      <span className="hidden sm:inline">Soal Berikutnya</span>
                      <span className="sm:hidden">Berikutnya</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsConfirmModalOpen(true)}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer shrink-0"
                    >
                      <span className="hidden sm:inline">Selesai & Kumpulkan</span>
                      <span className="sm:hidden">Selesai</span>
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl p-12 text-center bg-white border border-slate-200">
              <p className="text-xs text-slate-500">Soal tidak ditemukan.</p>
            </div>
          )}
        </div>

        {/* RIGHT: Question Palette Navigation & Sokratik AI (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col space-y-6">
          <div className="rounded-3xl p-5 sm:p-6 bg-white border border-slate-200/90 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.06)] space-y-5 shrink-0">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-[#0F172A] uppercase tracking-wider flex items-center gap-1.5">
                <span>Navigasi Nomor Soal</span>
              </h3>
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {answeredCount}/{initialQuestions.length} Terjawab
              </span>
            </div>

            {/* Color Legend */}
            <div className="grid grid-cols-3 gap-2 text-[10px] font-bold text-slate-600 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-indigo-600" />
                <span>Dijawab</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-amber-400" />
                <span>Ragu-ragu</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-slate-200" />
                <span>Belum</span>
              </div>
            </div>

            {/* Grid Palette */}
            <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 pt-1">
              {initialQuestions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const ans = answers[q.id];
                const isAnswered = Boolean(
                  ans?.opsiId || (ans?.jawabanEsai && ans.jawabanEsai.trim().length > 0)
                );
                const isFlagged = flaggedQuestions.has(q.id);

                let bgStyle =
                  "bg-slate-100 hover:bg-slate-200/80 text-slate-700 border-slate-200";
                if (isFlagged) {
                  bgStyle = "bg-amber-400 text-slate-950 font-black border-amber-500 shadow-2xs";
                } else if (isAnswered) {
                  bgStyle = "bg-indigo-600 text-white font-black border-indigo-700 shadow-2xs";
                }

                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-xl font-black text-xs flex items-center justify-center relative transition border cursor-pointer ${bgStyle} ${
                      isCurrent
                        ? "ring-2 ring-[#0F172A] ring-offset-2 scale-105 shadow-sm"
                        : "hover:scale-102"
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Summary Progress Bar */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex justify-between text-xs font-bold text-slate-600">
                <span>Kelengkapan Jawaban</span>
                <span className="text-indigo-600 font-extrabold">
                  {Math.round((answeredCount / (initialQuestions.length || 1)) * 100)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden p-0.5 border border-slate-200/60">
                <div
                  className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                  style={{
                    width: `${(answeredCount / (initialQuestions.length || 1)) * 100}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Card Bantuan Sokratik — hanya tersedia untuk latihan/ulangan, TIDAK tampil saat Ujian Resmi CBT */}
          {!isUjianResmi && (
          <div
            id="sokratik-card"
            className="rounded-3xl p-5 sm:p-6 bg-amber-50/40 border border-amber-200/90 shadow-sm flex-1 flex flex-col justify-between space-y-4 transition-all duration-200"
          >
            {!isSocraticDrawerOpen ? (
              <div className="flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-xs font-black">
                        <Sparkles className="w-4 h-4 text-slate-900" />
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-[#0F172A] uppercase tracking-wider">
                          Bantuan Sokratik AI
                        </h4>
                        <span className="text-[11px] text-amber-800 font-extrabold block">
                          Panduan Berpikir Mandiri
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                      Tutor AI
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                    Buntu menyelesaikan butir soal ini? Dapatkan bimbingan penalaran mandiri dan pemantik konsep untuk membantu analisismu.
                  </p>
                </div>

                <div className="space-y-3 pt-2 mt-auto">
                  <button
                    type="button"
                    onClick={() => setIsSocraticDrawerOpen(true)}
                    className="w-full py-3.5 px-4 rounded-2xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition shadow-sm hover:shadow-md cursor-pointer group"
                  >
                    <Sparkles className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
                    <span>Buka Bantuan Sokratik</span>
                  </button>

                  {/* Quick Preset Buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSocraticDrawerOpen(true);
                        handleSendSocratic("Beri saya petunjuk konsep inti untuk soal ini");
                      }}
                      className="p-2.5 rounded-xl bg-white hover:bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950 transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <span>💡</span>
                      <span className="truncate">Petunjuk Konsep</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSocraticDrawerOpen(true);
                        handleSendSocratic("Bagaimana langkah awal menganalisis soal ini?");
                      }}
                      className="p-2.5 rounded-xl bg-white hover:bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950 transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <span>🔍</span>
                      <span className="truncate">Langkah Awal</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between space-y-3.5">
                {/* Header saat Chat Terbuka - Thinksy AI Theme */}
                <div className="bg-[#193446] text-white p-3.5 rounded-2xl flex items-center justify-between shadow-sm shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-white/10 p-1 flex items-center justify-center shrink-0 border border-white/15 shadow-inner">
                      <img src="/logo.png" alt="thinksy AI" className="w-full h-full object-contain drop-shadow-xs" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-[#E9C77B] flex items-center gap-1 tracking-tight">
                        <Sparkles className="w-3 h-3 text-[#E9C77B] animate-spin" style={{ animationDuration: "3s" }} />
                        thinksy AI <span className="text-[10px] text-amber-200 font-bold ml-1 px-1.5 py-0.2 rounded-md bg-amber-500/30 border border-amber-400/40">KUIS</span>
                      </h4>
                      <p className="text-[10px] text-slate-300 font-medium">Bimbingan Sokratik Kuis • Anti-Kunci Jawaban</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition-all ${
                        quizTokensLeft <= 1
                          ? "bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse"
                          : "bg-amber-500/20 text-amber-300 border-amber-500/30"
                      }`}
                      title="Kuota token AI dibatasi selama kuis berlangsung"
                    >
                      Kuota Kuis: {quizTokensLeft}/{maxQuizTokens}
                    </span>

                    <button
                      type="button"
                      onClick={() => setIsSocraticDrawerOpen(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer text-xs"
                      title="Tutup Chat Sokratik"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Messages scroll box */}
                <div className="flex-1 min-h-[300px] max-h-[480px] overflow-y-auto space-y-3 p-4 rounded-2xl bg-white/95 border border-slate-200/90 text-xs sm:text-sm shadow-inner custom-scrollbar">
                  {/* Default Welcome */}
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 shadow-xs">
                      <img src="/logo.png" alt="AI" className="w-full h-full object-contain" />
                    </div>
                    <div className="flex-1 p-3 rounded-2xl rounded-tl-xs bg-white border border-slate-200/90 text-slate-800 text-xs leading-relaxed max-w-[94%] shadow-2xs">
                      Halo! Tanyakan bagian konsep atau langkah yang membuatmu bingung. Ingat, kuota token kuis dibatasi (maksimal {maxQuizTokens} pertanyaan) agar kemampuan berpikirmu terasah optimal! ✨
                    </div>
                  </div>

                  {/* Token Exhausted Notice */}
                  {quizTokensLeft <= 0 && (
                    <div className="p-3 rounded-2xl bg-amber-50/90 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2 shadow-2xs">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Batas Bantuan AI Kuis Tercapai</p>
                        <p className="text-[11px] text-amber-700 mt-0.5">
                          Kamu telah menggunakan semua kesempatan bantuan AI pada kuis ini (0 tersisa). Kerjakan sisa soal secara mandiri dengan kemampuan terbaikmu! Kamu pasti bisa! 💪
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Question Chat History */}
                  {(socraticChat[currentQuestion?.id || ""] || []).map((msg, i) => (
                    <div
                      key={i}
                      className={`flex items-start gap-2.5 ${
                        msg.sender === "user" ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5 shadow-xs ${
                          msg.sender === "user"
                            ? "bg-[#193446] text-[#E9C77B]"
                            : "bg-white border border-slate-200 p-0.5"
                        }`}
                      >
                        {msg.sender === "user" ? (
                          <User className="w-3.5 h-3.5" />
                        ) : (
                          <img src="/logo.png" alt="AI" className="w-full h-full object-contain" />
                        )}
                      </div>
                      <div
                        className={`flex-1 p-3 rounded-2xl text-xs leading-relaxed max-w-[94%] ${
                          msg.sender === "user"
                            ? "rounded-tr-xs bg-[#193446] text-white shadow-2xs font-medium [&_*]:!text-white"
                            : "rounded-tl-xs bg-white border border-slate-200/90 text-slate-800 shadow-2xs"
                        }`}
                      >
                        {msg.sender === "user" ? (
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        ) : (
                          <MarkdownRenderer content={msg.text} isCompact />
                        )}
                      </div>
                    </div>
                  ))}

                  {isAskingSocratic && (
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-xl bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0">
                        <img src="/logo.png" alt="AI" className="w-full h-full object-contain" />
                      </div>
                      <div className="p-3 rounded-2xl rounded-tl-xs bg-white border border-slate-200 text-slate-500 text-xs flex items-center gap-2 shadow-2xs">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#193446]" />
                        <span>thinksy AI sedang menalar petunjuk soal...</span>
                      </div>
                    </div>
                  )}
                  <div ref={socraticChatEndRef} />
                </div>

                {/* Quick Preset Action Chips */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5 custom-scrollbar shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSendSocratic("Beri saya petunjuk konsep inti untuk soal ini")}
                    disabled={isAskingSocratic || quizTokensLeft <= 0}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#193446]/40 text-slate-800 text-xs font-semibold shrink-0 transition shadow-2xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    💡 Petunjuk Konsep
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendSocratic("Bagaimana langkah awal menganalisis soal ini?")}
                    disabled={isAskingSocratic || quizTokensLeft <= 0}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#193446]/40 text-slate-800 text-xs font-semibold shrink-0 transition shadow-2xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    🔍 Langkah Awal
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendSocratic("Jelaskan makna istilah atau kata kunci pada soal ini")}
                    disabled={isAskingSocratic || quizTokensLeft <= 0}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#193446]/40 text-slate-800 text-xs font-semibold shrink-0 transition shadow-2xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    ❓ Kata Kunci
                  </button>
                </div>

                {/* Chat Input Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendSocratic();
                  }}
                  className="flex items-center gap-2 pt-1 shrink-0"
                >
                  <input
                    type="text"
                    value={socraticInput}
                    onChange={(e) => setSocraticInput(e.target.value)}
                    placeholder={
                      quizTokensLeft <= 0
                        ? "Batas token AI kuis habis (0 tersisa)..."
                        : "Tanyakan hal yang belum kamu pahami..."
                    }
                    disabled={isAskingSocratic || quizTokensLeft <= 0}
                    className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#193446] bg-slate-50/50 shadow-2xs transition disabled:bg-slate-100 disabled:cursor-not-allowed text-slate-800 placeholder-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={isAskingSocratic || !socraticInput.trim() || quizTokensLeft <= 0}
                    className="p-2.5 bg-[#193446] hover:bg-[#132836] text-[#E9C77B] disabled:opacity-40 rounded-xl transition cursor-pointer shadow-xs shrink-0 font-bold"
                    title="Kirim Pertanyaan"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {/* Mobile Question Palette Modal (Quick Navigation on HP / Tablet) */}
      {isMobilePaletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsMobilePaletteOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom-5 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-[#0F172A]">Navigasi Nomor Soal</span>
                <span className="text-xs text-slate-500 font-bold">({answeredCount}/{initialQuestions.length} Terjawab)</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobilePaletteOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Color Legend */}
            <div className="grid grid-cols-3 gap-2 text-[10px] font-bold text-slate-600 pt-1">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-blue-600" />
                <span>Dijawab</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-amber-400" />
                <span>Ragu-ragu</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-slate-200" />
                <span>Belum</span>
              </div>
            </div>

            {/* Grid Palette */}
            <div className="grid grid-cols-5 gap-2.5 pt-2">
              {initialQuestions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const ans = answers[q.id];
                const isAnswered = Boolean(
                  ans?.opsiId || (ans?.jawabanEsai && ans.jawabanEsai.trim().length > 0)
                );
                const isFlagged = flaggedQuestions.has(q.id);

                let bgStyle = "bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200";
                if (isFlagged) {
                  bgStyle = "bg-amber-400 text-slate-950 font-black border-amber-500 shadow-xs";
                } else if (isAnswered) {
                  bgStyle = "bg-blue-600 text-white font-black border-blue-700 shadow-xs";
                }

                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      setCurrentIndex(idx);
                      setIsMobilePaletteOpen(false);
                    }}
                    className={`h-11 rounded-xl font-bold text-sm flex items-center justify-center relative transition border cursor-pointer ${bgStyle} ${
                      isCurrent ? "ring-2 ring-slate-900 ring-offset-2 scale-105" : ""
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Submission Modal */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="max-w-md w-full saas-card rounded-3xl p-6 sm:p-7 bg-white border border-slate-200 shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <Send className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">Kumpulkan Lembar Ujian?</h3>
                <p className="text-xs text-slate-500">Pastikan Anda telah memeriksa semua jawaban.</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
              <div className="flex justify-between">
                <span>Total Soal:</span>
                <strong>{initialQuestions.length} Soal</strong>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Sudah Dijawab:</span>
                <strong>{answeredCount} Soal</strong>
              </div>
              <div className="flex justify-between text-rose-700">
                <span>Belum Dijawab:</span>
                <strong>{initialQuestions.length - answeredCount} Soal</strong>
              </div>
              {flaggedQuestions.size > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Ditandai Ragu-ragu:</span>
                  <strong>{flaggedQuestions.size} Soal</strong>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setIsConfirmModalOpen(false)}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                Periksa Kembali
              </button>

              <button
                onClick={handleSubmitExam}
                disabled={isSubmitting}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menilai...</span>
                  </>
                ) : (
                  <span>Ya, Kumpulkan</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Modal Peringatan Keluar Ujian Resmi */}
      {isExitWarningOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-red-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-red-100 border border-red-300 text-red-600 flex items-center justify-center mx-auto text-2xl">
              ⚠️
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="text-base font-black text-slate-900">
                Peringatan: Ujian Akan Terkunci!
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Anda sedang mengerjakan ujian resmi <strong>{ujian.judul}</strong>. Jika Anda keluar dari ruang ujian, sesi pengerjaan Anda akan <strong>OTOMATIS TERKUNCI</strong> dan Anda <strong>TIDAK DAPAT melanjutkan pengerjaan</strong> tanpa izin & reset oleh Guru di Dashboard Guru.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 font-semibold space-y-1">
              <div>• Jawaban yang telah diisi akan tersimpan otomatis.</div>
              <div>• Status ujian menjadi Terkunci (Perlu Reset Guru).</div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isExiting}
                onClick={() => setIsExitWarningOpen(false)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Batal (Lanjut)
              </button>
              <button
                type="button"
                disabled={isExiting}
                onClick={handleConfirmExitAndLock}
                className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                {isExiting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                <span>Ya, Keluar & Kunci</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}
