"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useTransition,
  Suspense,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AdminTopBar from "@/components/admin/AdminTopBar";
import AdminSidebar, { AdminNavView } from "@/components/admin/AdminSidebar";
import RightPaneLoadingSkeleton from "@/components/layout/RightPaneLoadingSkeleton";

export interface AdminShellProfile {
  id: string;
  nama_lengkap: string;
  email: string;
  foto_url?: string | null;
  peran: string;
  sekolahNama?: string;
}

export interface AdminShellContextValue {
  isInsideShell: true;
  adminProfile: AdminShellProfile;
  activeView: AdminNavView;
  isNavigating: boolean;
  handleSelectView: (view: AdminNavView) => void;
}

const VALID_ADMIN_VIEWS: AdminNavView[] = [
  "dashboard",
  "calendar",
  "data_siswa",
  "data_guru",
  "management_class",
  "management_ruangan",
  "management_ujian",
  "doneline",
  "pengaturan",
];

const AdminShellContext = createContext<AdminShellContextValue | null>(null);

export function useAdminShell() {
  return useContext(AdminShellContext);
}

function resolveAdminViewFromUrl(
  pathname: string,
  searchStr: string
): AdminNavView {
  if (pathname.startsWith("/admin/siswa")) return "data_siswa";
  if (pathname.startsWith("/admin/guru")) return "data_guru";
  if (pathname.startsWith("/admin/kelas")) return "management_class";

  const params = new URLSearchParams(searchStr);
  const rawView = (params.get("view") || params.get("tab") || "").trim();
  if ((VALID_ADMIN_VIEWS as string[]).includes(rawView)) {
    return rawView as AdminNavView;
  }
  return "dashboard";
}

function AdminUrlObserver({
  onUrlResolved,
}: {
  onUrlResolved: (pathname: string, searchStr: string) => void;
}) {
  const pathname = usePathname() || "/admin";
  const searchParams = useSearchParams();
  const searchStr = searchParams ? searchParams.toString() : "";

  useEffect(() => {
    onUrlResolved(pathname, searchStr);
  }, [pathname, searchStr, onUrlResolved]);

  return null;
}

export default function AdminAppShell({
  children,
  adminProfile,
}: {
  children: React.ReactNode;
  adminProfile: AdminShellProfile;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/admin";
  const [isNavigating, startTransition] = useTransition();

  // Persistent Sidebar State:
  // Desktop (>= 1024px) starts OPEN from SSR frame 0 (no close-then-reopen flash!)
  // Mobile (< 1024px) starts CLOSED as an overlay drawer
  const [isDesktopOpen, setIsDesktopOpen] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const handleToggleSidebar = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsMobileOpen((prev) => !prev);
    } else {
      setIsDesktopOpen((prev) => !prev);
    }
  }, []);

  const handleCloseMobile = useCallback(() => {
    setIsMobileOpen(false);
  }, []);

  // SSR-safe initial state (hindari membaca window.location.search saat render awal
  // agar tidak terjadi hydration mismatch yang membuat 2 menu sidebar ikut tersorot biru)
  const [activeView, setActiveView] = useState<AdminNavView>(() =>
    resolveAdminViewFromUrl(pathname, "")
  );
  const [pendingView, setPendingView] = useState<AdminNavView | null>(null);

  useEffect(() => {
    if (!isNavigating) {
      setPendingView(null);
    }
  }, [isNavigating, pathname]);

  const handleUrlResolved = useCallback((curPath: string, searchStr: string) => {
    setActiveView(resolveAdminViewFromUrl(curPath, searchStr));
    setPendingView(null);
  }, []);

  useEffect(() => {
    const syncFromWindow = () => {
      if (typeof window === "undefined") return;
      handleUrlResolved(window.location.pathname, window.location.search);
    };
    window.addEventListener("popstate", syncFromWindow);
    return () => window.removeEventListener("popstate", syncFromWindow);
  }, [handleUrlResolved]);

  const handleSelectView = useCallback(
    (view: AdminNavView) => {
      setIsMobileOpen(false);
      setActiveView(view);

      if (pathname === "/admin") {
        setPendingView(null);
        try {
          const url = new URL(window.location.href);
          url.pathname = "/admin";
          url.search =
            view === "dashboard" ? "" : `?view=${encodeURIComponent(view)}`;
          window.history.pushState(null, "", url.toString());
        } catch {}
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else {
        setPendingView(view);
        const targetHref =
          view === "dashboard"
            ? "/admin"
            : `/admin?view=${encodeURIComponent(view)}`;
        startTransition(() => {
          router.push(targetHref);
        });
      }
    },
    [pathname, router]
  );

  const displayedActiveView = pendingView || activeView;

  const contextValue: AdminShellContextValue = {
    isInsideShell: true,
    adminProfile,
    activeView,
    isNavigating,
    handleSelectView,
  };

  return (
    <AdminShellContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <AdminUrlObserver onUrlResolved={handleUrlResolved} />
      </Suspense>

      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans">
        {/* 1. PERSISTENT ADMIN TOP BAR */}
        <AdminTopBar
          onToggleSidebar={handleToggleSidebar}
          adminName={adminProfile.nama_lengkap}
          adminEmail={adminProfile.email}
          adminPhoto={adminProfile.foto_url}
          adminRoleLabel="Admin Sekolah"
          schoolName={adminProfile.sekolahNama || "SMK Muhammadiyah 1"}
          onLogoClick={() => handleSelectView("dashboard")}
        />

        {/* 2. PERSISTENT SIDEBAR + DYNAMIC RIGHT CONTENT PANE */}
        <div className="flex pt-16 min-h-screen">
          <AdminSidebar
            isDesktopOpen={isDesktopOpen}
            isMobileOpen={isMobileOpen}
            activeView={displayedActiveView}
            onSelectView={handleSelectView}
            onCloseMobile={handleCloseMobile}
          />

          {/* Desktop Spacer synchronized with isDesktopOpen (SSR-safe, 0 CLS) */}
          <div
            className={`${
              isDesktopOpen ? "hidden lg:block" : "hidden"
            } w-68 sm:w-72 shrink-0 pointer-events-none`}
            aria-hidden="true"
          />

          {/* Mobile & Tablet Backdrop Overlay (< 1024px) */}
          {isMobileOpen && (
            <div
              onClick={handleCloseMobile}
              className="fixed inset-0 top-16 bg-black/40 z-20 lg:hidden backdrop-blur-xs transition-opacity cursor-pointer"
              aria-hidden="true"
            />
          )}

          {/* Right Content Pane: ONLY this pane shows loading when switching routes */}
          <main className="flex-1 min-w-0 px-3 sm:px-6 pt-5 pb-20 max-w-7xl mx-auto">
            {isNavigating ? (
              <RightPaneLoadingSkeleton label="Memuat panel admin sekolah..." />
            ) : (
              children
            )}
          </main>
        </div>
      </div>
    </AdminShellContext.Provider>
  );
}
