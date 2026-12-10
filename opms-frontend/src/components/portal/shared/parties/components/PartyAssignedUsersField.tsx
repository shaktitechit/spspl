"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, Users, X } from "lucide-react";

import { useListUsersQuery } from "@/store/api";
import { pickUsersList } from "@/components/portal/shared/lib/userDisplay";

export type PortalUserOption = {
  _id: string;
  name: string;
  email: string;
  department: string;
  is_active: boolean;
};

/** Extract deduplicated user ID strings from raw `party.assigned_users` (populated or raw IDs). */
export function extractAssignedUserIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    let id = "";
    if (typeof item === "string") {
      id = item.trim();
    } else if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      id = String(o._id ?? o.id ?? "").trim();
    }
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** Normalize raw `useListUsersQuery` payload into typed active portal user options. */
export function normalizePortalUsers(raw: unknown): PortalUserOption[] {
  const list = pickUsersList(raw);
  const out: PortalUserOption[] = [];
  const seen = new Set<string>();
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const id = String(o._id ?? o.id ?? "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const dept =
      typeof o.department === "string"
        ? o.department
        : o.department && typeof o.department === "object"
        ? String((o.department as Record<string, unknown>).code ?? (o.department as Record<string, unknown>).name ?? "")
        : "";
    out.push({
      _id: id,
      name: typeof o.name === "string" && o.name.trim() ? o.name.trim() : typeof o.email === "string" ? o.email : id,
      email: typeof o.email === "string" ? o.email.trim() : "",
      department: dept.trim(),
      is_active: o.is_active !== false,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export type PartyAssignedUsersFieldProps = {
  value: string[];
  onChange: (userIds: string[]) => void;
  label?: string;
  labelClass?: string;
  disabled?: boolean;
  enabled?: boolean;
  placeholder?: string;
};

const DEPT_FILTERS = ["all", "sales", "admin", "finance", "account", "dispatch"] as const;

export function PartyAssignedUsersField({
  value,
  onChange,
  label = "Assigned Portal Users",
  labelClass = "text-xs font-medium text-slate-700 dark:text-slate-300",
  disabled = false,
  enabled = true,
  placeholder = "Select one or more portal users...",
}: PartyAssignedUsersFieldProps) {
  const { data: usersRaw, isLoading } = useListUsersQuery(undefined, { skip: !enabled });
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState<string>("all");
  const containerRef = useRef<HTMLDivElement>(null);

  const allUsers = useMemo(() => normalizePortalUsers(usersRaw), [usersRaw]);
  const activeUsers = useMemo(() => allUsers.filter((u) => u.is_active), [allUsers]);

  const userById = useMemo(() => {
    const map = new Map<string, PortalUserOption>();
    for (const u of allUsers) map.set(u._id, u);
    return map;
  }, [allUsers]);

  const selectedSet = useMemo(() => new Set(value), [value]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeUsers.filter((u) => {
      if (deptFilter !== "all" && u.department.toLowerCase() !== deptFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [activeUsers, search, deptFilter]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggleUser = (id: string) => {
    if (disabled) return;
    if (selectedSet.has(id)) {
      onChange(value.filter((v) => v !== id));
    } else {
      onChange([...value, id]);
    }
  };

  const removeUser = (id: string) => {
    if (disabled) return;
    onChange(value.filter((v) => v !== id));
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label ? (
        <div className="flex items-center justify-between gap-2">
          <label className={labelClass}>{label}</label>
          {value.length > 0 && !disabled ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
            >
              Clear all ({value.length})
            </button>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full min-h-[38px] items-center justify-between gap-2 rounded-lg border border-slate-200/95 bg-white px-3 py-1.5 text-left text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50"
      >
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {value.length === 0 ? (
            <span className="flex items-center gap-1.5 text-xs text-slate-400">
              <Users className="h-3.5 w-3.5" />
              {isLoading ? "Loading portal users..." : placeholder}
            </span>
          ) : (
            value.map((id) => {
              const u = userById.get(id);
              const displayName = u?.name ?? id;
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30"
                >
                  <span className="max-w-[140px] truncate">{displayName}</span>
                  {u?.department ? (
                    <span className="text-[10px] uppercase tracking-wide text-blue-500 dark:text-blue-400">
                      ({u.department})
                    </span>
                  ) : null}
                  {!disabled ? (
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`Remove ${displayName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeUser(id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          removeUser(id);
                        }
                      }}
                      className="ml-0.5 rounded hover:bg-blue-200/60 dark:hover:bg-blue-500/30 p-0.5 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </span>
                  ) : null}
                </span>
              );
            })
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && !disabled ? (
        <div className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-white/15 dark:bg-slate-900">
          <div className="border-b border-slate-100 p-2 space-y-2 dark:border-white/10">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, department..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
                autoFocus
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {DEPT_FILTERS.map((dept) => {
                const active = deptFilter === dept;
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => setDeptFilter(dept)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition cursor-pointer ${
                      active
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                    }`}
                  >
                    {dept === "all" ? "All" : dept.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
            {isLoading ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">Loading users...</div>
            ) : filteredUsers.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                No matching portal users found.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = selectedSet.has(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => toggleUser(u._id)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition cursor-pointer ${
                      isSelected
                        ? "bg-blue-50/70 dark:bg-blue-500/10"
                        : "hover:bg-slate-50 dark:hover:bg-white/5"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {u.name}
                        </span>
                        {u.department ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600 dark:bg-white/10 dark:text-slate-300">
                            {u.department}
                          </span>
                        ) : null}
                      </div>
                      {u.email ? (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {u.email}
                        </div>
                      ) : null}
                    </div>
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        isSelected
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-300 dark:border-white/20"
                      }`}
                    >
                      {isSelected ? <Check className="h-3 w-3" /> : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
