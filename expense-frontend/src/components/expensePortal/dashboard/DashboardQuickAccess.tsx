"use client";

import React from "react";
import Link from "next/link";
import {
  Clock,
  ShieldCheck,
  Scale,
  Users,
  Settings,
  ArrowRight,
  AlertTriangle,
  BadgeAlert,
} from "lucide-react";
import type { ExpenseKpiSummaryData } from "@/types/expense";
import type { DashboardScope } from "@/components/expensePortal/dashboard/DashboardHeader";

export interface DashboardQuickAccessProps {
  kpis?: ExpenseKpiSummaryData;
  activeScope: DashboardScope;
  totalUsersCount?: number;
}

export function DashboardQuickAccess({
  kpis,
  activeScope,
  totalUsersCount = 0,
}: DashboardQuickAccessProps) {
  const isGlobal = activeScope === "global";

  const pendingAuthCount = kpis?.pending_authorization_count ?? (kpis?.pending_approval_claims || 0);
  const pendingApprovalCount = kpis?.pending_approval_count || 0;

  const quickAccessItems = [
    {
      id: "pending_auth",
      title: "Pending Auth",
      subtitle: "Claims Awaiting Authorization",
      description: "Inspect & authorize submitted field claims and attached visit receipts.",
      href: "/dashboard/claims?status=submitted",
      badgeCount: pendingAuthCount,
      badgeColor: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
      iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      hoverBorder: "hover:border-amber-500/50",
      icon: Clock,
    },
    {
      id: "pending_approval",
      title: "Pending Approval",
      subtitle: "Claims Awaiting Sanction",
      description: "Sanction authorized claims ready for advance recovery or payout.",
      href: "/dashboard/claims?status=authorized",
      badgeCount: pendingApprovalCount,
      badgeColor: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
      iconBg: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
      hoverBorder: "hover:border-teal-500/50",
      icon: ShieldCheck,
    },
    {
      id: "team_ledgers",
      title: isGlobal ? "All Staff Ledgers" : activeScope === "my" ? "My Passbook" : "Team Ledgers",
      subtitle: "Passbooks & Running Ledgers",
      description: "Running debits, credits, unspent advances, and passbook statements.",
      href: "/dashboard/ledgers",
      badgeCount: null,
      badgeColor: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
      iconBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
      hoverBorder: "hover:border-purple-500/50",
      icon: Scale,
    },
    {
      id: "users_directory",
      title: isGlobal ? "Portal Users" : "Team Users",
      subtitle: isGlobal ? "Work Planner Users" : "Reporting Team Roster",
      description: isGlobal
        ? "Active field staff who submit daily expenses through Work Planner."
        : "Field staff and executives directly mapped under your supervision.",
      href: isGlobal ? "/dashboard/users" : "/dashboard/my-team",
      badgeCount: totalUsersCount > 0 ? totalUsersCount : null,
      badgeColor: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
      iconBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
      hoverBorder: "hover:border-blue-500/50",
      icon: Users,
    },
    {
      id: "settings",
      title: "Settings",
      subtitle: "Portal Configuration",
      description: "Company letterhead, signature styles, thresholds, and operational rules.",
      href: "/dashboard/settings",
      badgeCount: null,
      badgeColor: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
      iconBg: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
      hoverBorder: "hover:border-slate-500/50",
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-muted flex items-center gap-2">
          <span>Quick Access Desks</span>
        </h2>
        <span className="text-xs text-muted">Direct operational shortcuts</span>
      </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
        {quickAccessItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              className={`group relative flex flex-col justify-between rounded-2xl border border-border bg-card p-4 shadow-xs transition-all hover:shadow-md ${item.hoverBorder} cursor-pointer`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.iconBg} group-hover:scale-105 transition-transform`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>

                  {item.badgeCount !== null && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black border ${item.badgeColor}`}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors flex items-center justify-between">
                    <span>{item.title}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                  </h3>
                  <p className="text-[11px] font-medium text-primary/80 mt-0.5">
                    {item.subtitle}
                  </p>
                  <p className="text-[11px] text-muted line-clamp-2 mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-border/40 text-[10px] font-bold text-muted group-hover:text-foreground transition-colors flex items-center justify-between">
                <span>Open module</span>
                <span>&rarr;</span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
