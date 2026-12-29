"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  Building2,
  CalendarDays,
  CheckCircle,
  CheckSquare,
  Clock,
  Home,
  IndianRupee,
  Layers,
  MapPin,
  ShieldCheck,
  Sun,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useGetStatsQuery } from "@/store/api/workPlannerApiSlice";
import { readSessionFromStorage } from "@/utils/authStorage";
import { getDefaultScopeForUser } from "./DashboardFilterBar";
import type { DashboardScope } from "./types";

type StatCard = {
  key: string;
  label: string;
  value: number | string;
  sub?: string;
  href: string;
  accent: string;
  iconWrap: string;
  iconTone: string;
  Icon: LucideIcon;
};

const SCOPE_META: Record<
  DashboardScope,
  { title: string; tag: string; subtitle: string }
> = {
  organization: {
    title: "Organization Overview",
    tag: "Organization",
    subtitle: "Organization-wide field visits, tasks, and expense claims",
  },
  team: {
    title: "Team Overview",
    tag: "Team Oversight",
    subtitle: "Team-wide field visits, tasks, and expense claims",
  },
  mine: {
    title: "My Overview",
    tag: "Personal",
    subtitle: "Your field visits, tasks, and expense claims summary",
  },
};

function formatMoney(n?: number) {
  const v = Number(n) || 0;
  return v.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function StatCardTile({ card, loading }: { card: StatCard; loading: boolean }) {
  return (
    <Link
      href={card.href}
      className={`group relative overflow-hidden rounded-xl border border-border bg-card p-3 sm:p-3.5 shadow-xs transition active:scale-[0.98] hover:border-primary ${
        loading ? "opacity-70 animate-pulse" : ""
      }`}
    >
      <div className={`absolute inset-x-0 top-0 h-0.5 ${card.accent}`} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted truncate">{card.label}</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold tabular-nums text-foreground truncate">
            {card.value}
          </div>
          {card.sub ? (
            <div className="mt-0.5 text-[11px] font-medium text-muted line-clamp-1">
              {card.sub}
            </div>
          ) : null}
        </div>
        <div
          className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg ${card.iconWrap}`}
        >
          <card.Icon className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${card.iconTone}`} />
        </div>
      </div>
    </Link>
  );
}

export type WorkPlannerStatsWidgetsProps = {
  scope?: DashboardScope;
  salesUser?: string;
  fromDate?: string;
  toDate?: string;
};

export function WorkPlannerStatsWidgets({
  scope,
  salesUser,
  fromDate,
  toDate,
}: WorkPlannerStatsWidgetsProps = {}) {
  const user = readSessionFromStorage()?.user;
  const activeScope: DashboardScope = scope ?? getDefaultScopeForUser(user);
  const meta = SCOPE_META[activeScope];

  const queryParams = useMemo(() => {
    const q: Record<string, string | undefined> = {
      scope: activeScope,
    };
    if (fromDate && toDate) {
      q.from = fromDate;
      q.to = toDate;
    }
    if (activeScope !== "mine" && salesUser && salesUser !== "all") {
      q.sales_user = salesUser;
    }
    return q;
  }, [activeScope, salesUser, fromDate, toDate]);

  const { data, isLoading: loading } = useGetStatsQuery(queryParams);

  const typeCounts = data?.by_plan_type ?? {};
  const planCount = data?.total_plans ?? 0;

  const scopeParam = `scope=${activeScope}`;
  const dateParams = fromDate && toDate ? `from=${fromDate}&to=${toDate}` : "";
  const userParam =
    activeScope !== "mine" && salesUser && salesUser !== "all"
      ? `sales_user=${salesUser}`
      : "";

  function buildUrl(basePath: string, extraParams: string = "") {
    const params = [extraParams, scopeParam, userParam, dateParams]
      .filter(Boolean)
      .join("&");
    return params ? `${basePath}?${params}` : basePath;
  }

  const planCards: StatCard[] = [
    {
      key: "total-plans",
      label: "Total Plans",
      value: planCount,
      href: buildUrl("/dashboard/plans"),
      accent: "bg-primary",
      iconWrap: "bg-primary/10",
      iconTone: "text-primary",
      Icon: CalendarDays,
    },
    {
      key: "type-visits",
      label: "Visits",
      value: typeCounts.Visits ?? 0,
      href: buildUrl("/dashboard/plans", "plan_type=Visits"),
      accent: "bg-cyan-500",
      iconWrap: "bg-cyan-500/10",
      iconTone: "text-cyan-500",
      Icon: MapPin,
    },
    {
      key: "type-wfo",
      label: "Work From Office",
      value: (typeCounts["Work From Office"] ?? 0) + (typeCounts["Office Work"] ?? 0),
      href: buildUrl("/dashboard/plans", "plan_type=Work From Office"),
      accent: "bg-teal-500",
      iconWrap: "bg-teal-500/10",
      iconTone: "text-teal-500",
      Icon: Building2,
    },
    {
      key: "type-wfh",
      label: "Work From Home",
      value: typeCounts["Work From Home"] ?? 0,
      href: buildUrl("/dashboard/plans", "plan_type=Work From Home"),
      accent: "bg-purple-500",
      iconWrap: "bg-purple-500/10",
      iconTone: "text-purple-500",
      Icon: Home,
    },
    {
      key: "type-visits-tasks",
      label: "Visits & Tasks",
      value: typeCounts["Tasks & Visits"] ?? 0,
      href: buildUrl("/dashboard/plans", "plan_type=Tasks & Visits"),
      accent: "bg-emerald-500",
      iconWrap: "bg-emerald-500/10",
      iconTone: "text-emerald-500",
      Icon: Layers,
    },
    {
      key: "type-leave",
      label: "Leave",
      value: typeCounts.Leave ?? 0,
      href: buildUrl("/dashboard/plans", "plan_type=Leave"),
      accent: "bg-amber-500",
      iconWrap: "bg-amber-500/10",
      iconTone: "text-amber-500",
      Icon: Sun,
    },
  ];

  const activityCards: StatCard[] = [
    {
      key: "total-visits",
      label: "Total Visits",
      value: data?.total_visits ?? 0,
      href: buildUrl("/dashboard/plans"),
      accent: "bg-indigo-500",
      iconWrap: "bg-indigo-500/10",
      iconTone: "text-indigo-500",
      Icon: MapPin,
    },
    {
      key: "total-tasks",
      label: "Total Tasks",
      value: data?.total_works ?? 0,
      href: buildUrl("/dashboard/plans"),
      accent: "bg-emerald-500",
      iconWrap: "bg-emerald-500/10",
      iconTone: "text-emerald-500",
      Icon: CheckSquare,
    },
  ];

  const totalExpenseCount = data?.expense_all_count ?? 0;
  const totalExpenseAmount = data?.expense_all_amount ?? 0;
  const submittedCount = data?.expense_submitted_count ?? data?.expense_pending_approval ?? 0;
  const submittedAmount = data?.expense_submitted_amount ?? 0;
  const authorizedCount = data?.expense_authorized_count ?? 0;
  const authorizedAmount = data?.expense_authorized_amount ?? 0;
  const approvedCount = data?.expense_approved_count ?? 0;
  const approvedAmount = data?.expense_approved_amount ?? data?.expense_total ?? 0;

  const expenseCards: StatCard[] = [
    {
      key: "exp-total",
      label: "Total Expenses",
      value: `₹${formatMoney(totalExpenseAmount)}`,
      sub: `${totalExpenseCount} claims`,
      href: buildUrl("/dashboard/expenses"),
      accent: "bg-sky-500",
      iconWrap: "bg-sky-500/10",
      iconTone: "text-sky-500",
      Icon: IndianRupee,
    },
    {
      key: "exp-submitted",
      label: "Submitted",
      value: `₹${formatMoney(submittedAmount)}`,
      sub: `${submittedCount} claims`,
      href: buildUrl("/dashboard/expenses", "status=submitted"),
      accent: "bg-amber-500",
      iconWrap: "bg-amber-500/10",
      iconTone: "text-amber-500",
      Icon: Clock,
    },
    {
      key: "exp-authorized",
      label: "Authorized",
      value: `₹${formatMoney(authorizedAmount)}`,
      sub: `${authorizedCount} claims`,
      href: buildUrl("/dashboard/expenses", "status=authorized"),
      accent: "bg-indigo-500",
      iconWrap: "bg-indigo-500/10",
      iconTone: "text-indigo-500",
      Icon: ShieldCheck,
    },
    {
      key: "exp-approved",
      label: "Approved",
      value: `₹${formatMoney(approvedAmount)}`,
      sub: `${approvedCount} claims`,
      href: buildUrl("/dashboard/expenses", "status=approved"),
      accent: "bg-emerald-500",
      iconWrap: "bg-emerald-500/10",
      iconTone: "text-emerald-500",
      Icon: CheckCircle,
    },
  ];

  const trend = data?.monthly_trend ?? [];
  const expenseTrend = data?.expense_monthly_trend ?? [];

  return (
    <div className="space-y-3 font-sans w-full">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              {meta.title}
            </h3>
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
              {meta.tag}
            </span>
          </div>
          <p className="text-xs text-muted mt-0.5">{meta.subtitle}</p>
        </div>
        <Link
          href={buildUrl("/dashboard/plans")}
          className="text-xs font-semibold text-primary hover:underline active:scale-95 transition"
        >
          View plans →
        </Link>
      </div>

      {/* 1. Total Plans & Plan Type Distribution */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 w-full">
        {planCards.map((card) => (
          <StatCardTile key={card.key} card={card} loading={loading} />
        ))}
      </div>

      {/* 2. Individual Counts: Total Visits & Total Tasks */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 w-full">
        {activityCards.map((card) => (
          <StatCardTile key={card.key} card={card} loading={loading} />
        ))}
      </div>

      {/* 3. Expenses: Total, Submitted, Authorized, Approved (Count & Value) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 w-full">
        {expenseCards.map((card) => (
          <StatCardTile key={card.key} card={card} loading={loading} />
        ))}
      </div>

      {trend.length > 0 ? (
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Monthly Plan Trend
          </div>
          <div className="flex flex-wrap gap-2">
            {trend.map((m) => (
              <div
                key={`${m.year}-${m.month}`}
                className="rounded-lg bg-surface-muted px-2.5 sm:px-3 py-1.5 text-xs"
              >
                <span className="font-medium text-foreground">
                  {m.year}-{String(m.month).padStart(2, "0")}
                </span>
                <span className="ml-2 tabular-nums text-muted font-bold">{m.count} plans</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {expenseTrend.length > 0 ? (
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Monthly Approved Expenses
          </div>
          <div className="flex flex-wrap gap-2">
            {expenseTrend.map((m) => (
              <div
                key={`exp-${m.year}-${m.month}`}
                className="rounded-lg bg-emerald-500/10 px-2.5 sm:px-3 py-1.5 text-xs"
              >
                <span className="font-medium text-foreground">
                  {m.year}-{String(m.month).padStart(2, "0")}
                </span>
                <span className="ml-2 tabular-nums text-emerald-500 font-bold">
                  ₹{formatMoney(m.amount)}
                </span>
                <span className="ml-1 text-muted">({m.count} claims)</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
