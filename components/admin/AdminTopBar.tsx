"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Menu, LogOut, Mail, ShieldCheck, Building2 } from "lucide-react";
import LanguageToggle from "@/components/layout/LanguageToggle";
import { logoutAction } from "@/app/(auth)/actions";

interface AdminTopBarProps {
  onToggleSidebar: () => void;
  adminName?: string;
  adminEmail?: string;
  adminPhoto?: string | null;
  adminRoleLabel?: string;
  schoolName?: string;
  onLogoClick?: () => void;
}

export default function AdminTopBar({
  onToggleSidebar,
  adminName = "Admin Sekolah",
  adminEmail = "admin@smkmuh1.sch.id",
  adminPhoto = null,
  adminRoleLabel = "Administrator Sekolah",
  schoolName = "SMK Muhammadiyah 1",
  onLogoClick,
}: AdminTopBarProps) {
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const firstLetter = (adminName || "A").trim().charAt(0).toUpperCase();

  return (
    <header className="fixed top-0 left-0 right-0 z-40 w-full h-16 bg-white border-b border-slate-200/80 px-3 sm:px-5 flex items-center justify-between select-none shadow-2xs">
      {/* LEFT: Hamburger & THINKSY Logo */}
      <div className="flex items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Main menu"
          className="w-10 h-10 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition active:scale-95 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <Link
          href="/admin"
          onClick={(e) => {
            if (onLogoClick) {
              e.preventDefault();
              onLogoClick();
            }
          }}
          className="flex items-center gap-2.5 hover:opacity-90 transition group"
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 relative shrink-0 flex items-center justify-center">
            <img
              src="/logo.png"
              alt="THINKSY Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="text-[20px] font-black text-[#0F172A] tracking-tight font-sans">
            THINKSY
          </span>
          <span className="hidden sm:inline-flex text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#5574EA] border border-blue-200">
            Admin
          </span>
        </Link>
      </div>

      {/* RIGHT: Language Switcher & Profile Avatar */}
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        <LanguageToggle className="mx-1 shrink-0" />

        <div className="relative ml-1" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setIsProfileMenuOpen((prev) => !prev)}
            aria-label="Profil Admin"
            className="w-10 h-10 rounded-full bg-white hover:ring-2 hover:ring-blue-400 text-slate-800 flex items-center justify-center font-semibold text-sm shadow-xs transition active:scale-95 cursor-pointer overflow-hidden border border-slate-200"
          >
            {adminPhoto ? (
              <img
                src={adminPhoto}
                alt={adminName}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="w-full h-full bg-blue-600 text-white flex items-center justify-center font-bold">
                {firstLetter}
              </span>
            )}
          </button>

          {isProfileMenuOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-84 bg-white rounded-3xl shadow-2xl border border-slate-200/90 p-5 z-50 animate-in fade-in zoom-in-95 duration-150 text-slate-900">
              <div className="flex items-center justify-between pb-3">
                <h3 className="text-base font-bold text-slate-800 font-sans tracking-tight">
                  Profil Admin Sekolah
                </h3>
              </div>

              <div className="flex items-start gap-3.5 pt-1">
                <div className="w-16 h-16 rounded-full overflow-hidden bg-blue-50 border-2 border-slate-100 shadow-xs shrink-0 flex items-center justify-center">
                  {adminPhoto ? (
                    <img
                      src={adminPhoto}
                      alt={adminName}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full bg-blue-600 text-white flex items-center justify-center font-bold text-xl">
                      {firstLetter}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {adminName}
                  </div>
                  <div className="text-xs text-slate-500 leading-tight mt-0.5 truncate">
                    {schoolName}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-2 truncate">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{adminEmail}</span>
                  </div>
                </div>
              </div>

              <div className="my-4 border-t border-slate-100" />

              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{adminRoleLabel}</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-slate-700">
                  <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>{schoolName}</span>
                </div>
              </div>

              <div className="my-4 border-t border-slate-100" />

              <button
                type="button"
                onClick={async () => {
                  setIsProfileMenuOpen(false);
                  await logoutAction();
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-rose-300 text-rose-500 hover:bg-rose-50 flex items-center justify-center gap-2 text-sm font-semibold transition active:scale-95 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>Keluar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
