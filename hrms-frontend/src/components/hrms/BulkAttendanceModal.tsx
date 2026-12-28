"use client";

import { useMemo, useState } from "react";
import { CheckCheck, Search, X } from "lucide-react";
import { toast } from "sonner";
import type { DailyAttendanceRow } from "@/store/api/attendanceApiSlice";
import type { AttendanceStatus } from "@/types/hrms";

export function BulkAttendanceModal({
  open,
  onClose,
  initialDate,
  rows,
  saving,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  initialDate: string;
  rows: DailyAttendanceRow[];
  saving: boolean;
  onSubmit: (payload: {
    date: string;
    entries: Array<{
      employeeId: string;
      status: AttendanceStatus;
      checkIn?: string;
      checkOut?: string;
      remarks?: string;
      autoEvaluate?: boolean;
    }>;
  }) => Promise<void>;
}) {
  const [targetDate, setTargetDate] = useState(initialDate);
  const [status, setStatus] = useState<AttendanceStatus>("present");
  const [useShiftTimings, setUseShiftTimings] = useState(true);
  const [customCheckIn, setCustomCheckIn] = useState("09:30");
  const [customCheckOut, setCustomCheckOut] = useState("18:30");
  const [autoEvaluate, setAutoEvaluate] = useState(true);
  const [skipWeekOff, setSkipWeekOff] = useState(true);
  const [skipAlreadyMarked, setSkipAlreadyMarked] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [empSearch, setEmpSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    rows.filter((r) => r.roster?.dayType !== "week_off").map((r) => r.employee._id)
  );

  const filteredRows = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (skipWeekOff && r.roster?.dayType === "week_off") return false;
      if (skipAlreadyMarked && r.attendance) return false;
      if (!q) return true;
      const name = `${r.employee.firstName} ${r.employee.lastName || ""}`.toLowerCase();
      return (
        name.includes(q) ||
        r.employee.employeeCode.toLowerCase().includes(q) ||
        (r.employee.department || "").toLowerCase().includes(q)
      );
    });
  }, [rows, empSearch, skipWeekOff, skipAlreadyMarked]);

  if (!open) return null;

  const toggleEmployee = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllVisible = () => {
    const visibleIds = filteredRows.map((r) => r.employee._id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const eligibleRows = filteredRows.filter((r) => selectedIds.includes(r.employee._id));
    if (eligibleRows.length === 0) {
      toast.error("Select at least one eligible employee");
      return;
    }

    const entries = eligibleRows.map((r) => {
      const checkIn =
        status === "absent" || status === "on_leave"
          ? undefined
          : useShiftTimings
          ? r.effectiveShift?.startTime || customCheckIn
          : customCheckIn;
      const checkOut =
        status === "absent" || status === "on_leave"
          ? undefined
          : useShiftTimings
          ? r.effectiveShift?.endTime || customCheckOut
          : customCheckOut;

      return {
        employeeId: r.employee._id,
        status,
        checkIn,
        checkOut,
        remarks: remarks.trim() || undefined,
        autoEvaluate,
      };
    });

    await onSubmit({ date: targetDate, entries });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <CheckCheck className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-bold text-foreground">Bulk Add Attendance</h3>
              <p className="text-[11px] text-muted">
                Mark attendance for multiple employees at once with shift or custom timings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Date *</label>
              <input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Status *</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AttendanceStatus)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              >
                <option value="present">Present</option>
                <option value="half_day">Half Day</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
                <option value="on_leave">On Leave</option>
                <option value="holiday">Holiday</option>
                <option value="weekend">Weekend</option>
              </select>
            </div>
          </div>

          {status !== "absent" && status !== "on_leave" && (
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <div className="font-bold text-foreground">Use Employee Shift Timings</div>
                  <div className="text-[11px] text-muted">
                    Automatically populate each employee&apos;s assigned shift start &amp; end time
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={useShiftTimings}
                  onChange={(e) => setUseShiftTimings(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
              </label>

              {!useShiftTimings && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      Check-In Time
                    </label>
                    <input
                      type="time"
                      value={customCheckIn}
                      onChange={(e) => setCustomCheckIn(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      Check-Out Time
                    </label>
                    <input
                      type="time"
                      value={customCheckOut}
                      onChange={(e) => setCustomCheckOut(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/20 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoEvaluate}
                onChange={(e) => setAutoEvaluate(e.target.checked)}
                className="h-3.5 w-3.5 rounded"
              />
              <span className="text-[11px] font-semibold">Auto-Evaluate Rules</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/20 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={skipWeekOff}
                onChange={(e) => setSkipWeekOff(e.target.checked)}
                className="h-3.5 w-3.5 rounded"
              />
              <span className="text-[11px] font-semibold">Skip Week-Offs</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/20 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={skipAlreadyMarked}
                onChange={(e) => setSkipAlreadyMarked(e.target.checked)}
                className="h-3.5 w-3.5 rounded"
              />
              <span className="text-[11px] font-semibold">Skip Already Marked</span>
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Remarks (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Bulk attendance entry"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
            />
          </div>

          {/* Employee Selection */}
          <div className="rounded-xl border border-border bg-background p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground">
                Select Employees ({selectedIds.filter((id) => filteredRows.some((r) => r.employee._id === id)).length} / {filteredRows.length})
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="font-semibold text-primary hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-muted">•</span>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="font-semibold text-muted hover:text-foreground cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                placeholder="Search employee name, code, or department..."
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                className="w-full rounded-lg border border-border bg-card pl-8 pr-3 py-1.5 text-xs text-foreground"
              />
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-border/50">
              {filteredRows.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-muted">
                  No matching employees available.
                </p>
              ) : (
                filteredRows.map((r) => {
                  const checked = selectedIds.includes(r.employee._id);
                  return (
                    <label
                      key={r.employee._id}
                      className="flex items-center justify-between gap-2 py-2 px-1 cursor-pointer hover:bg-surface-muted/30 rounded"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEmployee(r.employee._id)}
                          className="h-3.5 w-3.5 rounded"
                        />
                        <span className="font-medium text-foreground truncate">
                          {r.employee.firstName} {r.employee.lastName}
                        </span>
                        <span className="font-mono text-[10px] text-muted">
                          {r.employee.employeeCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
                        {r.effectiveShift && (
                          <span className="rounded bg-surface-muted px-1.5 py-0.5 text-muted">
                            {r.effectiveShift.startTime}-{r.effectiveShift.endTime}
                          </span>
                        )}
                        {r.attendance && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 font-semibold text-primary uppercase">
                            {r.attendance.status}
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 font-semibold text-muted hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-primary px-5 py-2 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Saving..." : "Apply Bulk Attendance"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
