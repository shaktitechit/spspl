"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import type { ProjectionMode } from "../types/projectionsAchievements.types";
import { formatINR } from "./SheetCell";

export const REPORT_ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  coordinator: "Coordinator",
  finance: "Finance",
  account: "Accounts",
  super_admin: "Super Admin",
};

export interface ReportKpiSummary {
  mode: ProjectionMode;
  revenueLabel: string;
  revenue: number;
  volumeLabel: string;
  volume: number;
  entityLabel: string;
  entityValue: string;
}

interface ReportPageHeaderProps {
  title: string;
  role: string;
  subtitle: string;
  isFetching: boolean;
  icon: React.ReactNode;
  iconWrapperClassName?: string;
  kpis: ReportKpiSummary;
}

/** Shared top header and mode-aware KPI cards for Projections and Achievements pages. */
export function ReportPageHeader({
  title,
  role,
  subtitle,
  isFetching,
  icon,
  iconWrapperClassName = "bg-emerald-600/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400",
  kpis,
}: ReportPageHeaderProps) {
  const roleLabel = REPORT_ROLE_LABELS[role] ?? role;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
      <div>
        <div className="flex items-center gap-2">
          <div
            className={`flex size-9 items-center justify-center rounded-lg ${iconWrapperClassName}`}
          >
            {icon}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                {title}
              </h1>
              <span className="rounded-md bg-primary-muted px-2 py-0.5 text-xs font-semibold text-primary">
                {roleLabel}
              </span>
              {isFetching && (
                <span className="flex items-center gap-1 text-[11px] text-muted animate-pulse font-medium">
                  <Loader2 className="size-3 animate-spin text-primary" />
                  Syncing...
                </span>
              )}
            </div>
            <p className="text-xs text-muted sm:text-sm">{subtitle}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {kpis.mode === "value" ? (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-2xs">
            <div className="size-2 rounded-full bg-emerald-500" />
            <div className="flex flex-col text-left">
              <span className="text-[10px] text-muted uppercase font-semibold">
                {kpis.revenueLabel}
              </span>
              <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                {formatINR(kpis.revenue)}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-2xs">
            <div className="size-2 rounded-full bg-blue-500" />
            <div className="flex flex-col text-left">
              <span className="text-[10px] text-muted uppercase font-semibold">
                {kpis.volumeLabel}
              </span>
              <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                {kpis.volume.toLocaleString("en-IN")} units
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-2xs">
          <div className="size-2 rounded-full bg-purple-500" />
          <div className="flex flex-col text-left">
            <span className="text-[10px] text-muted uppercase font-semibold">
              {kpis.entityLabel}
            </span>
            <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
              {kpis.entityValue}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
