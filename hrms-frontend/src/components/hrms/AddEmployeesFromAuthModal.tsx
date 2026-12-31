"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import {
  useGetOtherWorkspaceUsersQuery,
  useImportFromAuthUsersMutation,
} from "@/store/api/employeeApiSlice";
import { useGetAuthUsersQuery } from "@/store/api/directoryApiSlice";
import type { AuthDepartment, Employee, Shift } from "@/types/hrms";

interface AddEmployeesFromAuthModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceName?: string;
  existingEmployees: Employee[];
  authDepartments: AuthDepartment[];
  shifts: Shift[];
}

export function AddEmployeesFromAuthModal({
  open,
  onClose,
  workspaceId,
  workspaceName,
  existingEmployees,
  authDepartments,
  shifts,
}: AddEmployeesFromAuthModalProps) {
  const [authSearch, setAuthSearch] = useState("");
  const [authDeptFilter, setAuthDeptFilter] = useState("all");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [batchShiftId, setBatchShiftId] = useState("");
  const [batchEmploymentType, setBatchEmploymentType] =
    useState<Employee["employmentType"]>("full_time");
  const [batchDesignation, setBatchDesignation] = useState("");

  const [importFromAuthUsers, { isLoading: importing }] = useImportFromAuthUsersMutation();

  const { data: authUsersRes, isLoading: authUsersLoading } = useGetAuthUsersQuery(
    { search: authSearch || undefined, department: authDeptFilter },
    { skip: !open }
  );
  const authUsers = authUsersRes?.data ?? [];

  const { data: otherWsUsersRes } = useGetOtherWorkspaceUsersQuery(workspaceId, {
    skip: !workspaceId || !open,
  });

  const existingAuthUserIds = useMemo(
    () => new Set(existingEmployees.map((e) => e.userId).filter(Boolean) as string[]),
    [existingEmployees]
  );

  const otherWsUserMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of otherWsUsersRes?.data ?? []) {
      if (item.userId) map.set(`id:${item.userId}`, item.workspaceName);
      if (item.email) map.set(`email:${item.email.toLowerCase()}`, item.workspaceName);
    }
    return map;
  }, [otherWsUsersRes]);

  const handleClose = () => {
    setAuthSearch("");
    setAuthDeptFilter("all");
    setSelectedUserIds([]);
    setBatchShiftId("");
    setBatchEmploymentType("full_time");
    setBatchDesignation("");
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  const toggleSelectUser = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleImportUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || selectedUserIds.length === 0) {
      toast.error("Select at least one user from Auth Service");
      return;
    }
    try {
      const res = await importFromAuthUsers({
        workspaceId,
        body: {
          userIds: selectedUserIds,
          shiftId: batchShiftId || undefined,
          employmentType: batchEmploymentType,
          designation: batchDesignation.trim() || undefined,
        },
      }).unwrap();
      const otherWsCount = res.data.skippedOtherWorkspace || 0;
      const otherNames = (res.data.skippedOtherWorkspaceDetails || [])
        .map((d) => `${d.name} (${d.workspaceName})`)
        .slice(0, 3)
        .join(", ");
      const skipMsg = res.data.skippedCount
        ? ` (${res.data.skippedCount} skipped${
            otherWsCount
              ? `; ${otherWsCount} already active in another workspace${
                  otherNames ? `: ${otherNames}` : ""
                }`
              : ""
          })`
        : "";
      toast.success(`Added ${res.data.createdCount} employee(s)${skipMsg}`);
      handleClose();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to add employees";
      toast.error(msg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Add Employees from Auth Service Users
              </h2>
              <p className="text-[11px] text-muted">
                Select users from the central Auth Service directory to onboard into{" "}
                <span className="font-semibold text-foreground">{workspaceName}</span>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleImportUsers} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {/* Filters & Batch Options */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  placeholder="Search auth users by name or email..."
                  value={authSearch}
                  onChange={(e) => setAuthSearch(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
                />
              </div>
              <select
                value={authDeptFilter}
                onChange={(e) => setAuthDeptFilter(e.target.value)}
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All Auth Departments</option>
                {authDepartments.map((d) => (
                  <option key={d._id} value={d.code}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
              <select
                value={batchShiftId}
                onChange={(e) => setBatchShiftId(e.target.value)}
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="">Default Shift</option>
                {shifts.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.startTime}-{s.endTime})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  Employment Type
                </label>
                <select
                  value={batchEmploymentType}
                  onChange={(e) =>
                    setBatchEmploymentType(e.target.value as Employee["employmentType"])
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="full_time">Full Time</option>
                  <option value="part_time">Part Time</option>
                  <option value="contract">Contract</option>
                  <option value="intern">Intern</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-foreground mb-1">
                  Default Designation (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Software Engineer"
                  value={batchDesignation}
                  onChange={(e) => setBatchDesignation(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            {/* User List */}
            <div className="max-h-80 overflow-y-auto rounded-xl border border-border divide-y divide-border">
              {authUsersLoading ? (
                <div className="p-8 text-center text-xs text-muted">
                  Loading users from auth-service...
                </div>
              ) : authUsers.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted">
                  No matching users found in auth-service.
                </div>
              ) : (
                authUsers.map((u) => {
                  const alreadyAdded = existingAuthUserIds.has(u._id);
                  const otherWorkspaceName =
                    otherWsUserMap.get(`id:${u._id}`) ||
                    (u.email ? otherWsUserMap.get(`email:${u.email.toLowerCase()}`) : undefined);
                  const isBlocked = alreadyAdded || Boolean(otherWorkspaceName);
                  const checked = selectedUserIds.includes(u._id);
                  return (
                    <label
                      key={u._id}
                      className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                        isBlocked
                          ? "opacity-50 cursor-not-allowed bg-surface-muted/30"
                          : "hover:bg-surface-muted/40 cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          disabled={isBlocked}
                          checked={checked}
                          onChange={() => toggleSelectUser(u._id)}
                          className="rounded border-border"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground truncate">{u.name}</div>
                          <div className="text-[11px] text-muted truncate">{u.email}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded-lg bg-surface-muted px-2 py-0.5 text-[10px] font-bold uppercase text-foreground">
                          {u.department || "—"}
                        </span>
                        {alreadyAdded && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                            <Check className="h-3 w-3" /> In Workspace
                          </span>
                        )}
                        {!alreadyAdded && otherWorkspaceName && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                            In: {otherWorkspaceName}
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-border px-6 py-4">
            <span className="text-[11px] text-muted">
              {selectedUserIds.length} user(s) selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={importing || selectedUserIds.length === 0}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
              >
                {importing
                  ? "Adding..."
                  : `Add ${selectedUserIds.length} Selected User(s)`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
