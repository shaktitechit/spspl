"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { CalendarDays, Check, ChevronDown, X } from "lucide-react";
import type { MonthColumn } from "../types/projectionsAchievements.types";

interface MultiMonthSelectorProps {
  months: readonly MonthColumn[];
  selectedMonths: readonly string[];
  onToggleMonth: (monthKey: string) => void;
  onSetSelectedMonths: (monthKeys: string[]) => void;
}

const QUARTERS: readonly { label: string; keys: readonly string[] }[] = [
  { label: "Q1", keys: ["apr", "may", "jun"] },
  { label: "Q2", keys: ["jul", "aug", "sep"] },
  { label: "Q3", keys: ["oct", "nov", "dec"] },
  { label: "Q4", keys: ["jan", "feb", "mar"] },
];

export function MultiMonthSelector({
  months,
  selectedMonths,
  onToggleMonth,
  onSetSelectedMonths,
}: MultiMonthSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const selectedSet = useMemo(() => new Set(selectedMonths), [selectedMonths]);

  const orderedSelected = useMemo(
    () => months.filter((m) => selectedSet.has(m.key)),
    [months, selectedSet],
  );

  const buttonSummary = useMemo(() => {
    if (orderedSelected.length === 0) return "Full Year (All)";
    if (orderedSelected.length === months.length) return "All 12 Months";
    if (orderedSelected.length <= 3) {
      return orderedSelected.map((m) => m.label).join(", ");
    }
    return `${orderedSelected
      .slice(0, 2)
      .map((m) => m.label)
      .join(", ")} +${orderedSelected.length - 2}`;
  }, [orderedSelected, months.length]);

  const toggleQuarter = (keys: readonly string[]) => {
    const allSelected = keys.every((k) => selectedSet.has(k));
    const next = new Set(selectedMonths);
    if (allSelected) {
      keys.forEach((k) => next.delete(k));
    } else {
      keys.forEach((k) => next.add(k));
    }
    onSetSelectedMonths(months.filter((m) => next.has(m.key)).map((m) => m.key));
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition ${
          orderedSelected.length > 0
            ? "border-purple-400 bg-purple-100/90 text-purple-950 dark:border-purple-600 dark:bg-purple-950/60 dark:text-purple-100"
            : "border-purple-200 bg-purple-50/70 text-purple-900 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-200"
        }`}
        title="Select one or more months to display side-by-side Product Group columns"
      >
        <CalendarDays className="size-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
        <span className="text-[10px] uppercase tracking-wide text-purple-600 dark:text-purple-400">
          PG Months:
        </span>
        <span className="max-w-[140px] truncate">{buttonSummary}</span>
        {orderedSelected.length > 0 && (
          <span className="rounded-full bg-purple-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
            {orderedSelected.length}
          </span>
        )}
        <ChevronDown
          className={`size-3 text-purple-600 dark:text-purple-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {orderedSelected.length > 0 && (
        <button
          type="button"
          onClick={() => onSetSelectedMonths([])}
          className="flex h-8 items-center justify-center rounded-lg border border-purple-200 dark:border-purple-800 bg-card px-1.5 text-purple-600 dark:text-purple-400 transition hover:bg-purple-50 dark:hover:bg-purple-950/50"
          title="Reset PG breakdown to Full Year"
          aria-label="Reset PG breakdown to Full Year"
        >
          <X className="size-3.5" />
        </button>
      )}

      {open && (
        <div className="absolute left-0 top-9 z-50 w-72 rounded-xl border border-border bg-card p-3 shadow-xl">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Horizontal PG Month Tabs
            </span>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => onSetSelectedMonths(months.map((m) => m.key))}
                className="font-semibold text-primary hover:underline"
              >
                All 12
              </button>
              <span className="text-border">|</span>
              <button
                type="button"
                onClick={() => onSetSelectedMonths([])}
                className="font-semibold text-muted hover:text-slate-900 dark:hover:text-slate-100 hover:underline"
              >
                Full Year
              </button>
            </div>
          </div>

          {/* Quarter quick-select presets */}
          <div className="mt-2.5 flex items-center gap-1.5">
            {QUARTERS.map((q) => {
              const allActive = q.keys.every((k) => selectedSet.has(k));
              return (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => toggleQuarter(q.keys)}
                  className={`flex-1 rounded-md border py-1 text-[11px] font-bold transition ${
                    allActive
                      ? "border-purple-500 bg-purple-600 text-white"
                      : "border-border bg-surface-muted/60 text-slate-700 hover:bg-purple-50 dark:text-slate-300 dark:hover:bg-purple-950/40"
                  }`}
                >
                  {q.label}
                </button>
              );
            })}
          </div>

          {/* 12 Month toggles */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            {months.map((m) => {
              const active = selectedSet.has(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => onToggleMonth(m.key)}
                  className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-blue-500 bg-blue-600 text-white shadow-2xs"
                      : "border-border bg-surface-muted/40 text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-blue-950/40"
                  }`}
                >
                  <span>{m.label}</span>
                  {active ? (
                    <Check className="size-3 shrink-0" />
                  ) : (
                    <span className="text-[9px] font-mono text-muted">
                      {m.quarter}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="mt-2.5 text-[10px] text-muted leading-snug">
            Tip: You can also click any month column header directly in the table to add or remove its Product Group section.
          </p>
        </div>
      )}
    </div>
  );
}
