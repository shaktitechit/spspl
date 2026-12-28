"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, CheckCircle2, Edit3, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useCreateLeaveTypeMutation,
  useDeleteLeaveTypeMutation,
  useGetLeaveTypesQuery,
  useUpdateLeaveTypeMutation,
} from "@/store/api/leaveApiSlice";
import type { LeaveType } from "@/types/hrms";

const INITIAL_FORM = {
  name: "",
  code: "",
  annualQuota: 12,
  isPaid: true,
  accrualType: "annual" as "annual" | "monthly",
  carryForwardLimit: 0,
  encashable: false,
  requiresApproval: true,
  minNoticeDays: 0,
  maxConsecutiveDays: 0,
  description: "",
};

export default function LeavePolicyPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: leaveTypesRes, isLoading } = useGetLeaveTypesQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [createLeaveType, { isLoading: creating }] = useCreateLeaveTypeMutation();
  const [updateLeaveType, { isLoading: updating }] = useUpdateLeaveTypeMutation();
  const [deleteLeaveType] = useDeleteLeaveTypeMutation();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const leaveTypes = leaveTypesRes?.data ?? [];
  const paidCount = leaveTypes.filter((l) => l.isPaid).length;
  const totalQuota = leaveTypes.reduce((sum, l) => sum + (l.annualQuota || 0), 0);

  const resetForm = () => {
    setEditingId(null);
    setForm(INITIAL_FORM);
  };

  const startEdit = (lt: LeaveType) => {
    setEditingId(lt._id);
    setForm({
      name: lt.name,
      code: lt.code,
      annualQuota: lt.annualQuota ?? 12,
      isPaid: lt.isPaid ?? true,
      accrualType: lt.accrualType || "annual",
      carryForwardLimit: lt.carryForwardLimit ?? 0,
      encashable: Boolean(lt.encashable),
      requiresApproval: lt.requiresApproval ?? true,
      minNoticeDays: lt.minNoticeDays ?? 0,
      maxConsecutiveDays: lt.maxConsecutiveDays ?? 0,
      description: lt.description || "",
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !form.name.trim() || !form.code.trim()) return;
    try {
      if (editingId) {
        await updateLeaveType({ workspaceId, leaveTypeId: editingId, body: form }).unwrap();
        toast.success(`Leave policy "${form.name}" updated`);
      } else {
        await createLeaveType({ workspaceId, body: form }).unwrap();
        toast.success(`Leave policy "${form.name}" created`);
      }
      resetForm();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to save leave policy";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/attendance"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
        >
          <ArrowLeft className="h-3 w-3" />
          <span>Attendance</span>
        </Link>
        <h1 className="text-lg font-bold text-foreground">Leave Policy</h1>
        <p className="text-xs text-muted">
          Define leave types, annual quotas, accrual schedules, carry-forward caps, and approval
          rules.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Leave Types</span>
            <CalendarCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{leaveTypes.length}</p>
          <p className="mt-1 text-[11px] text-muted">{paidCount} paid leave types</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Combined Annual Quota</span>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{totalQuota} days</p>
          <p className="mt-1 text-[11px] text-muted">Across all active leave types</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Encashable Policies</span>
            <CalendarCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {leaveTypes.filter((l) => l.encashable).length}
          </p>
          <p className="mt-1 text-[11px] text-muted">Eligible for year-end encashment</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Create / Edit Leave Policy */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-1"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              {editingId ? (
                <Edit3 className="h-4 w-4 text-primary" />
              ) : (
                <Plus className="h-4 w-4 text-primary" />
              )}
              <h2 className="text-sm font-bold text-foreground">
                {editingId ? "Edit Leave Policy" : "Add Leave Policy"}
              </h2>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Earned Leave"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Code *</label>
              <input
                type="text"
                required
                placeholder="EL"
                value={form.code}
                onChange={(e) =>
                  setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Annual Quota
              </label>
              <input
                type="number"
                min={0}
                value={form.annualQuota}
                onChange={(e) => setForm((f) => ({ ...f, annualQuota: Number(e.target.value) }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Accrual</label>
              <select
                value={form.accrualType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    accrualType: e.target.value as "annual" | "monthly",
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="annual">Annual Credit</option>
                <option value="monthly">Monthly Accrual</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-foreground mb-1">
                Carry Fwd
              </label>
              <input
                type="number"
                min={0}
                value={form.carryForwardLimit}
                onChange={(e) =>
                  setForm((f) => ({ ...f, carryForwardLimit: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-foreground mb-1">
                Min Notice
              </label>
              <input
                type="number"
                min={0}
                value={form.minNoticeDays}
                onChange={(e) =>
                  setForm((f) => ({ ...f, minNoticeDays: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-foreground mb-1">
                Max Days
              </label>
              <input
                type="number"
                min={0}
                value={form.maxConsecutiveDays}
                onChange={(e) =>
                  setForm((f) => ({ ...f, maxConsecutiveDays: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPaid}
                onChange={(e) => setForm((f) => ({ ...f, isPaid: e.target.checked }))}
              />
              <span>Paid Leave</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.encashable}
                onChange={(e) => setForm((f) => ({ ...f, encashable: e.target.checked }))}
              />
              <span>Encashable on exit / year-end</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requiresApproval}
                onChange={(e) => setForm((f) => ({ ...f, requiresApproval: e.target.checked }))}
              />
              <span>Requires Manager / HR Approval</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={creating || updating}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {creating || updating
              ? "Saving..."
              : editingId
              ? "Save Leave Policy"
              : "Create Leave Policy"}
          </button>
        </form>

        {/* Leave Policies List */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2">
          <h2 className="text-sm font-bold text-foreground">Configured Leave Policies</h2>
          {isLoading ? (
            <div className="text-xs text-muted">Loading leave policies...</div>
          ) : leaveTypes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
              No leave types configured yet.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {leaveTypes.map((lt) => (
                <div
                  key={lt._id}
                  className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-foreground">{lt.name}</span>
                      <span className="ml-2 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-primary">
                        {lt.code}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          lt.isPaid
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-surface-muted text-muted"
                        }`}
                      >
                        {lt.isPaid ? "Paid" : "Unpaid"}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEdit(lt)}
                        className="text-muted hover:text-primary cursor-pointer"
                        title="Edit leave policy"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          workspaceId && deleteLeaveType({ workspaceId, leaveTypeId: lt._id })
                        }
                        className="text-muted hover:text-rose-500 cursor-pointer"
                        title="Delete leave policy"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-muted pt-1">
                    <div>
                      Quota: <strong className="text-foreground">{lt.annualQuota} days/yr</strong>
                    </div>
                    <div>
                      Accrual:{" "}
                      <strong className="text-foreground capitalize">
                        {lt.accrualType || "annual"}
                      </strong>
                    </div>
                    <div>
                      Carry Fwd:{" "}
                      <strong className="text-foreground">{lt.carryForwardLimit ?? 0} days</strong>
                    </div>
                    <div>
                      Encashable:{" "}
                      <strong className="text-foreground">{lt.encashable ? "Yes" : "No"}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
