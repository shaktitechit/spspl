"use client";

import React from "react";
import { Globe, Users, User } from "lucide-react";
import type { AuthUser } from "@/types/workPlanner";

export type DashboardScope = "global" | "team" | "my";

export interface DashboardHeaderProps {
  user: AuthUser | null;
  activeScope: DashboardScope;
  availableScopes: DashboardScope[];
  onScopeChange?: (scope: DashboardScope) => void;
  isAdmin: boolean;
  isFinance: boolean;
  isManager: boolean;
  isCoordinator: boolean;
  totalStaffCount?: number;
}

export function DashboardHeader({
  user,
  activeScope,
  availableScopes,
  onScopeChange,
  isAdmin,
  isFinance,
  isManager,
  isCoordinator,
  totalStaffCount = 0,
}: DashboardHeaderProps) {
  const isGlobal = activeScope === "global";
  const isTeam = activeScope === "team";
  const isMy = activeScope === "my";
  const canToggleScope = availableScopes.length > 1;

  // Dynamic gradient based on primary role and scope
  const gradientClass = isGlobal
    ? isAdmin
      ? "bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-900"
      : "bg-gradient-to-r from-indigo-800 via-slate-800 to-indigo-950"
    : isTeam
    ? "bg-gradient-to-r from-teal-700 via-cyan-800 to-slate-900"
    : "bg-gradient-to-r from-slate-800 via-indigo-900 to-slate-950";

  return (
    <div
      className={`relative overflow-hidden rounded-2xl p-6 text-white shadow-xl transition-all duration-300 ${gradientClass}`}
    >
      {/* Background ambient pattern */}
      <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-white/5 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-8 right-24 h-48 w-48 rounded-full bg-teal-400/10 blur-2xl" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2">
          {/* Top Badges */}
          <div className="flex flex-wrap items-center gap-2">
            {isGlobal ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-100 backdrop-blur-md">
                <Globe className="h-3.5 w-3.5" />
                Global Scope — All Staff Financials
              </span>
            ) : isTeam ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/25 border border-teal-400/40 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-100 backdrop-blur-md">
                <Users className="h-3.5 w-3.5" />
                Team Scope — Reporting Unit Desk
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/25 border border-indigo-400/40 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-100 backdrop-blur-md">
                <User className="h-3.5 w-3.5" />
                My Scope — Personal Financials
              </span>
            )}

            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/80">
              {isAdmin
                ? "Admin Authorization & Sanction"
                : isFinance
                ? "Treasury & Ledgers"
                : isManager
                ? "Managerial Review"
                : isCoordinator
                ? "Coordinator Authorization"
                : "Operational Portal"}
            </span>

            {totalStaffCount > 0 && (
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/80">
                {totalStaffCount} {totalStaffCount === 1 ? "Staff Member" : "Active Staff"}
              </span>
            )}
          </div>

          {/* Heading */}
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Welcome back, {user?.name || "User"}!
          </h1>
          <p className="max-w-2xl text-xs sm:text-sm text-white/85 leading-relaxed">
            {isGlobal
              ? "Comprehensive financial governance across all field executives: claim verifications, two-tier authorizations, approved disbursement ledger, and running passbook positions."
              : isTeam
              ? "Dedicated managerial oversight for your assigned reporting team: audit submitted field bills, authorize visit expenses, and review live team running balances."
              : "Your personal expense claims, tour advances, reimbursements, and running passbook balance."}
          </p>
        </div>

        {/* Scope Selector (Admin: Global / Team / My; Manager & Coordinator: Team / My) */}
        {canToggleScope && (
          <div className="shrink-0 flex items-center gap-1.5 bg-white/10 backdrop-blur-md p-1.5 rounded-xl border border-white/20 self-start md:self-center">
            <span className="text-[11px] font-bold text-white/80 pl-2 pr-1">Scope:</span>
            {availableScopes.includes("global") && (
              <button
                type="button"
                onClick={() => onScopeChange?.("global")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  isGlobal
                    ? "bg-white text-emerald-950 shadow-sm"
                    : "text-white/80 hover:text-white hover:bg-white/10"
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Global</span>
              </button>
            )}
            {availableScopes.includes("team") && (
              <button
                type="button"
                onClick={() => onScopeChange?.("team")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  isTeam
                    ? "bg-white text-teal-950 shadow-sm"
                    : "text-white/80 hover:text-white hover:bg-white/10"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Team</span>
              </button>
            )}
            {availableScopes.includes("my") && (
              <button
                type="button"
                onClick={() => onScopeChange?.("my")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  isMy
                    ? "bg-white text-indigo-950 shadow-sm"
                    : "text-white/80 hover:text-white hover:bg-white/10"
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>My</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
