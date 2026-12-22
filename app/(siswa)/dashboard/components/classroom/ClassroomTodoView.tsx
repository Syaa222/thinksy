"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ClipboardCheck,
  CheckCircle2,
  Clock,
  Award,
  Layers,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Lock,
} from "lucide-react";
import { DailyMission, UjianItem } from "../../types";
import { useLanguage } from "@/hooks/useLanguage";

export interface LastActivityItem {
  type: "bab" | "quiz";
  id: string;
  judul: string;
  mapel: string;
  link: string;
  updatedAt?: string;
}

interface ClassroomTodoViewProps {
  dailyMissions?: DailyMission[];
  isMissionsLoading?: boolean;
  isClaimingMissionId?: string | null;
  onClaimMission?: (id: string) => void;
  examsData: UjianItem[];
  lastActivity?: LastActivityItem | null;
  enrolledClasses?: any[];
  onOpenJoinClass?: () => void;
  onBackToHome: () => void;
}

export default function ClassroomTodoView({
  examsData,
  lastActivity,
  enrolledClasses = [],
  onOpenJoinClass,
  onBackToHome,
}: ClassroomTodoViewProps) {
  const { t } = useLanguage();
  const [filterTab, setFilterTab] = useState<"assigned" | "missing" | "done">("assigned");
  const hasEnrolledClasses = Array.isArray(enrolledClasses) && enrolledClasses.length > 0;

  const eligibleExams = examsData.filter(
    (e) => e.tipe === "ujian" || hasEnrolledClasses
  );
  const activeExams = eligibleExams.filter(
    (e) => e.status === "dipublikasi" && e.sessionStatus !== "selesai"
  );
  const finishedExams = eligibleExams.filter((e) => e.sessionStatus === "selesai");
  const visibleActivity = hasEnrolledClasses ? lastActivity : null;
  const assignedCount = activeExams.length + (visibleActivity ? 1 : 0);
  const hasAnyContent = hasEnrolledClasses || eligibleExams.length > 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <button
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-bold mb-1.5 transition cursor-pointer"
          >
            <span>{t.backToHome}</span>
          </button>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
            {t.assignmentsAndTasks}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola seluruh penugasan, materi terakhir, dan jadwal asesmen dari mapel yang Anda ikuti.
          </p>
        </div>

        {/* Filter Pills & Shortcut Ruang Ujian */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/ujian"
            className="px-3.5 py-1.5 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 text-xs font-bold transition"
          >
            Buka Ruang Ujian →
          </Link>
          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-full text-xs font-semibold">
          <button
            onClick={() => setFilterTab("assigned")}
            className={`px-4 py-1.5 rounded-full transition cursor-pointer ${
              filterTab === "assigned"
                ? "bg-white text-[#1967D2] shadow-xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.assigned} ({assignedCount})
          </button>
          <button
            onClick={() => setFilterTab("done")}
            className={`px-4 py-1.5 rounded-full transition cursor-pointer ${
              filterTab === "done"
                ? "bg-white text-[#1967D2] shadow-xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.done} ({finishedExams.length})
          </button>
          </div>
        </div>
      </div>

      {/* Content based on tab */}
      {!hasAnyContent ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 sm:p-12 text-center flex flex-col items-center justify-center space-y-4 shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
            <BookOpen className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-slate-800">
              Belum Ada Mapel yang Diikuti
            </h3>
            <p className="text-xs text-slate-500 max-w-md leading-relaxed">
              Daftar tugas, kuis, ulangan, dan ujian hanya muncul setelah Anda bergabung ke mapel menggunakan kode dari guru.
            </p>
          </div>
          {onOpenJoinClass && (
            <button
              type="button"
              onClick={onOpenJoinClass}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              <span>Gabung ke Mapel</span>
            </button>
          )}
        </div>
      ) : filterTab === "assigned" && (
        <div className="space-y-6">
          {/* Section 0: Lanjutkan Pembelajaran Terakhir (Integrasi Bab/Kuis Terakhir) */}
          {visibleActivity && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-600" />
                <span>{t.recentLearning}</span>
              </h2>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-blue-400 transition-all">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs font-bold text-xs">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold text-blue-700 uppercase tracking-wider">
                        {visibleActivity.type === "quiz" ? t.continueQuiz : t.continueLearning}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200/70">
                        {visibleActivity.mapel || "Mapel"}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200/70">
                        {t.inProgress}
                      </span>
                    </div>
                    <div className="text-sm sm:text-base font-black text-[#0F172A]">
                      {visibleActivity.judul}
                    </div>
                  </div>
                </div>
                <Link
                  href={visibleActivity.link || (visibleActivity.id ? `/bab/${visibleActivity.id}` : "/dashboard")}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold transition shadow-xs cursor-pointer hover:scale-105 shrink-0 self-end sm:self-center"
                >
                  <span>{visibleActivity.type === "quiz" ? t.continueQuiz : t.continueLearning}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* Section: Ulangan & Ujian Mendatang */}
          <div className="space-y-3 pt-2">
            <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-600" />
              <span>{t.activeExamsCount} ({activeExams.length})</span>
            </h2>

            {activeExams.length === 0 ? (
              <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                {t.noActiveExams}
              </div>
            ) : (
              <div className="space-y-3">
                {activeExams.map((exam) => {
                  const isUjian = exam.tipe === "ujian" || (!/ulangan|formatif/i.test(exam.judul) && exam.tipe !== "ulangan");
                  const isPerBab = !isUjian && (Boolean((exam as any).bab_id) || /bab\s*\d+/i.test(exam.judul));
                  const isKeseluruhan = !isUjian && !isPerBab;

                  const colorClass = isUjian
                    ? "border-purple-300 bg-purple-50/20 hover:border-purple-500"
                    : isKeseluruhan
                    ? "border-emerald-300 bg-emerald-50/20 hover:border-emerald-500"
                    : "border-blue-300 bg-blue-50/20 hover:border-blue-500";

                  const badgeClass = isUjian
                    ? "bg-purple-100 text-purple-800 border-purple-200"
                    : isKeseluruhan
                    ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                    : "bg-blue-100 text-blue-800 border-blue-200";

                  const badgeText = isUjian
                    ? "Ujian Resmi (PTS/PAS)"
                    : isKeseluruhan
                    ? "Ulangan Keseluruhan Bab (1 - Akhir)"
                    : "Ulangan Per Bab";

                  const btnClass = isUjian
                    ? "bg-purple-600 hover:bg-purple-700"
                    : isKeseluruhan
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-blue-600 hover:bg-blue-700";

                  return (
                    <div
                      key={exam.id}
                      className={`p-4 bg-white rounded-2xl border-2 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${colorClass}`}
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}>
                            {badgeText}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {exam.mapel}
                          </span>
                        </div>
                        <h3 className="font-bold text-sm text-slate-900">{exam.judul}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {exam.durasi_menit} Menit • KKM {exam.passing_grade}
                        </p>
                      </div>

                      <Link
                        href={exam.id ? `/ujian/${exam.id}` : "/ujian"}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-xs transition self-end sm:self-center ${btnClass}`}
                      >
                        <span>{t.enterExamRoom}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Kartu Ujian Dinonaktifkan oleh Guru (Abu-Abu & Tidak Bisa Diakses) */}
            {examsData.some((e) => e.status === "ditutup") && (
              <div className="pt-3 space-y-2">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-slate-400" />
                  <span>Ujian Dinonaktifkan oleh Guru ({examsData.filter((e) => e.status === "ditutup").length})</span>
                </div>
                {examsData.filter((e) => e.status === "ditutup").map((exam) => (
                  <div
                    key={exam.id}
                    className="p-4 bg-slate-100/90 rounded-2xl border-2 border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 opacity-60 grayscale select-none"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 border border-slate-300 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          <span>Dinonaktifkan Guru</span>
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {exam.mapel}
                        </span>
                      </div>
                      <h3 className="font-bold text-sm text-slate-700">{exam.judul}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {exam.durasi_menit} Menit • KKM {exam.passing_grade}
                      </p>
                    </div>

                    <button
                      disabled
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold cursor-not-allowed self-end sm:self-center"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Tidak Aktif</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {hasEnrolledClasses && filterTab === "done" && (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider">
            {t.completedTasks}
          </h2>

          {finishedExams.length === 0 ? (
            <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
              {t.noCompletedExams}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              {finishedExams.map((e) => (
                <div key={e.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0" />
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-slate-800">{e.judul}</div>
                      <div className="text-[11px] text-slate-400">{e.mapel} • {t.done}</div>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                    {e.score !== undefined && e.score !== null ? `Score: ${e.score}` : t.done}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
