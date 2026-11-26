"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  Briefcase,
  GitBranch,
  ShieldCheck,
  Receipt,
  Wallet,
  Scale,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Mail,
  Building,
  Phone,
  RefreshCw,
} from "lucide-react";
import { useGetMyTeamQuery } from "@/store/api/expenseApiSlice";
import { formatCurrency } from "@/components/expensePortal/shared/workPlanUtils";
import { useExpenseRole } from "@/context/ExpenseRoleContext";

export function MyTeamPage() {
  const { data: teamData, isLoading, refetch, isFetching } = useGetMyTeamQuery();
  const { activeDesk, isManager, isCoordinator, isAdmin } = useExpenseRole();

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  const members: any[] = useMemo(() => {
    if (!teamData) return [];
    if (Array.isArray((teamData as any)?.members)) return (teamData as any).members;
    if (Array.isArray((teamData as any)?.team)) return (teamData as any).team;
    if (Array.isArray((teamData as any)?.data?.members)) return (teamData as any).data.members;
    if (Array.isArray((teamData as any)?.data?.team)) return (teamData as any).data.team;
    return [];
  }, [teamData]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (roleFilter !== "all" && m.role !== roleFilter && m.wp_role !== roleFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const name = (m.name || "").toLowerCase();
      const email = (m.email || "").toLowerCase();
      const dept = (m.department || "").toLowerCase();
      return name.includes(q) || email.includes(q) || dept.includes(q);
    });
  }, [members, roleFilter, searchQuery]);

  // Aggregate Metrics
  const totalSubordinates = members.length;
  const pendingAuthorizationsCount = members.reduce(
    (sum, m) => sum + Number(m.pending_claims_count ?? m.pending_authorization_claims ?? 0),
    0
  );
  const pendingAuthorizationsAmount = members.reduce(
    (sum, m) => sum + Number(m.pending_claims_amount ?? m.pending_authorization_amount ?? 0),
    0
  );
  const activeAdvancesBalance = members.reduce(
    (sum, m) => sum + Number(m.active_advances_amount ?? m.active_advance_balance ?? 0),
    0
  );

  return (
    <div className="space-y-4 font-sans w-full max-w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-4 rounded-2xl border border-border shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-foreground">My Team</h1>
            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-400 dark:border-indigo-800">
              {activeDesk === "manager" ? "Manager Line Desk" : activeDesk === "coordinator" ? "Coordinator Desk" : "Supervisor View"}
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-muted mt-0.5">
            Supervise team members reporting to you, review pending expense authorizations, and inspect running ledgers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin text-primary" : "text-muted"}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Reporting Members</span>
            <div className="rounded-xl bg-indigo-500/10 p-2 text-indigo-600 dark:text-indigo-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground">{totalSubordinates}</span>
            <span className="text-xs text-muted">staff</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Pending Authorizations</span>
            <div className="rounded-xl bg-amber-500/10 p-2 text-amber-600 dark:text-amber-400">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground">{pendingAuthorizationsCount}</span>
            <span className="text-xs text-muted">claims</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Pending Claims Amount</span>
            <div className="rounded-xl bg-amber-500/10 p-2 text-amber-600 dark:text-amber-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground">{formatCurrency(pendingAuthorizationsAmount)}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Active Advances Balance</span>
            <div className="rounded-xl bg-purple-500/10 p-2 text-purple-600 dark:text-purple-400">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground">{formatCurrency(activeAdvancesBalance)}</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-2xl border border-border">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or department..."
            className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-1.5 text-xs text-foreground placeholder-muted outline-none focus:border-indigo-500 transition"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-border bg-surface-muted p-1 text-xs">
            {["all", "manager", "coordinator", "executive"].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`rounded-lg px-3 py-1 font-semibold uppercase text-[10px] tracking-wider transition cursor-pointer ${
                  roleFilter === r
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {r === "all" ? "All Roles" : r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Members List */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-muted">
            <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase text-foreground">
              <tr>
                <th className="px-4 py-3">Team Member</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3 text-right">Pending Authorizations</th>
                <th className="px-4 py-3 text-right">Pending Amount</th>
                <th className="px-4 py-3 text-right">Active Advances</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted">
                    Loading your team structure...
                  </td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted">
                    {searchQuery ? "No team members matching your search filter." : "No team members currently report to your profile."}
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => {
                  const mId = String(member._id || member.id);
                  const roleName = member.role || member.wp_role || "executive";
                  const pendingCount = Number(member.pending_claims_count ?? member.pending_authorization_claims ?? 0);
                  const pendingAmt = Number(member.pending_claims_amount ?? member.pending_authorization_amount ?? 0);
                  const advAmt = Number(member.active_advances_amount ?? member.active_advance_balance ?? 0);

                  return (
                    <tr key={mId} className="hover:bg-surface-muted/30 transition">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold text-xs">
                            {(member.name || "U").substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-foreground text-xs block">
                              {member.name}
                            </span>
                            <span className="text-[10px] text-muted flex items-center gap-1 mt-0.5">
                              <Mail className="h-3 w-3" />
                              <span>{member.email}</span>
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                        {member.department || "Sales"}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            roleName === "coordinator"
                              ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20"
                              : "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20"
                          }`}
                        >
                          {roleName}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {pendingCount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-extrabold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                            {pendingCount} Pending
                          </span>
                        ) : (
                          <span className="text-muted text-[11px]">0</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                        {pendingAmt > 0 ? (
                          <span className="text-amber-700 dark:text-amber-400">
                            {formatCurrency(pendingAmt)}
                          </span>
                        ) : (
                          <span className="text-muted text-[11px]">₹0.00</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right font-bold text-purple-600 dark:text-purple-400 whitespace-nowrap">
                        {advAmt > 0 ? formatCurrency(advAmt) : "—"}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {pendingCount > 0 && (
                            <Link
                              href={`/dashboard/claims?sales_user=${mId}&status=submitted`}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 transition"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              <span>Authorize ({pendingCount})</span>
                            </Link>
                          )}

                          <Link
                            href={`/dashboard/ledgers/${mId}/passbook-ledger`}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-foreground hover:border-primary/40 transition"
                            title="View Passbook & Running Ledger"
                          >
                            <Scale className="h-3 w-3 text-primary" />
                            <span>Ledger</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
