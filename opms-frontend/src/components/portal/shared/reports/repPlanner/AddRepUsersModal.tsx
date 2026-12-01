"use client";

import React, { useState, useMemo, useEffect } from "react";
import { Search, UserPlus, X, Check, Loader2, Users } from "lucide-react";
import {
  useGetEligibleRepUsersQuery,
  useAddRepProjectionUsersMutation,
} from "@/store/api";

interface AddRepUsersModalProps {
  isOpen: boolean;
  financialYear: string;
  onClose: () => void;
}

const DEPARTMENT_LABELS: Record<string, string> = {
  sales: "Sales",
  coordinator: "Coordinator",
  admin: "Admin",
  super_admin: "Super Admin",
  finance: "Finance",
  account: "Accounts",
  dispatch: "Dispatch",
};

function formatDepartment(dept?: string): string {
  if (!dept) return "Other";
  const key = dept.toLowerCase();
  return DEPARTMENT_LABELS[key] || dept.replace(/_/g, " ");
}

export function AddRepUsersModal({
  isOpen,
  financialYear,
  onClose,
}: AddRepUsersModalProps) {
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const { data, isFetching } = useGetEligibleRepUsersQuery(
    { financialYear },
    { skip: !isOpen },
  );
  const [addUsers, { isLoading: isSubmitting }] =
    useAddRepProjectionUsersMutation();

  const users = useMemo(() => data?.users || [], [data]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    users.forEach((u) => {
      if (u.department) set.add(u.department.toLowerCase());
    });
    return Array.from(set).sort((a, b) => {
      if (a === "sales") return -1;
      if (b === "sales") return 1;
      return a.localeCompare(b);
    });
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (
        departmentFilter !== "all" &&
        (u.department || "").toLowerCase() !== departmentFilter
      ) {
        return false;
      }
      if (q) {
        const matchName = u.name.toLowerCase().includes(q);
        const matchEmail = (u.email || "").toLowerCase().includes(q);
        const matchDept = (u.department || "").toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchDept) return false;
      }
      return true;
    });
  }, [users, search, departmentFilter]);

  const selectableFilteredUsers = useMemo(
    () => filteredUsers.filter((u) => !u.isAdded),
    [filteredUsers],
  );

  const toggleUser = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      selectableFilteredUsers.forEach((u) => next.add(u.id));
      return next;
    });
  };

  const handleSelectAllSales = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      users.forEach((u) => {
        if (!u.isAdded && (u.department || "").toLowerCase() === "sales") {
          next.add(u.id);
        }
      });
      return next;
    });
  };

  const handleSubmit = async () => {
    if (selectedIds.size === 0) return;
    try {
      await addUsers({
        financialYear,
        userIds: Array.from(selectedIds),
      }).unwrap();
      onClose();
    } catch {
      // mutationToastMiddleware surfaces API error toast
    }
  };

  if (!isOpen) return null;

  const addedCount = users.filter((u) => u.isAdded).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border bg-surface-muted/40 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UserPlus className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Add Users to Sales Rep Projections
                </h2>
                <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                  FY {financialYear}
                </span>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Selected users will appear in both Sales Rep Projections and Sales Rep Performance for FY {financialYear}.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted transition hover:bg-surface-muted hover:text-slate-900 dark:hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Search + Department Filters */}
        <div className="flex flex-col gap-2.5 border-b border-border px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted" />
              <input
                type="text"
                autoFocus
                placeholder="Search active users by name, email, or department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface-muted/60 pl-8 pr-3 text-xs text-slate-900 placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-1 focus:ring-primary dark:text-slate-100"
              />
            </div>

            <button
              type="button"
              onClick={handleSelectAllSales}
              className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-slate-700 transition hover:bg-surface-muted dark:text-slate-300"
              title="Select all unadded users from the Sales department"
            >
              Select All Sales
            </button>

            {selectableFilteredUsers.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-slate-700 transition hover:bg-surface-muted dark:text-slate-300"
              >
                Select Visible ({selectableFilteredUsers.length})
              </button>
            )}
          </div>

          {/* Department filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDepartmentFilter("all")}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                departmentFilter === "all"
                  ? "bg-primary text-white"
                  : "bg-surface-muted text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              All Departments ({users.length})
            </button>
            {departments.map((dept) => {
              const count = users.filter(
                (u) => (u.department || "").toLowerCase() === dept,
              ).length;
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setDepartmentFilter(dept)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize transition ${
                    departmentFilter === dept
                      ? "bg-primary text-white"
                      : "bg-surface-muted text-muted hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  {formatDepartment(dept)} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Users List */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {isFetching ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span>Loading active users...</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-muted">
              <Users className="size-7 opacity-40" />
              <span>No active users match your filter.</span>
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-lg border border-border">
              {filteredUsers.map((user) => {
                const isSelected = selectedIds.has(user.id);
                return (
                  <label
                    key={user.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                      user.isAdded
                        ? "bg-surface-muted/40 opacity-70 cursor-not-allowed"
                        : isSelected
                          ? "bg-primary/5 cursor-pointer"
                          : "hover:bg-surface-muted/50 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        disabled={user.isAdded || isSubmitting}
                        checked={user.isAdded || isSelected}
                        onChange={() => toggleUser(user.id)}
                        className="size-4 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {user.name}
                          </span>
                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-600 dark:text-slate-300 shrink-0">
                            {formatDepartment(user.department)}
                          </span>
                        </div>
                        {user.email && (
                          <div className="truncate text-[11px] text-muted">
                            {user.email}
                          </div>
                        )}
                      </div>
                    </div>

                    {user.isAdded ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                        <Check className="size-3" />
                        Already Added
                      </span>
                    ) : isSelected ? (
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary shrink-0">
                        Selected
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-muted/40 px-5 py-3">
          <div className="flex items-center gap-3 text-xs text-muted">
            <span>
              <strong className="text-slate-900 dark:text-slate-100">
                {selectedIds.size}
              </strong>{" "}
              to add
            </span>
            <span>•</span>
            <span>{addedCount} already in FY {financialYear}</span>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-primary underline hover:opacity-80"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-8 rounded-lg border border-border bg-card px-3 text-xs font-medium text-slate-700 transition hover:bg-surface-muted dark:text-slate-300 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmitting || selectedIds.size === 0}
              onClick={handleSubmit}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Adding...</span>
                </>
              ) : (
                <>
                  <UserPlus className="size-3.5" />
                  <span>
                    Add {selectedIds.size > 0 ? `${selectedIds.size} ` : ""}
                    {selectedIds.size === 1 ? "User" : "Users"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
