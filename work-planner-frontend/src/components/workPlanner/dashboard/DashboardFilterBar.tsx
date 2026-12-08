"use client";

import { useMemo } from "react";
import { Building2, User, Users } from "lucide-react";
import { useGetUsersQuery } from "@/store/api/authApiSlice";
import { useGetMyTeamQuery } from "@/store/api/workPlannerApiSlice";
import {
  hasWorkPlannerPortalAccess,
  isWpAdmin,
  isWpElevated,
  readSessionFromStorage,
} from "@/utils/authStorage";
import type { AuthUser } from "@/types/workPlanner";
import { DashboardDateFilter } from "./DashboardDateFilter";
import type { DashboardScope, DateRange } from "./types";

export function getAllowedScopesForUser(
  user: AuthUser | null | undefined
): Array<{ id: DashboardScope; label: string }> {
  if (isWpAdmin(user)) {
    return [
      { id: "organization", label: "Organization" },
      { id: "team", label: "Team" },
      { id: "mine", label: "My" },
    ];
  }
  if (isWpElevated(user)) {
    return [
      { id: "team", label: "Team" },
      { id: "mine", label: "My" },
    ];
  }
  return [{ id: "mine", label: "My" }];
}

export function getDefaultScopeForUser(user: AuthUser | null | undefined): DashboardScope {
  if (isWpAdmin(user)) return "organization";
  if (isWpElevated(user)) return "team";
  return "mine";
}

type MemberOption = {
  id: string;
  name: string;
};

export type DashboardFilterBarProps = {
  scope: DashboardScope;
  onScopeChange: (scope: DashboardScope) => void;
  salesUser: string;
  onSalesUserChange: (salesUser: string) => void;
  onDateRangeChange: (range: DateRange) => void;
};

export function DashboardFilterBar({
  scope,
  onScopeChange,
  salesUser,
  onSalesUserChange,
  onDateRangeChange,
}: DashboardFilterBarProps) {
  const user = readSessionFromStorage()?.user;
  const adminRole = isWpAdmin(user);
  const elevatedRole = isWpElevated(user);
  const currentUserId = String(user?._id || (user as { id?: string })?.id || "");

  const allowedScopes = useMemo(() => getAllowedScopesForUser(user), [user]);

  const { data: usersData } = useGetUsersQuery(undefined, { skip: !adminRole });
  const { data: myTeamData } = useGetMyTeamQuery(undefined, {
    skip: adminRole || !elevatedRole,
  });

  const memberOptions = useMemo<MemberOption[]>(() => {
    if (!elevatedRole || scope === "mine") return [];

    const list: MemberOption[] = [];
    const seen = new Set<string>();

    const addUser = (u: any) => {
      if (!u) return;
      const id = String(u._id || u.id || "");
      if (!id || seen.has(id)) return;
      if (scope === "team" && id === currentUserId) return;
      seen.add(id);
      list.push({
        id,
        name: u.name || u.email || "Unknown User",
      });
    };

    if (adminRole) {
      if (Array.isArray(usersData)) {
        usersData.filter((u) => hasWorkPlannerPortalAccess(u)).forEach(addUser);
      }
    } else if (Array.isArray(myTeamData?.members)) {
      myTeamData.members.forEach(addUser);
    }

    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [elevatedRole, adminRole, scope, usersData, myTeamData, currentUserId]);

  const handleScopeSelect = (nextScope: DashboardScope) => {
    onScopeChange(nextScope);
    if (salesUser !== "all") {
      onSalesUserChange("all");
    }
  };

  const ScopeIcon =
    scope === "organization" ? Building2 : scope === "team" ? Users : User;

  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4 shadow-xs space-y-3.5">
      {/* Top Row: Scope Selector + Member Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ScopeIcon className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Dashboard Scope
            </h4>
            <p className="text-[11px] text-muted">
              {scope === "organization"
                ? "Organization-wide work plans, visits, tasks & expenses"
                : scope === "team"
                ? "Team members' work plans, visits, tasks & expenses"
                : "Your personal work plans, visits, tasks & expenses"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Role-based Scope Segmented Control */}
          {allowedScopes.length > 1 ? (
            <div
              role="group"
              aria-label="Dashboard scope filter"
              className="inline-flex rounded-xl border border-border bg-surface-muted p-0.5 text-xs"
            >
              {allowedScopes.map((opt) => {
                const active = scope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleScopeSelect(opt.id)}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer ${
                      active
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted px-3 py-1.5 text-xs font-semibold text-foreground">
              <User className="h-3.5 w-3.5 text-primary" />
              My Scope
            </span>
          )}

          {/* Member Filter (for Organization / Team scopes) */}
          {elevatedRole && scope !== "mine" && memberOptions.length > 0 && (
            <select
              aria-label="Filter by member"
              value={salesUser}
              onChange={(e) => onSalesUserChange(e.target.value)}
              className="rounded-xl border border-border bg-surface-muted px-3 py-1.5 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 min-w-[170px]"
            >
              <option value="all">
                {scope === "organization" ? "All Organization Members" : "All Team Members"}
              </option>
              {memberOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Bottom Row: Embedded Date Filter */}
      <DashboardDateFilter embedded onChange={onDateRangeChange} />
    </div>
  );
}

export default DashboardFilterBar;
