"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, PauseCircle, X } from "lucide-react";
import { toast } from "sonner";
import { useUpdateEmployeeMutation } from "@/store/api/employeeApiSlice";
import { getIstTodayIso } from "@/lib/date";
import type { Employee } from "@/types/hrms";

export type EmployeeStatusAction = Employee["status"];

interface EmployeeStatusModalProps {
  employee: Employee | null;
  targetStatus: EmployeeStatusAction | null;
  workspaceId: string;
  onClose: () => void;
}

function todayIso(): string {
  return getIstTodayIso();
}

const STATUS_META: Record<
  EmployeeStatusAction,
  {
    title: string;
    buttonLabel: string;
    badgeClass: string;
    buttonClass: string;
    icon: typeof CheckCircle2;
  }
> = {
  active: {
    title: "Activate Employee",
    buttonLabel: "Confirm Activation",
    badgeClass: "bg-emerald-500/15 text-emerald-500",
    buttonClass: "bg-emerald-600 text-white hover:bg-emerald-700",
    icon: CheckCircle2,
  },
  deactivated: {
    title: "Deactivate Employee",
    buttonLabel: "Confirm Deactivation",
    badgeClass: "bg-amber-500/15 text-amber-500",
    buttonClass: "bg-amber-600 text-white hover:bg-amber-700",
    icon: PauseCircle,
  },
};

export function EmployeeStatusModal({
  employee,
  targetStatus,
  workspaceId,
  onClose,
}: EmployeeStatusModalProps) {
  const [updateEmployee, { isLoading: saving }] = useUpdateEmployeeMutation();
  const today = todayIso();

  const [actionDate, setActionDate] = useState(today);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!employee || !targetStatus) return;
    setActionDate(todayIso());
    setReason("");
  }, [employee, targetStatus]);

  useEffect(() => {
    if (!employee || !targetStatus) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [employee, targetStatus, onClose]);

  if (!employee || !targetStatus) return null;

  const meta = STATUS_META[targetStatus];
  const Icon = meta.icon;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(actionDate)) {
      toast.error("Action Date must be in YYYY-MM-DD format");
      return;
    }
    if (actionDate > today) {
      toast.error("Action Date cannot be a future date");
      return;
    }

    if (reason.trim().length > 200) {
      toast.error("Reason must be at most 200 characters");
      return;
    }

    try {
      await updateEmployee({
        workspaceId,
        employeeId: employee._id,
        body: {
          status: targetStatus,
          statusActionDate: actionDate,
          statusChangeReason: reason.trim(),
        },
      }).unwrap();
      toast.success(
        `${employee.firstName} ${employee.lastName} marked as ${targetStatus}`
      );
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to update employee status";
      toast.error(msg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${meta.badgeClass}`}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">{meta.title}</h2>
              <p className="text-[11px] text-muted">
                {employee.firstName} {employee.lastName} ({employee.employeeCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5 text-xs">
            <span className="text-muted">New Staff Status</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}
            >
              {targetStatus}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Action Date (YYYY-MM-DD)
            </label>
            <input
              type="date"
              required
              max={today}
              value={actionDate}
              onChange={(e) => setActionDate(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
            />
            <p className="mt-1 text-[11px] text-muted">
              Must be today or a past date (no future dates).
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Reason for deactivation / activation ({reason.length}/200)
            </label>
            <textarea
              rows={3}
              maxLength={200}
              placeholder="Optional reason (up to 200 characters)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 transition cursor-pointer ${meta.buttonClass}`}
            >
              {saving ? "Saving..." : meta.buttonLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
