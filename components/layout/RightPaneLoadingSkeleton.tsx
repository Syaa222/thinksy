import React from "react";

export default function RightPaneLoadingSkeleton({
  label = "Memuat halaman...",
}: {
  label?: string;
}) {
  return (
    <div
      className="w-full space-y-6 py-2 animate-in fade-in duration-150" role="status" aria-live="polite" aria-label={label}
    >
      {/* Header Banner Skeleton */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="h-5 w-32 rounded-full bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
          <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-400">
            <span className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <span>{label}</span>
          </div>
        </div>
        <div className="h-8 w-64 sm:w-80 rounded-xl bg-slate-200/90 dark:bg-slate-800 animate-pulse" />
        <div className="h-4 w-full max-w-xl rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
      </div>

      {/* Summary Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-5 w-16 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse" />
            </div>
            <div className="h-6 w-36 rounded-lg bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
            <div className="h-3.5 w-48 rounded-md bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
          </div>
        ))}
      </div>

      {/* Main Content Table / List Skeleton */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="h-5 w-44 rounded-lg bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
          <div className="h-9 w-full sm:w-64 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800/80"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse shrink-0" />
                <div className="space-y-2 flex-1 max-w-sm">
                  <div className="h-4 w-3/4 rounded-md bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
                  <div className="h-3 w-1/2 rounded-md bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                </div>
              </div>
              <div className="h-8 w-24 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
