"use client";

import { useState } from "react";
import { ArrowRightLeft, X } from "lucide-react";
import { toast } from "sonner";
import { useShiftAttendanceTemplateMutation } from "@/store/api/attendanceApiSlice";
import type { AttendanceTemplate, Employee } from "@/types/hrms";

interface ShiftAttendanceTemplateModalProps {
  workspaceId: string;
  employees: Employee[];
  templates: AttendanceTemplate[];
  currentTemplateId?: string | null;
  onClose: () => void;
  onShifted?: () => void;
}

export function ShiftAttendanceTemplateModal({
  workspaceId,
  employees,
  templates,
  currentTemplateId,
  onClose,
  onShifted,
}: ShiftAttendanceTemplateModalProps) {
  const availableTargets = templates.filter(
    (t) => t._id && t._id !== (currentTemplateId || "")
  );

  const [targetTemplateId, setTargetTemplateId] = useState(
    () => availableTargets[0]?._id || ""
  );
  const [reason, setReason] = useState("");
  const [shiftTemplate, { isLoading }] = useShiftAttendanceTemplateMutation();

  if (employees.length === 0) return null;

  const currentTpl = currentTemplateId
    ? templates.find((t) => t._id === currentTemplateId)
    : null;

  const label =
    employees.length === 1
      ? `${employees[0].firstName} ${employees[0].lastName} (${employees[0].employeeCode})`
      : `${employees.length} selected employees`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTemplateId) {
      toast.error("Select a target attendance template");
      return;
    }
    try {
      const res = await shiftTemplate({
        workspaceId,
        employeeIds: employees.map((emp) => emp._id),
        targetTemplateId,
        reason: reason.trim() || undefined,
      }).unwrap();
      toast.success(
        `Shifted ${res.data.updatedCount} employee(s) to "${res.data.targetTemplate.name}"`
      );
      onShifted?.();
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to shift attendance template";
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
              <h3 className="text-sm font-bold text-foreground">Shift Attendance Template</h3>
              <p className="text-[11px] text-muted">{label}</p>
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

        {availableTargets.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted">
            No other attendance templates available. Create another template first to shift.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {currentTpl && (
              <div className="rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-[11px] text-muted">
                Current Template:{" "}
                <strong className="text-foreground">
                  {currentTpl.name} ({currentTpl.code})
                </strong>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Target Template <span className="text-rose-500">*</span>
              </label>
              <select
                value={targetTemplateId}
                onChange={(e) => setTargetTemplateId(e.target.value)}
                required
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">Select template...</option>
                {availableTargets.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Reason / Note (Optional)
              </label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Moved to field team or hybrid policy"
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
                disabled={isLoading || !targetTemplateId}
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
