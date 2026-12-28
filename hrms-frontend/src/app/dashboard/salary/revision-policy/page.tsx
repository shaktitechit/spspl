"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BadgePercent, Check, Plus, Save, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useDecideSalaryRevisionMutation,
  useGetSalaryRevisionPolicyQuery,
  useGetSalaryRevisionsQuery,
  useUpdateSalaryRevisionPolicyMutation,
} from "@/store/api/salaryApiSlice";
import type { SalaryRevisionPolicy } from "@/types/hrms";

export default function SalaryRevisionPolicyPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: policyRes } = useGetSalaryRevisionPolicyQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const { data: revisionsRes, isLoading: revLoading } = useGetSalaryRevisionsQuery(
    workspaceId || "",
    { skip: !workspaceId }
  );
  const [updatePolicy, { isLoading: saving }] = useUpdateSalaryRevisionPolicyMutation();
  const [decideRevision] = useDecideSalaryRevisionMutation();

  const [policy, setPolicy] = useState<Omit<SalaryRevisionPolicy, "workspaceId">>({
    enabled: true,
    requireApproval: true,
    approvalLevels: [{ level: 1, role: "HR Manager" }],
    effectiveDateRule: "next_month",
    autoApplyArrears: true,
    minMonthsBetweenRevisions: 6,
    notifyEmployeeOnApproval: true,
  });

  useEffect(() => {
    const p = policyRes?.data;
    if (p) {
      setPolicy({
        enabled: p.enabled,
        requireApproval: p.requireApproval,
        approvalLevels: p.approvalLevels?.length
          ? p.approvalLevels
          : [{ level: 1, role: "HR Manager" }],
        effectiveDateRule: p.effectiveDateRule,
        autoApplyArrears: p.autoApplyArrears,
        minMonthsBetweenRevisions: p.minMonthsBetweenRevisions,
        notifyEmployeeOnApproval: p.notifyEmployeeOnApproval,
      });
    }
  }, [policyRes]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const revisions = revisionsRes?.data ?? [];
  const pendingCount = revisions.filter((r) => r.status === "pending").length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      await updatePolicy({ workspaceId, body: policy }).unwrap();
      toast.success("Salary revision approval policy saved");
    } catch {
      toast.error("Failed to save policy");
    }
  };

  const addApprovalLevel = () => {
    setPolicy((p) => ({
      ...p,
      approvalLevels: [
        ...p.approvalLevels,
        { level: p.approvalLevels.length + 1, role: "Finance Head" },
      ],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/payroll"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Payroll</span>
          </Link>
          <h1 className="text-lg font-bold text-foreground">Salary Revision Approval Policy</h1>
          <p className="text-xs text-muted">
            Configure multi-level approval workflows, effective date rules, and review pending
            salary revisions.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Approval Workflow</span>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {policy.approvalLevels.length} Level(s)
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {policy.requireApproval ? "Approval required" : "Auto-approved"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Pending Revisions</span>
            <BadgePercent className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{pendingCount}</p>
          <p className="mt-1 text-[11px] text-muted">{revisions.length} total requests</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Cooldown Period</span>
            <BadgePercent className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {policy.minMonthsBetweenRevisions} mos
          </p>
          <p className="mt-1 text-[11px] text-muted">
            Arrears: {policy.autoApplyArrears ? "Auto-applied" : "Manual"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Policy Form */}
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-bold text-foreground">Policy Rules</h2>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save Policy"}</span>
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3 cursor-pointer">
              <span className="font-semibold text-foreground">
                Require Approval for Salary Revisions
              </span>
              <input
                type="checkbox"
                checked={policy.requireApproval}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, requireApproval: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3 cursor-pointer">
              <span className="font-semibold text-foreground">
                Auto-Apply Arrears for Backdated Revisions
              </span>
              <input
                type="checkbox"
                checked={policy.autoApplyArrears}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, autoApplyArrears: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3 cursor-pointer">
              <span className="font-semibold text-foreground">
                Notify Employee Upon Approval
              </span>
              <input
                type="checkbox"
                checked={policy.notifyEmployeeOnApproval}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, notifyEmployeeOnApproval: e.target.checked }))
                }
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Effective Date Rule
              </label>
              <select
                value={policy.effectiveDateRule}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    effectiveDateRule: e.target.value as SalaryRevisionPolicy["effectiveDateRule"],
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="immediate">Immediate</option>
                <option value="next_month">1st of Next Month</option>
                <option value="custom">Custom Date</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Min Months Between Revisions
              </label>
              <input
                type="number"
                min={0}
                value={policy.minMonthsBetweenRevisions}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    minMonthsBetweenRevisions: Number(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">Approval Chain</span>
              <button
                type="button"
                onClick={addApprovalLevel}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Level</span>
              </button>
            </div>
            {policy.approvalLevels.map((lvl, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="rounded-lg bg-surface-muted px-2.5 py-1.5 text-[11px] font-bold text-muted">
                  L{lvl.level}
                </span>
                <input
                  type="text"
                  value={lvl.role}
                  onChange={(e) => {
                    const next = [...policy.approvalLevels];
                    next[idx] = { ...lvl, role: e.target.value };
                    setPolicy((p) => ({ ...p, approvalLevels: next }));
                  }}
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                />
              </div>
            ))}
          </div>
        </form>

        {/* Revision Requests Queue */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">
            Salary Revision Requests
          </h2>
          {revLoading ? (
            <div className="text-xs text-muted">Loading requests...</div>
          ) : revisions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
              No salary revision requests submitted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {revisions.map((r) => {
                const emp = typeof r.employeeId === "object" ? r.employeeId : null;
                return (
                  <div
                    key={r._id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-foreground">
                        {emp ? `${emp.firstName} ${emp.lastName || ""}` : "Employee"}
                      </div>
                      <div className="text-[11px] text-muted">
                        {r.currentCtc} → <strong className="text-primary">{r.proposedCtc}</strong>{" "}
                        • Effective {r.effectiveFrom}
                      </div>
                    </div>
                    {r.status === "pending" ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            workspaceId &&
                            decideRevision({ workspaceId, id: r._id, status: "approved" })
                          }
                          className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                          title="Approve"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            workspaceId &&
                            decideRevision({ workspaceId, id: r._id, status: "rejected" })
                          }
                          className="rounded-lg bg-rose-500/15 p-1.5 text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                          title="Reject"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-muted">
                        {r.status}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
