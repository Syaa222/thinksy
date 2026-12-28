"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Folder,
  FolderPlus,
  KeyRound,
  Upload,
  Link2,
  FileText,
  FileSpreadsheet,
  Presentation,
  Image as ImageIcon,
  File,
  ExternalLink,
  Download,
  Trash2,
  Copy,
  Check,
  ArrowLeft,
  Search,
  Loader2,
  Users,
  X,
  HardDrive,
} from "lucide-react";

interface DonelineFolder {
  id: string;
  nama: string;
  deskripsi: string;
  kode_join: string;
  warna: string;
  pemilik_id: string;
  pemilik_nama: string;
  pemilik_peran: string;
  dibuat_pada: string;
  file_count: number;
  member_count: number;
  is_owner: boolean;
}

interface DonelineFile {
  id: string;
  folder_id: string;
  nama_file: string;
  tipe_item: "upload" | "google_link";
  kategori: string;
  file_url: string;
  ukuran_bytes: number;
  pengupload_id: string;
  pengupload_nama: string;
  pengupload_peran: string;
  dibuat_pada: string;
}

const FOLDER_COLORS = [
  "#2563EB",
  "#059669",
  "#7C3AED",
  "#D97706",
  "#E11D48",
  "#0F172A",
];

function formatRoleLabel(peran?: string): string {
  const p = String(peran || "").toLowerCase();
  if (p.includes("admin")) return "Admin";
  if (p.includes("guru")) return "Guru";
  return "Siswa";
}

function formatFileSize(bytes?: number): string {
  const b = Number(bytes || 0);
  if (b <= 0) return "Tautan Google";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileBadgeMeta(kategori: string) {
  switch (kategori) {
    case "pdf":
      return { label: "PDF", bg: "bg-rose-50 text-rose-700 border-rose-200", Icon: FileText };
    case "word":
      return { label: "Word", bg: "bg-blue-50 text-blue-700 border-blue-200", Icon: FileText };
    case "excel":
      return { label: "Excel", bg: "bg-emerald-50 text-emerald-700 border-emerald-200", Icon: FileSpreadsheet };
    case "ppt":
      return { label: "PPT", bg: "bg-orange-50 text-orange-700 border-orange-200", Icon: Presentation };
    case "image":
      return { label: "Gambar", bg: "bg-purple-50 text-purple-700 border-purple-200", Icon: ImageIcon };
    case "google_docs":
      return { label: "Google Docs", bg: "bg-blue-50 text-blue-700 border-blue-200", Icon: FileText };
    case "google_sheets":
      return { label: "Google Sheets", bg: "bg-emerald-50 text-emerald-700 border-emerald-200", Icon: FileSpreadsheet };
    case "google_slides":
      return { label: "Google Slides", bg: "bg-amber-50 text-amber-800 border-amber-200", Icon: Presentation };
    case "google_forms":
      return { label: "Google Forms", bg: "bg-purple-50 text-purple-700 border-purple-200", Icon: FileText };
    case "google_drive":
      return { label: "Google Drive", bg: "bg-sky-50 text-sky-700 border-sky-200", Icon: HardDrive };
    default:
      return { label: "File", bg: "bg-slate-100 text-slate-700 border-slate-200", Icon: File };
  }
}

export default function DonelineDriveView() {
  const [folders, setFolders] = useState<DonelineFolder[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [currentUserRole, setCurrentUserRole] = useState<string>("siswa");
  const [loadingFolders, setLoadingFolders] = useState(true);

  const [activeFolder, setActiveFolder] = useState<DonelineFolder | null>(null);
  const [files, setFiles] = useState<DonelineFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderDesc, setNewFolderDesc] = useState("");
  const [newFolderColor, setNewFolderColor] = useState("#2563EB");
  const [submittingCreate, setSubmittingCreate] = useState(false);

  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [submittingJoin, setSubmittingJoin] = useState(false);

  const [isGoogleLinkOpen, setIsGoogleLinkOpen] = useState(false);
  const [googleTitle, setGoogleTitle] = useState("");
  const [googleUrl, setGoogleUrl] = useState("");
  const [googleProduct, setGoogleProduct] = useState("google_docs");
  const [submittingLink, setSubmittingLink] = useState(false);

  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadFolders = useCallback(async () => {
    setLoadingFolders(true);
    try {
      const res = await fetch("/api/doneline/folders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setFolders(Array.isArray(data.folders) ? data.folders : []);
        if (data.currentUserId) setCurrentUserId(String(data.currentUserId));
        if (data.currentUserRole) setCurrentUserRole(String(data.currentUserRole));
      }
    } catch {
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  const loadFiles = useCallback(async (folderId: string) => {
    setLoadingFiles(true);
    try {
      const res = await fetch(`/api/doneline/files?folderId=${encodeURIComponent(folderId)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setFiles(Array.isArray(data.files) ? data.files : []);
      }
    } catch {
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    if (activeFolder?.id) {
      loadFiles(activeFolder.id);
    }
  }, [activeFolder?.id, loadFiles]);

  const handleCopyCode = (code: string) => {
    try {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      showToast(`Kode folder ${code} disalin!`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {}
  };

  const handleCopyFolderLink = (code: string) => {
    try {
      const base =
        typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}`
          : "";
      const link = `${base}?join=${encodeURIComponent(code)}`;
      navigator.clipboard.writeText(link);
      setCopiedCode(`link-${code}`);
      showToast(`Link folder disalin! Tempel di kolom pencarian atau Gabung Folder untuk masuk.`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {}
  };

  const quickJoinFromInput = async (rawVal: string) => {
    const trimmed = rawVal.trim();
    if (!trimmed) return;
    setSubmittingJoin(true);
    try {
      const res = await fetch("/api/doneline/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", kodeJoin: trimmed }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSearchQuery("");
        setIsJoinOpen(false);
        setJoinCodeInput("");
        showToast(data.message || "Berhasil bergabung ke folder!");
        loadFolders();
        if (data.folder) {
          setActiveFolder({ ...data.folder, file_count: 0, member_count: 1, is_owner: false });
        }
      } else {
        showToast(data.error || "Folder tidak ditemukan.");
      }
    } finally {
      setSubmittingJoin(false);
    }
  };

  // Auto-join jika membuka halaman lewat link ?join=DLxxxx
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get("join");
    if (joinParam && joinParam.trim()) {
      quickJoinFromInput(joinParam.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setSubmittingCreate(true);
    try {
      const res = await fetch("/api/doneline/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          nama: newFolderName.trim(),
          deskripsi: newFolderDesc.trim(),
          warna: newFolderColor,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsCreateOpen(false);
        setNewFolderName("");
        setNewFolderDesc("");
        showToast(data.message || "Folder berhasil dibuat!");
        loadFolders();
      } else {
        showToast(data.error || "Gagal membuat folder.");
      }
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleJoinFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setSubmittingJoin(true);
    try {
      const res = await fetch("/api/doneline/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "join",
          kodeJoin: joinCodeInput.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsJoinOpen(false);
        setJoinCodeInput("");
        showToast(data.message || "Berhasil bergabung ke folder!");
        loadFolders();
      } else {
        showToast(data.error || "Kode folder tidak ditemukan.");
      }
    } finally {
      setSubmittingJoin(false);
    }
  };

  const handleDeleteOrLeaveFolder = async (folder: DonelineFolder) => {
    const isAdmin = currentUserRole.toLowerCase().includes("admin");
    const isDelete = folder.is_owner || isAdmin;
    const msg = isDelete
      ? `Hapus permanen folder "${folder.nama}" beserta semua file di dalamnya?`
      : `Keluar dari folder "${folder.nama}"?`;
    if (!window.confirm(msg)) return;

    const res = await fetch(`/api/doneline/folders?folderId=${encodeURIComponent(folder.id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok && data.success) {
      if (activeFolder?.id === folder.id) setActiveFolder(null);
      showToast(data.message || "Berhasil.");
      loadFolders();
    } else {
      showToast(data.error || "Gagal memproses.");
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeFolder) return;
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("folderId", activeFolder.id);
      fd.append("file", file);
      const res = await fetch("/api/doneline/files", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || "File berhasil diupload!");
        loadFiles(activeFolder.id);
        loadFolders();
      } else {
        showToast(data.error || "Gagal mengupload file.");
      }
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAddGoogleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFolder || !googleTitle.trim() || !googleUrl.trim()) return;
    setSubmittingLink(true);
    try {
      const res = await fetch("/api/doneline/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folderId: activeFolder.id,
          namaFile: googleTitle.trim(),
          url: googleUrl.trim(),
          kategori: googleProduct,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsGoogleLinkOpen(false);
        setGoogleTitle("");
        setGoogleUrl("");
        showToast(data.message || "Tautan Google berhasil ditambahkan!");
        loadFiles(activeFolder.id);
        loadFolders();
      } else {
        showToast(data.error || "Gagal menyimpan tautan.");
      }
    } finally {
      setSubmittingLink(false);
    }
  };

  const handleDeleteFile = async (item: DonelineFile) => {
    if (!window.confirm(`Hapus "${item.nama_file}"?`)) return;
    const res = await fetch(`/api/doneline/files?fileId=${encodeURIComponent(item.id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast(data.message || "File dihapus.");
      if (activeFolder) loadFiles(activeFolder.id);
      loadFolders();
    } else {
      showToast(data.error || "Gagal menghapus file.");
    }
  };

  const filteredFolders = folders.filter((f) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      f.nama.toLowerCase().includes(q) ||
      f.kode_join.toLowerCase().includes(q) ||
      f.pemilik_nama.toLowerCase().includes(q)
    );
  });

  const filteredFiles = files.filter((f) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      f.nama_file.toLowerCase().includes(q) ||
      f.pengupload_nama.toLowerCase().includes(q) ||
      f.kategori.toLowerCase().includes(q)
    );
  });

  const isAdmin = currentUserRole.toLowerCase().includes("admin");

  return (
    <div className="space-y-5 w-full">
      {/* HEADER BAR DONELINE (GAYA GOOGLE DRIVE RINGKAS) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {activeFolder ? (
            <button
              type="button"
              onClick={() => {
                setActiveFolder(null);
                setSearchQuery("");
              }}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0"
              title="Kembali ke semua folder"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <HardDrive className="w-5 h-5" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                {activeFolder ? activeFolder.nama : "Doneline — Ruang File"}
              </h1>
              {activeFolder && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleCopyCode(activeFolder.kode_join)}
                    className="px-2.5 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    title="Salin kode folder"
                  >
                    <span>Kode: {activeFolder.kode_join}</span>
                    {copiedCode === activeFolder.kode_join ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyFolderLink(activeFolder.kode_join)}
                    className="px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="Salin link folder untuk dibagikan"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>
                      {copiedCode === `link-${activeFolder.kode_join}` ? "Link Disalin!" : "Salin Link"}
                    </span>
                  </button>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate">
              {activeFolder
                ? activeFolder.deskripsi || `Pemilik: ${activeFolder.pemilik_nama} (${formatRoleLabel(activeFolder.pemilik_peran)})`
                : "Penyimpanan bersama PDF, Word, Excel, PPT & produk Google (Docs, Sheets, Slides, Forms)."}
            </p>
          </div>
        </div>

        {/* Search + Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !activeFolder &&
                    (/(?:join=|https?:\/\/|\bDL[A-Z0-9]{4,8}\b)/i.test(searchQuery))
                  ) {
                    e.preventDefault();
                    quickJoinFromInput(searchQuery);
                  }
                }}
                placeholder={activeFolder ? "Cari file..." : "Cari folder / paste link folder..."}
                className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 w-52 sm:w-64"
              />
            </div>
            {!activeFolder &&
              /(?:join=|https?:\/\/|\bDL[A-Z0-9]{4,8}\b)/i.test(searchQuery) && (
                <button
                  type="button"
                  disabled={submittingJoin}
                  onClick={() => quickJoinFromInput(searchQuery)}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {submittingJoin ? "..." : "Gabung"}
                </button>
              )}
          </div>

          {!activeFolder ? (
            <>
              <button
                type="button"
                onClick={() => setIsJoinOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                <span>Gabung Folder</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Buat Folder</span>
              </button>
            </>
          ) : (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
                onChange={handleUploadFile}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingFile}
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {uploadingFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploadingFile ? "Mengupload..." : "Upload File"}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsGoogleLinkOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>+ Produk Google</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ================================================================== */}
      {/* VIEW 1: DAFTAR FOLDER                                              */}
      {/* ================================================================== */}
      {!activeFolder && (
        <>
          {loadingFolders ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
              <p className="text-xs font-semibold text-slate-500 mt-2">Memuat folder Doneline...</p>
            </div>
          ) : filteredFolders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
              <Folder className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-700">Belum ada folder di Doneline</p>
                <p className="text-xs text-slate-500">
                  Klik <strong>Buat Folder</strong> untuk membuat ruang penyimpanan baru, atau{" "}
                  <strong>Gabung Folder</strong> menggunakan kode dari guru/teman/admin.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredFolders.map((folder) => (
                <div
                  key={folder.id}
                  onClick={() => {
                    setActiveFolder(folder);
                    setSearchQuery("");
                  }}
                  className="bg-white rounded-2xl border border-slate-200/90 hover:border-blue-300 hover:shadow-md p-4 transition cursor-pointer flex flex-col justify-between gap-3 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 shadow-2xs"
                        style={{ backgroundColor: folder.warna || "#2563EB" }}
                      >
                        <Folder className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-700 truncate">
                          {folder.nama}
                        </h3>
                        <p className="text-[11px] text-slate-500 truncate">
                          {folder.pemilik_nama} •{" "}
                          <span className="font-semibold">
                            {formatRoleLabel(folder.pemilik_peran)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteOrLeaveFolder(folder);
                      }}
                      title={folder.is_owner || isAdmin ? "Hapus folder" : "Keluar folder"}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {folder.deskripsi && (
                    <p className="text-xs text-slate-500 line-clamp-2">{folder.deskripsi}</p>
                  )}

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <div className="flex items-center gap-3 font-semibold">
                      <span>{folder.file_count} File</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {folder.member_count}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyCode(folder.kode_join);
                      }}
                      className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{folder.kode_join}</span>
                      {copiedCode === folder.kode_join ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: ISI FILE DI DALAM FOLDER                                   */}
      {/* ================================================================== */}
      {activeFolder && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          {loadingFiles ? (
            <div className="p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
              <p className="text-xs font-semibold text-slate-500 mt-2">Memuat isi folder...</p>
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Upload className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">Folder ini masih kosong</p>
              <p className="text-xs text-slate-500">
                Upload file <strong>PDF, Word, Excel, PowerPoint</strong> atau tambahkan tautan{" "}
                <strong>Google Docs / Sheets / Slides / Forms / Drive</strong> lewat tombol di atas.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredFiles.map((item) => {
                const meta = getFileBadgeMeta(item.kategori);
                const IconComp = meta.Icon;
                const canDelete =
                  isAdmin ||
                  String(item.pengupload_id) === String(currentUserId) ||
                  activeFolder.is_owner;

                return (
                  <div
                    key={item.id}
                    className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.bg}`}
                      >
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {item.nama_file}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.bg}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                          <span>
                            {item.pengupload_nama} ({formatRoleLabel(item.pengupload_peran)})
                          </span>
                          <span>•</span>
                          <span>{formatFileSize(item.ukuran_bytes)}</span>
                          <span>•</span>
                          <span>
                            {new Date(item.dibuat_pada).toLocaleDateString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={item.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-xs font-bold text-[#0B57D0] inline-flex items-center gap-1 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka</span>
                      </a>

                      {item.tipe_item === "upload" && (
                        <a
                          href={item.file_url}
                          download={item.nama_file}
                          className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition"
                          title="Download file"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFile(item)}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Hapus file"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: BUAT FOLDER BARU                                            */}
      {/* ================================================================== */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateFolder}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Buat Folder Baru</h3>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Nama Folder</label>
                <input
                  type="text"
                  required
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Contoh: Modul Matematika XI / Tugas Kelompok"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  Deskripsi (Opsional)
                </label>
                <input
                  type="text"
                  value={newFolderDesc}
                  onChange={(e) => setNewFolderDesc(e.target.value)}
                  placeholder="Keterangan isi folder..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 block">Warna Folder</label>
                <div className="flex items-center gap-2">
                  {FOLDER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewFolderColor(c)}
                      className={`w-7 h-7 rounded-lg cursor-pointer transition ${
                        newFolderColor === c ? "ring-2 ring-offset-2 ring-slate-900 scale-105" : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingCreate}
                className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submittingCreate ? "Membuat..." : "Buat Folder"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: GABUNG FOLDER (JOIN CODE)                                   */}
      {/* ================================================================== */}
      {isJoinOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsJoinOpen(false)}
        >
          <form
            onSubmit={handleJoinFolder}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Gabung Folder Doneline</h3>
              <button
                type="button"
                onClick={() => setIsJoinOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 mb-1 block">
                Masukkan Kode atau Paste Link Folder
              </label>
              <input
                type="text"
                required
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="Contoh: DL8X2K atau https://.../doneline?join=DL8X2K"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsJoinOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingJoin}
                className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submittingJoin ? "Memproses..." : "Gabung"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: TAMBAH TAUTAN PRODUK GOOGLE                                 */}
      {/* ================================================================== */}
      {isGoogleLinkOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsGoogleLinkOpen(false)}
        >
          <form
            onSubmit={handleAddGoogleLink}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Tambah Tautan Produk Google
              </h3>
              <button
                type="button"
                onClick={() => setIsGoogleLinkOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Produk Google</label>
                <select
                  value={googleProduct}
                  onChange={(e) => setGoogleProduct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white cursor-pointer"
                >
                  <option value="google_docs">Google Docs</option>
                  <option value="google_sheets">Google Sheets</option>
                  <option value="google_slides">Google Slides</option>
                  <option value="google_forms">Google Forms</option>
                  <option value="google_drive">Google Drive</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Nama Dokumen</label>
                <input
                  type="text"
                  required
                  value={googleTitle}
                  onChange={(e) => setGoogleTitle(e.target.value)}
                  placeholder="Contoh: Presentasi Bab 1 / Rekap Nilai"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  Link Google (Docs / Sheets / Slides / Drive / Forms)
                </label>
                <input
                  type="url"
                  required
                  value={googleUrl}
                  onChange={(e) => setGoogleUrl(e.target.value)}
                  placeholder="https://docs.google.com/..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsGoogleLinkOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingLink}
                className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-[#0842a0] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submittingLink ? "Menyimpan..." : "Simpan Tautan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold border border-slate-700">
          {toast}
        </div>
      )}
    </div>
  );
}
