"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import GuruLayout from "@/components/guru/GuruLayout";
import {
  ArrowLeft,
  Sparkles,
  Send,
  Plus,
  Trash2,
  Loader2,
  Check,
  AlertCircle,
  BookOpen,
  Layers,
} from "lucide-react";
import { TINGKAT_OPTIONS, tingkatToRoman } from "@/lib/jurusan-kelas-utils";

interface TeacherAssignment {
  mapel: string;
  tingkat: number;
  jurusan_id: string | null;
  jurusan_kode: string;
  jurusan_nama: string;
  source: string;
}

interface JurusanOpt {
  id: string;
  kode: string;
  nama_lengkap: string;
}

interface MaterialOpt {
  id: string;
  judul: string;
  mapel: string;
  deskripsi: string;
  source: string;
}

interface DraftOption {
  teks: string;
  benar: boolean;
  alasanSalah?: string;
}

interface DraftQuestion {
  id: string;
  pertanyaan: string;
  tipeSoal: "pilihan_ganda" | "esai";
  kunciJawaban: string;
  pembahasan: string;
  poin: number;
  opsi: DraftOption[];
}

function GuruKirimSoalUjianContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramTingkat = Number(searchParams?.get("tingkat") || 0);
  const initialTingkatFromUrl: 10 | 11 | 12 | null =
    paramTingkat === 10 || paramTingkat === 11 || paramTingkat === 12
      ? (paramTingkat as 10 | 11 | 12)
      : null;

  const [loadingInit, setLoadingInit] = useState(true);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [assignedTingkats, setAssignedTingkats] = useState<number[]>([]);
  const [hasExplicitAssignments, setHasExplicitAssignments] = useState(false);
  const [teacherMapels, setTeacherMapels] = useState<string[]>([]);
  const [jurusanList, setJurusanList] = useState<JurusanOpt[]>([]);
  const [materials, setMaterials] = useState<MaterialOpt[]>([]);

  // Identitas Paket Soal Terstruktur
  const [mapel, setMapel] = useState("");
  const [tingkat, setTingkat] = useState<10 | 11 | 12>(
    initialTingkatFromUrl || 10
  );
  const [selectedJurusanIds, setSelectedJurusanIds] = useState<string[]>([]);
  const [kategori, setKategori] = useState<"PTS" | "PAS" | "US">("PTS");
  const [judul, setJudul] = useState("");
  const [deskripsi, setDeskripsi] = useState("");

  // Generator AI dari Materi Kelas
  const [selectedMaterialId, setSelectedMaterialId] = useState("");
  const [aiTopik, setAiTopik] = useState("");
  const [aiMateriContext, setAiMateriContext] = useState("");
  const [aiJumlah, setAiJumlah] = useState(5);
  const [aiTipe, setAiTipe] = useState<"pilihan_ganda" | "campuran" | "esai">(
    "pilihan_ganda"
  );
  const [aiDifficulty, setAiDifficulty] = useState<"mudah" | "sedang" | "sulit">(
    "sedang"
  );
  const [generatingAi, setGeneratingAi] = useState(false);

  // Daftar Butir Soal
  const [soalList, setSoalList] = useState<DraftQuestion[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadInit() {
      setLoadingInit(true);
      try {
        const res = await fetch("/api/guru/ujian-submission", {
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok) {
          const assigns: TeacherAssignment[] = Array.isArray(data.assignments)
            ? data.assignments
            : [];
          const aTingkats: number[] = Array.isArray(data.assignedTingkats)
            ? data.assignedTingkats
            : [];
          const hasExplicit = Boolean(data.hasExplicitAssignments);
          const mapels: string[] = Array.isArray(data.teacherMapels)
            ? data.teacherMapels
            : [];
          const jurs: JurusanOpt[] = Array.isArray(data.jurusanList)
            ? data.jurusanList
            : [];
          const mats: MaterialOpt[] = Array.isArray(data.materials)
            ? data.materials
            : [];

          setAssignments(assigns);
          setAssignedTingkats(aTingkats);
          setHasExplicitAssignments(hasExplicit);
          setTeacherMapels(mapels);
          setJurusanList(jurs);
          setMaterials(mats);

          let resolvedTingkat: 10 | 11 | 12 = initialTingkatFromUrl || 10;
          if (hasExplicit && !aTingkats.includes(resolvedTingkat)) {
            resolvedTingkat = (aTingkats[0] || 10) as 10 | 11 | 12;
          }
          setTingkat(resolvedTingkat);

          const assignForTingkat = assigns.find(
            (a) => Number(a.tingkat) === resolvedTingkat
          );
          const initialMapel =
            assignForTingkat?.mapel || mapels[0] || "Matematika";
          setMapel(initialMapel);

          const matchingJurIds = assigns
            .filter(
              (a) =>
                a.mapel.toLowerCase() === initialMapel.toLowerCase() &&
                Number(a.tingkat) === resolvedTingkat &&
                a.jurusan_id
            )
            .map((a) => String(a.jurusan_id));
          if (matchingJurIds.length > 0) {
            setSelectedJurusanIds(Array.from(new Set(matchingJurIds)));
          }
          setJudul(
            `PTS ${initialMapel} Kelas ${tingkatToRoman(resolvedTingkat)}`
          );
        }
      } catch {
      } finally {
        setLoadingInit(false);
      }
    }
    loadInit();
  }, []);

  const selectedJurusanLabels = useMemo(() => {
    return jurusanList
      .filter((j) => selectedJurusanIds.includes(j.id))
      .map((j) => j.kode);
  }, [jurusanList, selectedJurusanIds]);

  const handleSelectMaterial = (matId: string) => {
    setSelectedMaterialId(matId);
    const found = materials.find((m) => m.id === matId);
    if (found) {
      setAiTopik(found.judul);
      setAiMateriContext(found.deskripsi || found.judul);
    }
  };

  const handleGenerateAi = async () => {
    const cleanTopik = aiTopik.trim() || `${mapel} Kelas ${tingkatToRoman(tingkat)}`;
    setGeneratingAi(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/guru/generate-soal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topik: cleanTopik,
          mapel: mapel.trim() || "Umum",
          tingkatKelas: tingkat,
          jurusan: selectedJurusanLabels.join(", "),
          materiContext: aiMateriContext.trim(),
          jumlah: aiJumlah,
          tipeSoal: aiTipe,
          tingkatSoal: aiDifficulty,
          mode: "soal",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal generate soal dengan AI.");

      const rawList = Array.isArray(data.daftarSoal)
        ? data.daftarSoal
        : data.pertanyaan
        ? [data]
        : [];

      if (rawList.length === 0) {
        throw new Error("AI tidak mengembalikan daftar soal. Silakan coba lagi.");
      }

      const mapped: DraftQuestion[] = rawList.map((item: any, idx: number) => {
        const isEssay =
          item.tipeSoal === "esai" || item.tipeSoal === "isian_singkat";
        const opsiArr: DraftOption[] = Array.isArray(item.opsiSoal)
          ? item.opsiSoal.map((o: any) => ({
              teks: String(o.teksOpsi || o.teks || ""),
              benar: Boolean(o.benar),
              alasanSalah: String(o.alasanSalah || ""),
            }))
          : [];
        return {
          id: `ai-${Date.now()}-${idx}`,
          pertanyaan: String(item.pertanyaan || ""),
          tipeSoal: isEssay ? "esai" : "pilihan_ganda",
          kunciJawaban: String(item.kunciJawaban || ""),
          pembahasan: String(item.pembahasan || ""),
          poin: 10,
          opsi:
            !isEssay && opsiArr.length > 0
              ? opsiArr
              : isEssay
              ? []
              : [
                  { teks: "", benar: true },
                  { teks: "", benar: false },
                  { teks: "", benar: false },
                  { teks: "", benar: false },
                ],
        };
      });

      setSoalList((prev) => [...prev, ...mapped]);
      setSuccessMsg(
        `Berhasil generate ${mapped.length} soal dari materi "${cleanTopik}". Anda dapat mengeditnya sebelum dikirim ke Admin Sekolah.`
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal generate soal.");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleAddManualQuestion = (tipe: "pilihan_ganda" | "esai") => {
    const newQ: DraftQuestion = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pertanyaan: "",
      tipeSoal: tipe,
      kunciJawaban: "",
      pembahasan: "",
      poin: 10,
      opsi:
        tipe === "pilihan_ganda"
          ? [
              { teks: "", benar: true },
              { teks: "", benar: false },
              { teks: "", benar: false },
              { teks: "", benar: false },
            ]
          : [],
    };
    setSoalList((prev) => [...prev, newQ]);
  };

  const handleSubmitToAdmin = async () => {
    setErrorMsg(null);
    if (!mapel.trim() || !judul.trim()) {
      setErrorMsg("Mapel dan Judul Paket Soal wajib diisi.");
      return;
    }
    const validQuestions = soalList.filter((q) => q.pertanyaan.trim().length > 0);
    if (validQuestions.length === 0) {
      setErrorMsg(
        "Tambahkan atau generate minimal 1 butir soal sebelum mengirim ke Admin Sekolah."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/guru/ujian-submission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judul: judul.trim(),
          deskripsi: deskripsi.trim(),
          mapel: mapel.trim(),
          kategori,
          tingkat,
          jurusan_ids: selectedJurusanIds,
          jurusan_labels: selectedJurusanLabels,
          sumber_materi: aiTopik.trim() || "Input Manual & Materi Kelas",
          soal_json: validQuestions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim paket soal.");

      router.push("/guru/ujian?tab=kiriman");
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal mengirim soal ke Admin Sekolah.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GuruLayout activeView="ujian">
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Top Navigation */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/guru/ujian"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-blue-700 bg-white px-4 py-2 rounded-xl border border-slate-200 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Kelola CBT</span>
          </Link>

          <button
            type="button"
            onClick={handleSubmitToAdmin}
            disabled={submitting || soalList.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black transition shadow-sm cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Kirim {soalList.length} Soal ke Admin Sekolah</span>
          </button>
        </div>

        {/* Hero Banner */}
        <div className="bg-white rounded-3xl p-6 border border-purple-200/80 shadow-2xs space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-black">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Submit Paket Soal Ujian Resmi ke Admin Sekolah</span>
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900">
            Generate & Kirim Soal Ujian (Kelas X, XI, XII)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium">
            Guru menyusun soal per mapel, tingkat, dan jurusan (otomatis dari
            materi kelas atau manual), lalu mengirimkannya ke{" "}
            <strong>Admin Sekolah</strong> untuk diacak soal & pilihan gandanya
            serta dipublikasi ke siswa.
          </p>
        </div>

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {loadingInit ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
            <Loader2 className="w-7 h-7 text-purple-600 animate-spin mx-auto" />
          </div>
        ) : (
          <>
            {/* SECTION 1: STRUKTUR MAPEL, TINGKAT & JURUSAN */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>1. Struktur Target Soal Ujian</span>
                </h2>
                {assignments.length > 0 && (
                  <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                    {assignments.length} Penugasan dari Admin Sekolah terdeteksi
                  </span>
                )}
              </div>

              {assignments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {assignments.map((a, idx) => (
                    <button
                      key={`${a.mapel}-${a.tingkat}-${a.jurusan_kode}-${idx}`}
                      type="button"
                      onClick={() => {
                        setMapel(a.mapel);
                        setTingkat(
                          ([10, 11, 12].includes(a.tingkat)
                            ? a.tingkat
                            : 10) as 10 | 11 | 12
                        );
                        if (a.jurusan_id) setSelectedJurusanIds([a.jurusan_id]);
                        setJudul(
                          `${kategori} ${a.mapel} Kelas ${tingkatToRoman(a.tingkat)}${
                            a.jurusan_kode ? ` (${a.jurusan_kode})` : ""
                          }`
                        );
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-100 hover:text-blue-900 text-slate-700 text-[11px] font-bold transition cursor-pointer"
                    >
                      Pakai: {a.mapel} • {tingkatToRoman(a.tingkat)}{" "}
                      {a.jurusan_kode || "Semua Jurusan"}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mata Pelajaran *
                  </label>
                  <input
                    type="text"
                    list="teacher-mapel-list"
                    value={mapel}
                    onChange={(e) => setMapel(e.target.value)}
                    placeholder="Mis. Matematika, Coding, TKR..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                  />
                  <datalist id="teacher-mapel-list">
                    {teacherMapels.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Room Tingkat Kelas *
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TINGKAT_OPTIONS.map((tOpt) => {
                      const allowed =
                        !hasExplicitAssignments ||
                        assignedTingkats.includes(tOpt.value);
                      return (
                        <button
                          key={tOpt.value}
                          type="button"
                          disabled={!allowed}
                          title={
                            allowed
                              ? `Pilih Room Kelas ${tOpt.roman}`
                              : `Anda tidak ditugaskan mengajar di Kelas ${tOpt.roman}`
                          }
                          onClick={() => {
                            if (!allowed) return;
                            setTingkat(tOpt.value);
                            setJudul(
                              `${kategori} ${mapel || "Ujian"} Kelas ${tOpt.roman}`
                            );
                          }}
                          className={`py-2 rounded-xl text-xs font-bold border transition ${
                            !allowed
                              ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                              : tingkat === tOpt.value
                              ? "bg-slate-900 text-white border-slate-900 cursor-pointer"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50 cursor-pointer"
                          }`}
                        >
                          {tOpt.roman}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kategori Ujian
                  </label>
                  <select
                    value={kategori}
                    onChange={(e) =>
                      setKategori(e.target.value as "PTS" | "PAS" | "US")
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value="PTS">PTS (Penilaian Tengah Semester)</option>
                    <option value="PAS">PAS (Penilaian Akhir Semester)</option>
                    <option value="US">US (Ujian Sekolah)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Target Jurusan (Kosongkan jika berlaku untuk semua jurusan tingkat{" "}
                  {tingkatToRoman(tingkat)})
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {jurusanList.map((j) => {
                    const active = selectedJurusanIds.includes(j.id);
                    return (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() =>
                          setSelectedJurusanIds((prev) =>
                            active
                              ? prev.filter((id) => id !== j.id)
                              : [...prev, j.id]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1 ${
                          active
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        <span>{j.kode}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Judul Paket Soal *
                  </label>
                  <input
                    type="text"
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    placeholder="Mis. PAS Coding Kelas X RPL"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Catatan untuk Admin Sekolah (Opsional)
                  </label>
                  <input
                    type="text"
                    value={deskripsi}
                    onChange={(e) => setDeskripsi(e.target.value)}
                    placeholder="Mis. Mohon acak soal & opsi, durasi 90 menit"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 2: GENERATE SOAL OTOMATIS DARI MATERI KELAS (AI) */}
            <div className="bg-purple-50/60 rounded-3xl border border-purple-200 p-6 space-y-4">
              <div>
                <h2 className="text-sm font-black text-purple-950 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <span>2. Generate Soal Otomatis dari Materi Kelas (AI)</span>
                </h2>
                <p className="text-xs text-purple-900/75 mt-0.5">
                  Pilih materi dari kelas yang sudah Anda buat di sidebar{" "}
                  <strong>Teaching</strong> atau tempel ringkasan materinya, lalu
                  generate soal secara instan.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ambil dari Materi Kelas Anda
                  </label>
                  <select
                    value={selectedMaterialId}
                    onChange={(e) => handleSelectMaterial(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value="">— Pilih Materi / Bab (Opsional) —</option>
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        [{m.mapel}] {m.judul}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Topik / Bab Ujian
                  </label>
                  <input
                    type="text"
                    value={aiTopik}
                    onChange={(e) => setAiTopik(e.target.value)}
                    placeholder="Mis. Algoritma Dasar & Percabangan"
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-white text-xs font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ringkasan / Isi Materi Referensi (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={aiMateriContext}
                  onChange={(e) => setAiMateriContext(e.target.value)}
                  placeholder="Tempel poin-poin materi dari kelas Anda agar soal yang dibuat AI persis sesuai dengan yang diajarkan..."
                  className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-white text-xs text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Jumlah Soal
                  </label>
                  <select
                    value={aiJumlah}
                    onChange={(e) => setAiJumlah(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value={3}>3 Soal</option>
                    <option value={5}>5 Soal</option>
                    <option value={10}>10 Soal</option>
                    <option value={15}>15 Soal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Jenis Soal
                  </label>
                  <select
                    value={aiTipe}
                    onChange={(e) => setAiTipe(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value="pilihan_ganda">Pilihan Ganda</option>
                    <option value="campuran">Campuran (PG & Esai)</option>
                    <option value="esai">Esai / Uraian</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Kesulitan
                  </label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value="mudah">Mudah</option>
                    <option value="sedang">Sedang</option>
                    <option value="sulit">Sulit / HOTS</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateAi}
                  disabled={generatingAi}
                  className="py-2 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {generatingAi ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{generatingAi ? "Menyusun..." : "Generate AI"}</span>
                </button>
              </div>
            </div>

            {/* SECTION 3: DAFTAR & EDITOR SOAL (HASIL AI + MANUAL) */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>3. Daftar Butir Soal ({soalList.length})</span>
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddManualQuestion("pilihan_ganda")}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Soal Pilihan Ganda</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddManualQuestion("esai")}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Soal Esai</span>
                  </button>
                </div>
              </div>

              {soalList.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500 font-semibold">
                  Belum ada soal. Gunakan tombol <strong>Generate AI</strong> di
                  atas atau tambahkan soal manual menggunakan tombol{" "}
                  <strong>+ Soal Pilihan Ganda / Esai</strong>.
                </div>
              ) : (
                <div className="space-y-4">
                  {soalList.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-700">
                          Soal #{idx + 1} •{" "}
                          {q.tipeSoal === "pilihan_ganda"
                            ? "Pilihan Ganda"
                            : "Esai"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSoalList((prev) =>
                              prev.filter((item) => item.id !== q.id)
                            )
                          }
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Hapus soal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        placeholder="Tulis teks pertanyaan di sini..."
                        value={q.pertanyaan}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSoalList((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, pertanyaan: val }
                                : item
                            )
                          );
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                      />

                      {q.tipeSoal === "pilihan_ganda" ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.opsi.map((opt, oIdx) => (
                            <div
                              key={oIdx}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${
                                opt.benar
                                  ? "bg-emerald-50 border-emerald-300"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`benar-${q.id}`}
                                checked={opt.benar}
                                onChange={() => {
                                  setSoalList((prev) =>
                                    prev.map((item) =>
                                      item.id === q.id
                                        ? {
                                            ...item,
                                            opsi: item.opsi.map((o, oi) => ({
                                              ...o,
                                              benar: oi === oIdx,
                                            })),
                                          }
                                        : item
                                    )
                                  );
                                }}
                                className="accent-emerald-600 cursor-pointer"
                                title="Tandai sebagai jawaban benar"
                              />
                              <span className="text-xs font-black text-slate-500 w-4">
                                {String.fromCharCode(65 + oIdx)}.
                              </span>
                              <input
                                type="text"
                                placeholder={`Teks pilihan ${String.fromCharCode(65 + oIdx)}`}
                                value={opt.teks}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSoalList((prev) =>
                                    prev.map((item) =>
                                      item.id === q.id
                                        ? {
                                            ...item,
                                            opsi: item.opsi.map((o, oi) =>
                                              oi === oIdx
                                                ? { ...o, teks: val }
                                                : o
                                            ),
                                          }
                                        : item
                                    )
                                  );
                                }}
                                className="flex-1 bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <input
                          type="text"
                          placeholder="Kunci jawaban / rubrik penilaian esai..."
                          value={q.kunciJawaban}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSoalList((prev) =>
                              prev.map((item) =>
                                item.id === q.id
                                  ? { ...item, kunciJawaban: val }
                                  : item
                              )
                            );
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Bottom Submit CTA */}
              {soalList.length > 0 && (
                <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleSubmitToAdmin}
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black transition shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      Kirim Paket Soal ({soalList.length} Butir) ke Admin Sekolah
                    </span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </GuruLayout>
  );
}

export default function GuruKirimSoalUjianPage() {
  return (
    <Suspense fallback={null}>
      <GuruKirimSoalUjianContent />
    </Suspense>
  );
}
