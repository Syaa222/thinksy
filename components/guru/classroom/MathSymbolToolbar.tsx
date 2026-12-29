"use client";

import React from "react";

export interface MathSymbolItem {
  symbol: string;
  label: string;
  insert: string;
}

export const MATH_SYMBOLS: MathSymbolItem[] = [
  { symbol: "x²", label: "Pangkat", insert: "²" },
  { symbol: "a/b", label: "Pecahan", insert: "$\\frac{a}{b}$" },
  { symbol: "√x", label: "Akar", insert: "$\\sqrt{x}$" },
  { symbol: "×", label: "Kali", insert: " × " },
  { symbol: "÷", label: "Bagi", insert: " ÷ " },
  { symbol: "±", label: "Plus Minus", insert: " ± " },
  { symbol: "≤", label: "Kurang dr =", insert: " ≤ " },
  { symbol: "≥", label: "Lebih dr =", insert: " ≥ " },
  { symbol: "≠", label: "Tidak Sama", insert: " ≠ " },
  { symbol: "°", label: "Derajat", insert: "°" },
  { symbol: "π", label: "Pi", insert: "π" },
  { symbol: "%", label: "Persen", insert: "%" },
];

interface MathSymbolToolbarProps {
  onInsert: (text: string) => void;
  compact?: boolean;
}

export default function MathSymbolToolbar({
  onInsert,
  compact = false,
}: MathSymbolToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-1 p-2 rounded-xl bg-slate-50 border border-slate-200">
      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-1.5">
        Simbol Matematika:
      </span>
      {MATH_SYMBOLS.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => onInsert(item.insert)}
          title={`Sisipkan ${item.label} (${item.insert.trim()})`}
          className={`inline-flex items-center gap-1 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-[#5574EA] transition cursor-pointer ${
            compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
          }`}
        >
          <span className="font-black font-mono text-[#5574EA]">
            {item.symbol}
          </span>
          {!compact && (
            <span className="text-[10px] font-semibold text-slate-500">
              {item.label}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
