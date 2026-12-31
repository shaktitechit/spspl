"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { toast } from "sonner";
import { useCreateLeaveRequestMutation } from "@/store/api/leaveApiSlice";
import { useGetEmployeesQuery } from "@/store/api/employeeApiSlice";
import type { LeaveType } from "@/types/hrms";

interface CreateLeaveRequestModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  leaveTypes: LeaveType[];
}

function getLocalTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export function CreateLeaveRequestModal({
  open,
  onClose,
  workspaceId,
  leaveTypes,
}: CreateLeaveRequestModalProps) {
  const today = useMemo(() => getLocalTodayIso(), []);
  const { data: employeesRes } = useGetEmployeesQuery(
    { workspaceId, status: "active" },
    { skip: !workspaceId || !open }
  );
  const [createLeave, { isLoading: creating }] = useCreateLeaveRequestMutation();

  const [leaveForm, setLeaveForm] = useState({
    employeeId: "",
    leaveTypeId: "",
    startDate: today,
    endDate: today,
    reason: "",
  });

  const handleClose = () => {
    setLeaveForm({
      employeeId: "",
      leaveTypeId: "",
      startDate: today,
      endDate: today,
      reason: "",
    });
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      await createLeave({ workspaceId, body: leaveForm }).unwrap();
      toast.success("Leave request submitted");
      handleClose();
    } catch {
      toast.error("Failed to submit leave request");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">New Leave Request</h2>
              <p className="text-[11px] text-muted">
                Apply for employee leave and submit for approval.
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Employee *
            </label>
            <select
              required
              value={leaveForm.employeeId}
              onChange={(e) =>
                setLeaveForm((f) => ({ ...f, employeeId: e.target.value }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
            >
              <option value="">Select Employee *</option>
              {(employeesRes?.data ?? []).map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.employeeCode} — {emp.firstName} {emp.lastName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Leave Type *
            </label>
            <select
              required
              value={leaveForm.leaveTypeId}
              onChange={(e) =>
                setLeaveForm((f) => ({ ...f, leaveTypeId: e.target.value }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
            >
              <option value="">Select Leave Type *</option>
              {leaveTypes.map((lt) => (
                <option key={lt._id} value={lt._id}>
                  {lt.name} ({lt.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">
                Start Date *
              </label>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) =>
                  setLeaveForm((f) => ({ ...f, startDate: e.target.value }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">
                End Date *
              </label>
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) =>
                  setLeaveForm((f) => ({ ...f, endDate: e.target.value }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Reason
            </label>
            <textarea
              rows={3}
              placeholder="Optional reason..."
              value={leaveForm.reason}
              onChange={(e) =>
                setLeaveForm((f) => ({ ...f, reason: e.target.value }))
              }
              className="w-full rounded-xl border border-border bg-background p-2.5 text-foreground"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
            >
              {creating ? "Submitting..." : "Submit Leave Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
