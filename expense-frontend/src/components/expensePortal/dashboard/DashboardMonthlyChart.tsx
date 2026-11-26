"use client";

import React, { useState, useMemo } from "react";
import {
  Calendar,
  SlidersHorizontal,
  TrendingUp,
  BarChart3,
  Layers,
  ChevronDown,
} from "lucide-react";
import type { MonthlyExpenseAnalyticsData, MonthlyExpenseMetricItem } from "@/types/expense";

export type ExpenseChartMetricType =
  | "all"
  | "authorized"
  | "approved"
  | "paid"
  | "net"
  | "comparison";

export interface DashboardMonthlyChartProps {
  analytics?: MonthlyExpenseAnalyticsData;
  isLoading?: boolean;
  selectedYear: number;
  onYearChange: (year: number) => void;
}

function formatShortINR(n: number = 0): string {
  const abs = Math.abs(n);
  if (abs >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `₹${(n / 1000).toFixed(1)}k`;
  return `₹${n.toLocaleString("en-IN")}`;
}

function formatFullINR(n: number = 0): string {
  return `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function DashboardMonthlyChart({
  analytics,
  isLoading = false,
  selectedYear,
  onYearChange,
}: DashboardMonthlyChartProps) {
  const [metric, setMetric] = useState<ExpenseChartMetricType>("all");
  const [hoveredMonth, setHoveredMonth] = useState<MonthlyExpenseMetricItem | null>(null);

  const months = useMemo(() => analytics?.months || [], [analytics]);

  // Available year options (e.g. current year - 3 to current year)
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3];

  // Helper to extract value based on selected metric
  const getMetricValue = (m: MonthlyExpenseMetricItem, type: ExpenseChartMetricType): number => {
    switch (type) {
      case "all":
        return m.claimed_amount || 0;
      case "authorized":
        return m.authorized_amount || 0;
      case "approved":
        return m.approved_amount || 0;
      case "paid":
        return m.paid_amount || 0;
      case "net":
        return m.net_amount || 0;
      default:
        return m.claimed_amount || 0;
    }
  };

  // Calculate maximum for scaling
  const maxValue = useMemo(() => {
    if (months.length === 0) return 10000;
    if (metric === "comparison") {
      let max = 0;
      months.forEach((m) => {
        max = Math.max(
          max,
          m.claimed_amount || 0,
          m.authorized_amount || 0,
          m.approved_amount || 0,
          m.paid_amount || 0
        );
      });
      return max > 0 ? max * 1.15 : 10000;
    }
    const vals = months.map((m) => Math.abs(getMetricValue(m, metric)));
    const max = Math.max(...vals, 0);
    return max > 0 ? max * 1.15 : 10000;
  }, [months, metric]);

  // Annual total for current metric
  const annualTotal = useMemo(() => {
    if (months.length === 0) return 0;
    return months.reduce((acc, m) => acc + getMetricValue(m, metric === "comparison" ? "approved" : metric), 0);
  }, [months, metric]);

  // Peak month
  const peakMonth = useMemo(() => {
    if (months.length === 0) return null;
    let highest = months[0];
    let highestVal = Math.abs(getMetricValue(months[0], metric === "comparison" ? "approved" : metric));
    months.forEach((m) => {
      const v = Math.abs(getMetricValue(m, metric === "comparison" ? "approved" : metric));
      if (v > highestVal) {
        highestVal = v;
        highest = m;
      }
    });
    return highestVal > 0 ? { month: highest.month_name, value: highestVal } : null;
  }, [months, metric]);

  // Color mapping by metric
  const getBarColor = (type: ExpenseChartMetricType) => {
    switch (type) {
      case "all":
        return "bg-slate-500 hover:bg-slate-600 dark:bg-slate-400 dark:hover:bg-slate-300";
      case "authorized":
        return "bg-teal-500 hover:bg-teal-600 dark:bg-teal-400 dark:hover:bg-teal-300";
      case "approved":
        return "bg-emerald-500 hover:bg-emerald-600 dark:bg-emerald-400 dark:hover:bg-emerald-300";
      case "paid":
        return "bg-indigo-500 hover:bg-indigo-600 dark:bg-indigo-400 dark:hover:bg-indigo-300";
      case "net":
        return "bg-purple-500 hover:bg-purple-600 dark:bg-purple-400 dark:hover:bg-purple-300";
      default:
        return "bg-teal-500";
    }
  };

  const metricTabs: Array<{ id: ExpenseChartMetricType; label: string }> = [
    { id: "all", label: "All / Claimed" },
    { id: "authorized", label: "Authorized" },
    { id: "approved", label: "Approved" },
    { id: "paid", label: "Paid" },
    { id: "net", label: "Net Balance" },
    { id: "comparison", label: "Multi-Metric" },
  ];

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-5">
      {/* Chart Top Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h2 className="text-base font-extrabold text-foreground">
              Monthly Expenses Velocity
            </h2>
            <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-bold text-muted">
              Jan — Dec {selectedYear}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Track claims volume, managerial authorization, sanction levels, and cash disbursements over time.
          </p>
        </div>

        {/* Filters: Year Dropdown & Metric Pills */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Year selector */}
          <div className="relative">
            <select
              aria-label="Filter expense analytics by calendar year"
              value={selectedYear}
              onChange={(e) => onYearChange(Number(e.target.value))}
              className="appearance-none rounded-xl border border-border bg-surface-muted/60 hover:bg-surface-muted px-3 py-1.5 pr-8 text-xs font-bold text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer transition"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
          </div>

          {/* Metric Selector Pills */}
          <div className="flex items-center gap-1 rounded-xl bg-surface-muted/80 p-1 border border-border/60 overflow-x-auto max-w-full">
            {metricTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMetric(t.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                  metric === t.id
                    ? "bg-card text-foreground shadow-xs border border-border/80"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-surface-muted/30 p-3.5 rounded-xl border border-border/50 text-xs">
        <div>
          <span className="text-[11px] text-muted block font-medium">Annual Metric Total:</span>
          <span className="text-sm font-extrabold text-foreground">
            {formatFullINR(annualTotal)}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-muted block font-medium">Monthly Average:</span>
          <span className="text-sm font-extrabold text-foreground">
            {formatFullINR(Math.round(annualTotal / 12))}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-muted block font-medium">Highest Month:</span>
          <span className="text-sm font-extrabold text-primary">
            {peakMonth ? `${peakMonth.month} (${formatShortINR(peakMonth.value)})` : "—"}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-muted block font-medium">Selected View:</span>
          <span className="text-sm font-extrabold text-foreground capitalize">
            {metric === "comparison" ? "Multi-Metric Comparison" : metric}
          </span>
        </div>
      </div>

      {/* Interactive Bar Chart Canvas */}
      <div className="relative pt-6 pb-2">
        {isLoading ? (
          <div className="flex h-56 items-center justify-center text-xs text-muted">
            Loading monthly expense metrics…
          </div>
        ) : (
          <div className="space-y-2">
            {/* Y-Axis Reference Guidelines */}
            <div className="relative h-60 w-full flex items-end justify-between gap-1 sm:gap-2 px-2 border-b border-border/80">
              {/* Horizontal grid lines */}
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between opacity-30">
                <div className="border-b border-dashed border-border w-full flex justify-end">
                  <span className="text-[9px] font-mono text-muted pr-1 -mt-2.5">
                    {formatShortINR(maxValue)}
                  </span>
                </div>
                <div className="border-b border-dashed border-border w-full flex justify-end">
                  <span className="text-[9px] font-mono text-muted pr-1 -mt-2.5">
                    {formatShortINR(maxValue * 0.75)}
                  </span>
                </div>
                <div className="border-b border-dashed border-border w-full flex justify-end">
                  <span className="text-[9px] font-mono text-muted pr-1 -mt-2.5">
                    {formatShortINR(maxValue * 0.5)}
                  </span>
                </div>
                <div className="border-b border-dashed border-border w-full flex justify-end">
                  <span className="text-[9px] font-mono text-muted pr-1 -mt-2.5">
                    {formatShortINR(maxValue * 0.25)}
                  </span>
                </div>
                <div className="border-b border-border w-full flex justify-end">
                  <span className="text-[9px] font-mono text-muted pr-1 -mt-2.5">₹0</span>
                </div>
              </div>

              {/* Month Bars */}
              {months.map((m) => {
                const isHovered = hoveredMonth?.month === m.month;

                if (metric === "comparison") {
                  const hClaimed = Math.max(4, Math.round(((m.claimed_amount || 0) / maxValue) * 100));
                  const hAuth = Math.max(4, Math.round(((m.authorized_amount || 0) / maxValue) * 100));
                  const hAppr = Math.max(4, Math.round(((m.approved_amount || 0) / maxValue) * 100));
                  const hPaid = Math.max(4, Math.round(((m.paid_amount || 0) / maxValue) * 100));

                  return (
                    <div
                      key={m.month}
                      className="relative z-10 flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                      onMouseEnter={() => setHoveredMonth(m)}
                      onMouseLeave={() => setHoveredMonth(null)}
                    >
                      <div className="w-full flex items-end justify-center gap-0.5 max-w-[48px]">
                        {/* Claimed Bar */}
                        <div
                          style={{ height: `${hClaimed}%` }}
                          className="w-1.5 sm:w-2 rounded-t-sm bg-slate-400 group-hover:bg-slate-500 transition-all duration-300"
                        />
                        {/* Auth Bar */}
                        <div
                          style={{ height: `${hAuth}%` }}
                          className="w-1.5 sm:w-2 rounded-t-sm bg-teal-400 group-hover:bg-teal-500 transition-all duration-300"
                        />
                        {/* Approved Bar */}
                        <div
                          style={{ height: `${hAppr}%` }}
                          className="w-1.5 sm:w-2 rounded-t-sm bg-emerald-500 group-hover:bg-emerald-600 transition-all duration-300"
                        />
                        {/* Paid Bar */}
                        <div
                          style={{ height: `${hPaid}%` }}
                          className="w-1.5 sm:w-2 rounded-t-sm bg-indigo-500 group-hover:bg-indigo-600 transition-all duration-300"
                        />
                      </div>
                    </div>
                  );
                }

                // Single metric bar
                const val = getMetricValue(m, metric);
                const heightPercent = Math.max(
                  val > 0 ? 5 : 0,
                  Math.min(100, Math.round((Math.abs(val) / maxValue) * 100))
                );

                return (
                  <div
                    key={m.month}
                    className="relative z-10 flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                    onMouseEnter={() => setHoveredMonth(m)}
                    onMouseLeave={() => setHoveredMonth(null)}
                  >
                    {/* Bar Pill */}
                    <div
                      style={{ height: `${heightPercent}%` }}
                      className={`w-full max-w-[28px] sm:max-w-[36px] rounded-t-md transition-all duration-300 ${getBarColor(
                        metric
                      )} ${isHovered ? "ring-2 ring-foreground/20 scale-y-[1.02]" : ""}`}
                    />
                  </div>
                );
              })}
            </div>

            {/* X-Axis Month Labels */}
            <div className="flex items-center justify-between gap-1 sm:gap-2 px-2">
              {months.map((m) => {
                const isHovered = hoveredMonth?.month === m.month;
                return (
                  <div
                    key={m.month}
                    className={`flex-1 text-center text-[10px] sm:text-xs font-bold transition-colors ${
                      isHovered ? "text-primary" : "text-muted"
                    }`}
                  >
                    {m.month_name}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Hover Floating Details Card */}
        {hoveredMonth && (
          <div className="mt-3 p-3 rounded-xl bg-surface-muted/90 border border-border shadow-md animate-in fade-in duration-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-foreground">
                {hoveredMonth.month_name} {selectedYear} Snapshot:
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-5 font-mono text-[11px]">
              <div>
                <span className="text-muted mr-1">Claimed:</span>
                <span className="font-bold text-foreground">
                  {formatFullINR(hoveredMonth.claimed_amount)} ({hoveredMonth.claimed_count})
                </span>
              </div>
              <div>
                <span className="text-teal-600 dark:text-teal-400 mr-1">Authorised:</span>
                <span className="font-bold text-teal-700 dark:text-teal-300">
                  {formatFullINR(hoveredMonth.authorized_amount)} ({hoveredMonth.authorized_count})
                </span>
              </div>
              <div>
                <span className="text-emerald-600 dark:text-emerald-400 mr-1">Approved:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  {formatFullINR(hoveredMonth.approved_amount)} ({hoveredMonth.approved_count})
                </span>
              </div>
              <div>
                <span className="text-indigo-600 dark:text-indigo-400 mr-1">Paid:</span>
                <span className="font-bold text-indigo-700 dark:text-indigo-300">
                  {formatFullINR(hoveredMonth.paid_amount)} ({hoveredMonth.paid_count})
                </span>
              </div>
              <div>
                <span className="text-purple-600 dark:text-purple-400 mr-1">Net:</span>
                <span
                  className={`font-bold ${
                    hoveredMonth.net_amount > 0
                      ? "text-amber-600"
                      : hoveredMonth.net_amount < 0
                      ? "text-blue-600"
                      : "text-muted"
                  }`}
                >
                  {formatFullINR(hoveredMonth.net_amount)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Legend for Multi-Metric */}
        {metric === "comparison" && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[11px] text-muted border-t border-border/40 pt-3">
            <div className="flex items-center gap-1.5">
              <div className="h-2.5 w-2.5 rounded-sm bg-slate-400" />
              <span>Claimed</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-2.5 w-2.5 rounded-sm bg-teal-400" />
              <span>Authorised</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              <span>Approved</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />
              <span>Paid / Disbursed</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
