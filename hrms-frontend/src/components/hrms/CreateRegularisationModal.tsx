"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, X } from "lucide-react";
import { toast } from "sonner";
import { useCreateRegularisationRequestMutation } from "@/store/api/attendanceApiSlice";
import { useGetEmployeesQuery } from "@/store/api/employeeApiSlice";

interface CreateRegularisationModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
}

type RequestedStatus = "present" | "half_day" | "late" | "on_leave";

function getLocalTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export function CreateRegularisationModal({
  open,
  onClose,
  workspaceId,
}: CreateRegularisationModalProps) {
  const today = useMemo(() => getLocalTodayIso(), []);
  const { data: employeesRes } = useGetEmployeesQuery(
    { workspaceId, status: "active" },
    { skip: !workspaceId || !open }
  );
  const [createReg, { isLoading: creating }] = useCreateRegularisationRequestMutation();

  const [regForm, setRegForm] = useState({
    employeeId: "",
    date: today,
    requestedCheckIn: "",
    requestedCheckOut: "",
    requestedStatus: "present" as RequestedStatus,
    reason: "",
  });

  const handleClose = () => {
    setRegForm({
      employeeId: "",
      date: today,
      requestedCheckIn: "",
      requestedCheckOut: "",
      requestedStatus: "present",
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
      await createReg({ workspaceId, body: regForm }).unwrap();
      toast.success("Regularisation request submitted");
      handleClose();
    } catch {
      toast.error("Failed to submit regularisation request");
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
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">
                New Regularisation Request
              </h2>
              <p className="text-[11px] text-muted">
                Submit an attendance time correction or status regularisation request.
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
              value={regForm.employeeId}
              onChange={(e) =>
                setRegForm((f) => ({ ...f, employeeId: e.target.value }))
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">
                Date *
              </label>
              <input
                type="date"
                required
                value={regForm.date}
                onChange={(e) => setRegForm((f) => ({ ...f, date: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">
                Requested Status
              </label>
              <select
                value={regForm.requestedStatus}
                onChange={(e) =>
                  setRegForm((f) => ({
                    ...f,
                    requestedStatus: e.target.value as RequestedStatus,
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              >
                <option value="present">Present</option>
                <option value="half_day">Half Day</option>
                <option value="late">Late</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">
                Check-In
              </label>
              <input
                type="time"
                value={regForm.requestedCheckIn}
                onChange={(e) =>
                  setRegForm((f) => ({ ...f, requestedCheckIn: e.target.value }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">
                Check-Out
              </label>
              <input
                type="time"
                value={regForm.requestedCheckOut}
                onChange={(e) =>
                  setRegForm((f) => ({ ...f, requestedCheckOut: e.target.value }))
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
              placeholder="Explain missed punch or correction..."
              value={regForm.reason}
              onChange={(e) => setRegForm((f) => ({ ...f, reason: e.target.value }))}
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
              {creating ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
