"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  Calendar,
  Filter,
  RotateCcw,
  ArrowRight,
  Scale,
  Receipt,
  FileSpreadsheet,
  ChevronDown,
} from "lucide-react";
import type { ExecutiveBalanceItem } from "@/types/expense";
import type { DashboardScope } from "@/components/expensePortal/dashboard/DashboardHeader";

export interface DashboardUserLedgerTableProps {
  balances: ExecutiveBalanceItem[];
  isLoading?: boolean;
  activeScope: DashboardScope;
  // Filter controls
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedYear: string;
  onYearChange: (y: string) => void;
  selectedMonth: string;
  onMonthChange: (m: string) => void;
  customFrom: string;
  onCustomFromChange: (f: string) => void;
  customTo: string;
  onCustomToChange: (t: string) => void;
  onResetFilters: () => void;
}

function formatINR(amount: number = 0): string {
  return amount.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function DashboardUserLedgerTable({
  balances,
  isLoading = false,
  activeScope,
  searchQuery,
  onSearchChange,
  selectedYear,
  onYearChange,
  selectedMonth,
  onMonthChange,
  customFrom,
  onCustomFromChange,
  customTo,
  onCustomToChange,
  onResetFilters,
}: DashboardUserLedgerTableProps) {
  const isGlobal = activeScope === "global";

  // Filter users by search query client-side for ultra-fast keystroke response
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return balances;
    const term = searchQuery.toLowerCase().trim();
    return balances.filter((b) => {
      const u = b.sales_user;
      return (
        u?.name?.toLowerCase().includes(term) ||
        u?.email?.toLowerCase().includes(term) ||
        u?.department?.toLowerCase().includes(term) ||
        u?.role?.toLowerCase().includes(term)
      );
    });
  }, [balances, searchQuery]);

  // Grand totals calculation across filtered users
  const grandTotals = useMemo(() => {
    let claimed = 0;
    let claimedCount = 0;
    let authorized = 0;
    let authorizedCount = 0;
    let approved = 0;
    let approvedCount = 0;
    let paid = 0;
    let net = 0;

    filteredUsers.forEach((b) => {
      claimed += b.total_claims_submitted_amount || 0;
      claimedCount += b.total_claims_submitted_count || 0;
      authorized += b.total_claims_authorized_amount || 0;
      authorizedCount += b.total_claims_authorized_count || 0;
      approved += b.total_claims_approved_amount || 0;
      approvedCount += b.total_claims_approved_count || 0;
      paid += b.total_paid_amount || 0;
      net += b.net_balance != null ? b.net_balance : 0;
    });

    return {
      claimed,
      claimedCount,
      authorized,
      authorizedCount,
      approved,
      approvedCount,
      paid,
      net,
    };
  }, [filteredUsers]);

  const monthOptions = [
    { value: "all", label: "All Months" },
    { value: "1", label: "1. Jan" },
    { value: "2", label: "2. Feb" },
    { value: "3", label: "3. Mar" },
    { value: "4", label: "4. Apr" },
    { value: "5", label: "5. May" },
    { value: "6", label: "6. Jun" },
    { value: "7", label: "7. Jul" },
    { value: "8", label: "8. Aug" },
    { value: "9", label: "9. Sep" },
    { value: "10", label: "10. Oct" },
    { value: "11", label: "11. Nov" },
    { value: "12", label: "12. Dec" },
  ];

  const currentYear = new Date().getFullYear();
  const yearOptions = [
    { value: "all", label: "All Years" },
    { value: String(currentYear), label: `Year ${currentYear}` },
    { value: String(currentYear - 1), label: `Year ${currentYear - 1}` },
    { value: String(currentYear - 2), label: `Year ${currentYear - 2}` },
  ];

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
      {/* Table Header and Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <h2 className="text-base font-extrabold text-foreground">
              {isGlobal ? "All Staff Financial Ledgers" : "Team Members Financial Ledgers"}
            </h2>
            <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-bold text-muted">
              {filteredUsers.length} Executive{filteredUsers.length === 1 ? "" : "s"} Listed
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Individual claimed, authorized, approved, paid amounts, and net running balance positions.
          </p>
        </div>

        <Link
          href="/dashboard/ledgers"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline self-start md:self-center"
        >
          <span>Open Full Passbooks Desk</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Multi-Dimensional Filter Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-muted/40 p-3 rounded-xl border border-border/60">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          {/* Live Search */}
          <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search user, email, dept…"
              className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:outline-hidden focus:ring-2 focus:ring-primary/20 transition"
            />
          </div>

          {/* Month Dropdown */}
          <div className="relative">
            <select
              aria-label="Filter user ledgers by month"
              value={selectedMonth}
              onChange={(e) => onMonthChange(e.target.value)}
              className="appearance-none rounded-xl border border-border bg-card px-3 py-1.5 pr-8 text-xs font-semibold text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              {monthOptions.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
          </div>

          {/* Year Dropdown */}
          <div className="relative">
            <select
              aria-label="Filter user ledgers by year"
              value={selectedYear}
              onChange={(e) => onYearChange(e.target.value)}
              className="appearance-none rounded-xl border border-border bg-card px-3 py-1.5 pr-8 text-xs font-semibold text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y.value} value={y.value}>
                  {y.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
          </div>

          {/* Custom Date Range from/to */}
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Calendar className="h-3.5 w-3.5 text-muted" />
            <input
              type="date"
              aria-label="Filter ledger start date"
              value={customFrom}
              onChange={(e) => onCustomFromChange(e.target.value)}
              className="rounded-xl border border-border bg-card px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer"
              title="From Date"
            />
            <span>to</span>
            <input
              type="date"
              aria-label="Filter ledger end date"
              value={customTo}
              onChange={(e) => onCustomToChange(e.target.value)}
              className="rounded-xl border border-border bg-card px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20 cursor-pointer"
              title="To Date"
            />
          </div>
        </div>

        {/* Reset Button */}
        <button
          type="button"
          onClick={onResetFilters}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-surface-muted text-xs font-semibold text-muted hover:text-foreground transition cursor-pointer shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Filters</span>
        </button>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto rounded-xl border border-border/80">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-border bg-surface-muted/80 text-[10px] font-extrabold uppercase tracking-wider text-muted">
              <th className="py-3 px-3 w-10 text-center">#</th>
              <th className="py-3 px-4 min-w-[200px]">Field Executive</th>
              <th className="py-3 px-3 text-right">All / Claimed (₹)</th>
              <th className="py-3 px-3 text-right">Authorised (₹)</th>
              <th className="py-3 px-3 text-right">Approved (₹)</th>
              <th className="py-3 px-3 text-right">Paid (₹)</th>
              <th className="py-3 px-3 text-center">Position Status</th>
              <th className="py-3 px-4 text-right">Net Balance (₹)</th>
              <th className="py-3 px-3 text-center">Passbook</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border/60">
            {isLoading ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-xs text-muted">
                  Loading user ledgers and running balances…
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-xs text-muted">
                  No staff ledgers found matching your filter criteria.
                </td>
              </tr>
            ) : (
              filteredUsers.map((item, idx) => {
                const u = item.sales_user;
                const net = item.net_balance != null ? item.net_balance : 0;
                const isPayable = net > 0;
                const isOwes = net < 0;

                const claimedAmt = item.total_claims_submitted_amount || 0;
                const claimedCnt = item.total_claims_submitted_count || 0;

                const authAmt = item.total_claims_authorized_amount || 0;
                const authCnt = item.total_claims_authorized_count || 0;

                const apprAmt = item.total_claims_approved_amount || 0;
                const apprCnt = item.total_claims_approved_count || 0;

                const paidAmt = item.total_paid_amount || 0;

                return (
                  <tr
                    key={u?._id || idx}
                    className="hover:bg-surface-muted/40 transition group"
                  >
                    {/* Index */}
                    <td className="py-3 px-3 text-center text-muted font-mono font-medium">
                      {idx + 1}
                    </td>

                    {/* User profile */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">
                          {u?.name?.charAt(0).toUpperCase() || "U"}
                        </div>
                        <div>
                          <div className="font-bold text-foreground flex items-center gap-1.5">
                            <span>{u?.name || "Unknown User"}</span>
                            {u?.is_active === false && (
                              <span className="text-[9px] font-bold text-rose-600 bg-rose-500/10 dark:text-rose-400 border border-rose-300/30 px-1.5 py-0.2 rounded uppercase">
                                Inactive
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-muted flex items-center gap-2">
                            <span>{u?.email || "—"}</span>
                            {u?.department && (
                              <>
                                <span>•</span>
                                <span className="capitalize">{u.department}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Claimed */}
                    <td className="py-3 px-3 text-right font-medium text-foreground tabular-nums">
                      <div>₹{formatINR(claimedAmt)}</div>
                      <div className="text-[10px] text-muted">{claimedCnt} claims</div>
                    </td>

                    {/* Authorised */}
                    <td className="py-3 px-3 text-right font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                      <div>₹{formatINR(authAmt)}</div>
                      <div className="text-[10px] text-muted">{authCnt} auth</div>
                    </td>

                    {/* Approved */}
                    <td className="py-3 px-3 text-right font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      <div>₹{formatINR(apprAmt)}</div>
                      <div className="text-[10px] text-muted">{apprCnt} appr</div>
                    </td>

                    {/* Paid */}
                    <td className="py-3 px-3 text-right font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                      ₹{formatINR(paidAmt)}
                    </td>

                    {/* Position Status Badge */}
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${
                          isPayable
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400 border border-amber-300/30"
                            : isOwes
                            ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-400 border border-blue-300/30"
                            : "bg-surface-muted text-muted border border-border"
                        }`}
                      >
                        {isPayable ? "Co. Payable" : isOwes ? "User Owes" : "Balanced"}
                      </span>
                    </td>

                    {/* Net Balance */}
                    <td className="py-3 px-4 text-right font-extrabold tabular-nums">
                      <span
                        className={
                          isPayable
                            ? "text-amber-600 dark:text-amber-400"
                            : isOwes
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-muted"
                        }
                      >
                        ₹{formatINR(Math.abs(net))}
                      </span>
                    </td>

                    {/* Action */}
                    <td className="py-3 px-3 text-center">
                      <Link
                        href={`/dashboard/ledgers/${u?._id}/passbook-ledger`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-card hover:bg-surface-muted px-2.5 py-1 text-[11px] font-bold text-foreground transition shadow-2xs"
                        title="View passbook statement"
                      >
                        <Scale className="h-3 w-3 text-primary" />
                        <span>Passbook</span>
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          {/* Grand Totals Footer Row */}
          {filteredUsers.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-border bg-surface-muted/80 text-xs font-extrabold text-foreground">
                <td colSpan={2} className="py-3 px-4 text-right uppercase tracking-wider text-muted">
                  Grand Totals ({filteredUsers.length} Staff):
                </td>
                <td className="py-3 px-3 text-right tabular-nums">
                  <div>₹{formatINR(grandTotals.claimed)}</div>
                  <div className="text-[10px] text-muted font-normal">{grandTotals.claimedCount} claims</div>
                </td>
                <td className="py-3 px-3 text-right text-teal-700 dark:text-teal-300 tabular-nums">
                  <div>₹{formatINR(grandTotals.authorized)}</div>
                  <div className="text-[10px] text-muted font-normal">{grandTotals.authorizedCount} auth</div>
                </td>
                <td className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-300 tabular-nums">
                  <div>₹{formatINR(grandTotals.approved)}</div>
                  <div className="text-[10px] text-muted font-normal">{grandTotals.approvedCount} appr</div>
                </td>
                <td className="py-3 px-3 text-right text-indigo-700 dark:text-indigo-300 tabular-nums">
                  ₹{formatINR(grandTotals.paid)}
                </td>
                <td className="py-3 px-3 text-center text-muted font-medium">
                  {grandTotals.net > 0
                    ? "Net Co. Payable"
                    : grandTotals.net < 0
                    ? "Net User Owes"
                    : "Balanced"}
                </td>
                <td className="py-3 px-4 text-right tabular-nums text-sm font-black">
                  <span
                    className={
                      grandTotals.net > 0
                        ? "text-amber-600 dark:text-amber-400"
                        : grandTotals.net < 0
                        ? "text-blue-600 dark:text-blue-400"
                        : "text-muted"
                    }
                  >
                    ₹{formatINR(Math.abs(grandTotals.net))}
                  </span>
                </td>
                <td className="py-3 px-3" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
