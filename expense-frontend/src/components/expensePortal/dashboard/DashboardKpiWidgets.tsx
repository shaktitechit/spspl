"use client";

import React from "react";
import Link from "next/link";
import {
  Receipt,
  CheckCircle,
  ShieldCheck,
  CreditCard,
  Scale,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  Clock,
} from "lucide-react";
import type { ExpenseKpiSummaryData } from "@/types/expense";

export interface DashboardKpiWidgetsProps {
  kpis?: ExpenseKpiSummaryData;
  isLoading?: boolean;
}

function formatINR(amount: number = 0): string {
  return amount.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function DashboardKpiWidgets({ kpis, isLoading = false }: DashboardKpiWidgetsProps) {
  const claimedAmt = kpis?.total_claims_amount || 0;
  const claimedCount = kpis?.total_claims_count || 0;

  const authAmt = kpis?.authorized_amount || 0;
  const authCount = kpis?.authorized_count || 0;

  const apprAmt = kpis?.approved_amount || 0;
  const apprCount = kpis?.approved_count || 0;

  const paidAmt = kpis?.total_paid_amount || 0;
  const paidCount = kpis?.total_paid_count || 0;

  const netBal = kpis?.net_financial_position || 0;
  const isPayable = netBal > 0;
  const isAdvanceSurplus = netBal < 0;

  return (
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
      {/* 1. All Claims (Claimed) */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs hover:border-slate-400/50 hover:shadow-md transition-all flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">
              All Claims Submitted
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-500/10 text-slate-600 dark:text-slate-400">
              <Receipt className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-foreground">
                {isLoading ? "…" : `₹${formatINR(claimedAmt)}`}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-slate-500/10 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                {isLoading ? "…" : `${claimedCount} claim${claimedCount === 1 ? "" : "s"}`}
              </span>
              <span className="text-[11px] text-muted">Total Volume</span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-[11px]">
          <span className="text-muted">Field expenses logged</span>
          <Link
            href="/dashboard/claims"
            className="font-bold text-primary hover:underline inline-flex items-center gap-1"
          >
            Claims <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 2. Authorised Claims */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs hover:border-teal-400/50 hover:shadow-md transition-all flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">
              Authorised Claims
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-teal-700 dark:text-teal-300">
                {isLoading ? "…" : `₹${formatINR(authAmt)}`}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-teal-500/10 px-2 py-0.5 text-[11px] font-bold text-teal-700 dark:text-teal-300">
                {isLoading ? "…" : `${authCount} claim${authCount === 1 ? "" : "s"}`}
              </span>
              <span className="text-[11px] text-muted">Manager Vetted</span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-[11px]">
          <span className="text-muted">2-Tier Authorized</span>
          <Link
            href="/dashboard/claims?status=authorized"
            className="font-bold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
          >
            Review <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 3. Approved Claims */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs hover:border-emerald-400/50 hover:shadow-md transition-all flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">
              Approved Claims
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                {isLoading ? "…" : `₹${formatINR(apprAmt)}`}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                {isLoading ? "…" : `${apprCount} claim${apprCount === 1 ? "" : "s"}`}
              </span>
              <span className="text-[11px] text-muted">Sanctioned</span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-[11px]">
          <span className="text-muted">Admin Sanctioned</span>
          <Link
            href="/dashboard/claims?status=approved"
            className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
          >
            Inspect <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 4. Paid Amounts */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs hover:border-indigo-400/50 hover:shadow-md transition-all flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">
              Paid Amounts
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-indigo-700 dark:text-indigo-300">
                {isLoading ? "…" : `₹${formatINR(paidAmt)}`}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-indigo-500/10 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                {isLoading ? "…" : `${paidCount} payout${paidCount === 1 ? "" : "s"}`}
              </span>
              <span className="text-[11px] text-muted">Advances &amp; Vouchers</span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-[11px]">
          <span className="text-muted">Treasury Disbursed</span>
          <Link
            href="/dashboard/settlements"
            className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
          >
            Settlements <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 5. Net Balance */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs hover:border-purple-400/50 hover:shadow-md transition-all flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">
              Net Running Balance
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <Scale className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-foreground">
                {isLoading ? "…" : `₹${formatINR(Math.abs(netBal))}`}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                  isPayable
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400"
                    : isAdvanceSurplus
                    ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-400"
                    : "bg-surface-muted text-muted"
                }`}
              >
                {isPayable ? "Company Payable" : isAdvanceSurplus ? "User Owes Co." : "Balanced"}
              </span>
              <span className="text-[11px] text-muted">
                {isPayable ? "Payable" : isAdvanceSurplus ? "In Field Hand" : "Reconciled"}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-[11px]">
          <span className="text-muted">Ledger Position</span>
          <Link
            href="/dashboard/ledgers"
            className="font-bold text-purple-600 dark:text-purple-400 hover:underline inline-flex items-center gap-1"
          >
            Ledgers <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}
