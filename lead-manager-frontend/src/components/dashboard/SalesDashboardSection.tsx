"use client";

import React from "react";
import Link from "next/link";
import { Receipt, ChevronRight, Clock, Wallet, CheckCircle2 } from "lucide-react";
import { useGetSaleDashboardStatsQuery } from "@/store/api";
import { formatCurrencyINR } from "@/components/quotations/quotationUtils";
import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";

export function SalesDashboardSection({ portalHome = "/dashboard" }: { portalHome?: string }) {
  const { isAdmin, isManager, isCoordinator } = useLeadManagerRole();
  const { data: statsRes } = useGetSaleDashboardStatsQuery();
  const stats = statsRes?.data;

  const scopeBadge = isAdmin
    ? "Organization"
    : isManager || isCoordinator
    ? "My team"
    : "My sales";

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-2xs transition-all">
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-border/70">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shadow-2xs">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                Sales &amp; Revenue Realization Hub
              </h2>
              <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                {scopeBadge}
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              Actual closed sales booked from accepted quotations, payment collections, and pending handoffs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`${portalHome}/sales/pending`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 transition-colors"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Ready for Sales ({stats?.pending_accepted_quotes_count ?? 0})</span>
          </Link>
          <Link
            href={`${portalHome}/sales`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted/50 px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted transition-colors shadow-2xs"
          >
            <span>View All Sales</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-surface-muted/20 p-3.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Booked Sales</span>
            <Receipt className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-foreground">
            {formatCurrencyINR(stats?.total_sales_value ?? 0)}
          </div>
          <div className="text-[11px] text-muted">{stats?.total_sales_count ?? 0} orders</div>
        </div>

        <div className="rounded-xl border border-border bg-surface-muted/20 p-3.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Collected Revenue</span>
            <CheckCircle2 className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrencyINR(stats?.total_collected ?? 0)}
          </div>
          <div className="text-[11px] text-muted">{stats?.paid_count ?? 0} fully paid</div>
        </div>

        <div className="rounded-xl border border-border bg-surface-muted/20 p-3.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Pending Balance</span>
            <Wallet className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-amber-600 dark:text-amber-400">
            {formatCurrencyINR(stats?.total_balance ?? 0)}
          </div>
          <div className="text-[11px] text-muted">
            {stats?.pending_accepted_quotes_count ?? 0} accepted quotes awaiting booking
          </div>
        </div>
      </div>
    </section>
  );
}
