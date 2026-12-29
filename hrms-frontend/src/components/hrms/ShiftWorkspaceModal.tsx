"use client";

import { useState } from "react";
import { ArrowRightLeft, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { useShiftEmployeeWorkspaceMutation } from "@/store/api/employeeApiSlice";
import { useGetShiftsQuery } from "@/store/api/attendanceApiSlice";
import type { Employee } from "@/types/hrms";

interface ShiftWorkspaceModalProps {
  employee: Employee | null;
  onClose: () => void;
  onShifted?: () => void;
}

export function ShiftWorkspaceModal({
  employee,
  onClose,
  onShifted,
}: ShiftWorkspaceModalProps) {
  const { workspaces, workspaceId } = useActiveWorkspace();
  const otherWorkspaces = workspaces.filter((w) => w._id !== workspaceId);

  const [targetWorkspaceId, setTargetWorkspaceId] = useState(
    () => otherWorkspaces[0]?._id || ""
  );
  const [targetShiftId, setTargetShiftId] = useState("");
  const [reason, setReason] = useState("");

  const { data: targetShiftsRes } = useGetShiftsQuery(targetWorkspaceId, {
    skip: !targetWorkspaceId,
  });
  const targetShifts = targetShiftsRes?.data ?? [];

  const [shiftWorkspace, { isLoading }] = useShiftEmployeeWorkspaceMutation();

  if (!employee) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !targetWorkspaceId) {
      toast.error("Select a target workspace");
      return;
    }
    try {
      const res = await shiftWorkspace({
        workspaceId,
        employeeId: employee._id,
        body: {
          targetWorkspaceId,
          targetShiftId: targetShiftId || undefined,
          reason: reason.trim() || undefined,
        },
      }).unwrap();
      toast.success(
        `${employee.firstName} ${employee.lastName} shifted to ${res.data.targetWorkspace.name}`
      );
      onShifted?.();
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to shift employee workspace";
      toast.error(msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Shift Workspace</h3>
              <p className="text-[11px] text-muted">
                {employee.firstName} {employee.lastName} ({employee.employeeCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {otherWorkspaces.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted">
            No other workspaces available. Create another workspace first to shift employees.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200">
              Shifting marks this employee as <span className="font-semibold">deactivated</span> in
              the current workspace (preserving attendance &amp; payroll history) and activates them
              in the target workspace.
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Target Workspace <span className="text-rose-500">*</span>
              </label>
              <select
                value={targetWorkspaceId}
                onChange={(e) => {
                  setTargetWorkspaceId(e.target.value);
                  setTargetShiftId("");
                }}
                required
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">Select workspace...</option>
                {otherWorkspaces.map((ws) => (
                  <option key={ws._id} value={ws._id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Target Shift (Optional)
              </label>
              <select
                value={targetShiftId}
                onChange={(e) => setTargetShiftId(e.target.value)}
                disabled={!targetWorkspaceId}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none disabled:opacity-50"
              >
                <option value="">Use target workspace default shift</option>
                {targetShifts.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.startTime} – {s.endTime})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Transfer Reason / Note (Optional)
              </label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Department relocation or branch transfer"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading || !targetWorkspaceId}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>{isLoading ? "Shifting..." : "Confirm Shift"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
