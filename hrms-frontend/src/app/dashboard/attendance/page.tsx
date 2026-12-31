"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { AttendanceStatus, BreakSession, PunchSession } from "@/types/hrms";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { getIstTodayIso } from "@/lib/date";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { BulkAttendanceModal } from "@/components/hrms/BulkAttendanceModal";
import { BulkUploadAttendanceModal } from "@/components/hrms/BulkUploadAttendanceModal";
import {
  useBulkMarkAttendanceMutation,
  useGetDailyAttendanceQuery,
  useGetMonthlyAttendanceSummaryQuery,
  useMarkAttendanceMutation,
  type DailyAttendanceRow,
} from "@/store/api/attendanceApiSlice";
import { useGetAuthDepartmentsQuery } from "@/store/api/directoryApiSlice";
import { readSessionFromStorage } from "@/utils/authStorage";
import { HRMS_SERVICE_URL } from "@/lib/env";

const WEEK_DAYS = [
  { idx: 0, label: "Sun" },
  { idx: 1, label: "Mon" },
  { idx: 2, label: "Tue" },
  { idx: 3, label: "Wed" },
  { idx: 4, label: "Thu" },
  { idx: 5, label: "Fri" },
  { idx: 6, label: "Sat" },
];

function getMondayOfWeek(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatHm(minutes: number): string {
  const m = Math.max(0, Math.round(minutes || 0));
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function formatDisplayDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function AttendancePage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [tab, setTab] = useState<"summary" | "monthly">("summary");

  const today = getIstTodayIso();
  const [date, setDate] = useState(today);
  const [deptFilter, setDeptFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);

  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());

  // Summary action modals
  const [activeModal, setActiveModal] = useState<
    | null
    | { type: "fine"; row: DailyAttendanceRow }
    | { type: "ot"; row: DailyAttendanceRow }
    | { type: "note"; row: DailyAttendanceRow }
    | { type: "logs"; row: DailyAttendanceRow }
    | { type: "punch"; row: DailyAttendanceRow }
    | { type: "breaks"; row: DailyAttendanceRow }
  >(null);

  const [fineForm, setFineForm] = useState({ minutes: 0, amount: 0, reason: "" });
  const [otForm, setOtForm] = useState({ minutes: 0, amount: 0 });
  const [noteText, setNoteText] = useState("");
  const [punchesList, setPunchesList] = useState<PunchSession[]>([]);
  const [breaksList, setBreaksList] = useState<BreakSession[]>([]);
  const [singlePunchTime, setSinglePunchTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [singleBreakTime, setSingleBreakTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [singleBreakType, setSingleBreakType] = useState<BreakSession["type"]>("lunch");
  const [singleActionSaving, setSingleActionSaving] = useState(false);

  const { data: authDeptsRes } = useGetAuthDepartmentsQuery();
  const authDepartments = authDeptsRes?.data ?? [];

  const { data: dailyRes, isLoading: dailyLoading } = useGetDailyAttendanceQuery(
    { workspaceId: workspaceId || "", date, department: deptFilter },
    { skip: !workspaceId || tab !== "summary" }
  );
  const { data: monthlyRes, isLoading: monthlyLoading } = useGetMonthlyAttendanceSummaryQuery(
    { workspaceId: workspaceId || "", month, year },
    { skip: !workspaceId || tab !== "monthly" }
  );

  const [markAttendance] = useMarkAttendanceMutation();
  const [bulkMark, { isLoading: bulkSaving }] = useBulkMarkAttendanceMutation();

  const dailyRows = useMemo(() => {
    const rows = dailyRes?.data.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      ({ employee }) =>
        `${employee.firstName} ${employee.lastName || ""}`.toLowerCase().includes(q) ||
        employee.employeeCode.toLowerCase().includes(q) ||
        (employee.phone || "").toLowerCase().includes(q)
    );
  }, [dailyRes, search]);

  const groupedByDept = useMemo(() => {
    const map = new Map<string, DailyAttendanceRow[]>();
    for (const row of dailyRows) {
      const dept = row.employee.department || "Unassigned";
      if (!map.has(dept)) map.set(dept, []);
      map.get(dept)!.push(row);
    }
    return Array.from(map.entries());
  }, [dailyRows]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const summary = dailyRes?.data.summary;

  const handleExportCsv = async () => {
    if (!workspaceId) return;
    const session = readSessionFromStorage();
    const url = `${HRMS_SERVICE_URL}/api/hrms/workspaces/${workspaceId}/attendance/daily/export?date=${date}${
      deptFilter !== "all" ? `&department=${encodeURIComponent(deptFilter)}` : ""
    }`;
    try {
      const res = await fetch(url, {
        headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `attendance-${date}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      toast.error("Failed to download daily report");
    }
  };

  const handleBulkSubmit = async (payload: {
    date: string;
    entries: Array<{
      employeeId: string;
      status: AttendanceStatus;
      checkIn?: string;
      checkOut?: string;
      remarks?: string;
      autoEvaluate?: boolean;
    }>;
  }) => {
    if (!workspaceId) return;
    try {
      await bulkMark({
        workspaceId,
        body: payload,
      }).unwrap();
      toast.success(`Bulk attendance updated for ${formatDisplayDate(payload.date)}`);
      setShowBulkModal(false);
    } catch {
      toast.error("Bulk mark failed");
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-bold text-foreground">Attendance Summary</h1>
          {summary && summary.otherDatesPendingCount > 0 && (
            <Link
              href="/dashboard/attendance/approvals"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-500"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Approval pending for other dates</span>
              <span className="underline ml-1">View</span>
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-card p-1 text-xs">
            {[
              { id: "summary", label: "Daily Summary" },
              { id: "monthly", label: "Monthly" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer ${
                  tab === t.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-primary hover:bg-surface-muted transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Daily Report</span>
          </button>

        </div>
      </div>

      {/* SUMMARY TAB (Screenshot 2) */}
      {tab === "summary" && (
        <div className="space-y-4">
          {/* Date Stepper + Pending Approval */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2 py-1.5 shadow-xs">
              <button
                type="button"
                onClick={() => setDate((d) => addDays(d, -1))}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent px-2 text-xs font-bold text-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setDate((d) => addDays(d, 1))}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              {dailyRes?.data.holiday && (
                <span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-500">
                  Holiday: {dailyRes.data.holiday.name}
                </span>
              )}
              <span className="text-xs font-medium text-muted">
                <span className="inline-block h-2 w-2 rounded-full bg-rose-500 mr-1.5" />
                Total Pending for Approval :{" "}
                <strong className="text-foreground">{summary?.pendingApprovals ?? 0}</strong>
              </span>
              <Link
                href="/dashboard/attendance/approvals"
                className="rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Review
              </Link>
            </div>
          </div>

          {/* 9-Metric KPI Strip */}
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-5 lg:grid-cols-9">
            {[
              { label: "Total Staff", value: summary?.totalStaff ?? 0 },
              { label: "Present", value: summary?.present ?? 0 },
              { label: "Absent", value: summary?.absent ?? 0 },
              { label: "Half Day", value: summary?.halfDay ?? 0 },
              { label: "Overtime Hours", value: formatHm(summary?.overtimeMinutes ?? 0) },
              { label: "Fine Hours", value: formatHm(summary?.fineMinutes ?? 0) },
              { label: "Leave", value: summary?.leave ?? 0 },
              { label: "Punched In", value: summary?.punchedIn ?? 0 },
              { label: "Punched Out", value: summary?.punchedOut ?? 0 },
            ].map((kpi) => (
              <div key={kpi.label}>
                <div className="text-[11px] text-muted">{kpi.label}</div>
                <div className="mt-1 text-base font-bold text-foreground">{kpi.value}</div>
              </div>
            ))}
          </div>

          {/* Quick Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-sm text-xs">
            <Link
              href="/dashboard/attendance/regularisation"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted"
            >
              <UserCheck className="h-3.5 w-3.5 text-primary" />
              <span>Regularisation Requests</span>
            </Link>
            <button
              type="button"
              disabled={bulkSaving || dailyRows.length === 0}
              onClick={() => setShowBulkModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5 text-primary" />
              <span>Bulk Add Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBulkUploadModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-primary" />
              <span>Bulk Upload CSV</span>
            </button>
            <Link
              href="/dashboard/attendance/leaves"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted"
            >
              <CalendarClock className="h-3.5 w-3.5 text-primary" />
              <span>Leaves</span>
            </Link>
            <Link
              href="/dashboard/attendance/shifts-rosters"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted"
            >
              <CalendarDays className="h-3.5 w-3.5 text-primary" />
              <span>Shift Roster</span>
            </Link>
          </div>

          {/* Search & Department Filter */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                placeholder="Search Staff by Name, Code, or Phone"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-xs text-foreground"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
            >
              <option value="all">All Departments</option>
              {authDepartments.map((d) => (
                <option key={d._id} value={d.code}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          {/* Department-Grouped Staff Cards */}
          {dailyLoading ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center text-xs text-muted">
              Loading daily attendance...
            </div>
          ) : groupedByDept.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center text-xs text-muted">
              No staff found in this workspace.
            </div>
          ) : (
            <div className="space-y-6">
              {groupedByDept.map(([deptName, rows]) => (
                <div key={deptName} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-foreground">{deptName}</h2>
                    <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-bold text-muted">
                      {rows.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {rows.map((row) => {
                      const { employee, attendance, effectiveShift } = row;
                      const st = attendance?.status;
                      const isPresent = st === "present" || st === "late";
                      const isHalfDay = st === "half_day";
                      const isAbsent = st === "absent";
                      const isLeave = st === "on_leave";

                      return (
                        <div
                          key={employee._id}
                          className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between"
                        >
                          {/* Left Info */}
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-foreground">
                                {employee.firstName} {employee.lastName}
                              </span>
                              <span className="text-xs font-mono text-muted">
                                {employee.employeeCode}
                              </span>
                              {effectiveShift && (
                                <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-muted">
                                  {effectiveShift.name}
                                </span>
                              )}
                              {attendance?.onDuty && (
                                <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-500">
                                  On Duty
                                </span>
                              )}
                              {(attendance?.earlyOutMinutes || 0) > 0 && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600">
                                  Early Out {attendance!.earlyOutMinutes}m
                                </span>
                              )}
                              {(attendance?.excessBreakMinutes || 0) > 0 && (
                                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-500">
                                  Excess Break {attendance!.excessBreakMinutes}m
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-muted">
                              {isAbsent ? (
                                <span className="font-semibold text-rose-500">Absent</span>
                              ) : isLeave ? (
                                <span className="font-semibold text-blue-500">
                                  On Leave{attendance?.remarks ? ` • ${attendance.remarks}` : ""}
                                </span>
                              ) : st === "holiday" ? (
                                <span className="font-semibold text-amber-500">
                                  {attendance?.remarks || "Holiday"}
                                </span>
                              ) : st === "weekend" ? (
                                <span className="font-semibold text-muted">Weekly Off</span>
                              ) : attendance?.workMinutes ? (
                                <span>
                                  {formatHm(attendance.workMinutes)}
                                  {(attendance.breakMinutes || 0) > 0
                                    ? ` • Break ${formatHm(attendance.breakMinutes!)}`
                                    : ""}
                                  {(attendance.punches?.length || 0) > 1
                                    ? ` (${attendance.punches!.length} punches)`
                                    : ""}
                                </span>
                              ) : (
                                <span>Hrs</span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-primary">
                              <button
                                type="button"
                                onClick={() => {
                                  setNoteText(attendance?.remarks || "");
                                  setActiveModal({ type: "note", row });
                                }}
                                className="hover:underline cursor-pointer"
                              >
                                Add Note
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveModal({ type: "logs", row })}
                                className="hover:underline cursor-pointer"
                              >
                                Logs ({attendance?.logs?.length ?? 0})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const existingPunches =
                                    attendance?.punches && attendance.punches.length > 0
                                      ? attendance.punches
                                      : attendance?.checkIn
                                      ? [
                                          {
                                            checkIn: attendance.checkIn,
                                            checkOut: attendance.checkOut || "",
                                          },
                                        ]
                                      : [];
                                  setPunchesList(existingPunches);
                                  setSinglePunchTime(
                                    new Date().toTimeString().slice(0, 5) ||
                                      effectiveShift?.startTime ||
                                      "09:30"
                                  );
                                  setActiveModal({ type: "punch", row });
                                }}
                                className="hover:underline cursor-pointer"
                              >
                                Punches ({attendance?.punches?.length ?? (attendance?.checkIn ? 1 : 0)})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBreaksList(attendance?.breaks || []);
                                  setSingleBreakTime(new Date().toTimeString().slice(0, 5));
                                  setSingleBreakType("lunch");
                                  setActiveModal({ type: "breaks", row });
                                }}
                                className="hover:underline cursor-pointer"
                              >
                                Breaks ({attendance?.breaks?.length ?? 0})
                              </button>
                            </div>
                          </div>

                          {/* Right 2x3 Action Grid */}
                          <div className="grid grid-cols-3 gap-2 sm:w-[440px] shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                workspaceId &&
                                markAttendance({
                                  workspaceId,
                                  body: {
                                    employeeId: employee._id,
                                    date,
                                    status: "present",
                                    checkIn:
                                      attendance?.checkIn || effectiveShift?.startTime || undefined,
                                    checkOut:
                                      attendance?.checkOut || effectiveShift?.endTime || undefined,
                                  },
                                })
                              }
                              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                                isPresent
                                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-border bg-surface-muted/50 text-foreground hover:bg-surface-muted"
                              }`}
                            >
                              <span className="font-bold">P</span>
                              <span className="text-muted">|</span>
                              <span className="truncate">
                                {isPresent && attendance?.checkIn
                                  ? `${attendance.checkIn} - ${attendance.checkOut || "NA"}`
                                  : "Present"}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                workspaceId &&
                                markAttendance({
                                  workspaceId,
                                  body: { employeeId: employee._id, date, status: "half_day" },
                                })
                              }
                              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                                isHalfDay
                                  ? "border-amber-500 bg-amber-500/15 text-amber-500"
                                  : "border-border bg-surface-muted/50 text-foreground hover:bg-surface-muted"
                              }`}
                            >
                              <span className="font-bold">HD</span>
                              <span className="text-muted">|</span>
                              <span>Half Day</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                workspaceId &&
                                markAttendance({
                                  workspaceId,
                                  body: { employeeId: employee._id, date, status: "absent" },
                                })
                              }
                              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                                isAbsent
                                  ? "border-rose-600 bg-rose-600 text-white"
                                  : "border-border bg-surface-muted/50 text-foreground hover:bg-surface-muted"
                              }`}
                            >
                              <span className="font-bold">A</span>
                              <span className="opacity-70">|</span>
                              <span>Absent</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setFineForm({
                                  minutes: attendance?.fineMinutes || 0,
                                  amount: attendance?.fineAmount || 0,
                                  reason: attendance?.fineReason || "",
                                });
                                setActiveModal({ type: "fine", row });
                              }}
                              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                                (attendance?.fineMinutes || 0) > 0 || (attendance?.fineAmount || 0) > 0
                                  ? "border-rose-500/50 bg-rose-500/10 text-rose-500"
                                  : "border-border bg-surface-muted/50 text-foreground hover:bg-surface-muted"
                              }`}
                            >
                              <span className="font-bold">F</span>
                              <span className="text-muted">|</span>
                              <span>
                                {(attendance?.fineMinutes || 0) > 0
                                  ? formatHm(attendance!.fineMinutes!)
                                  : "Fine"}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setOtForm({
                                  minutes: attendance?.overtimeMinutes || 0,
                                  amount: attendance?.overtimeAmount || 0,
                                });
                                setActiveModal({ type: "ot", row });
                              }}
                              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                                (attendance?.overtimeMinutes || 0) > 0
                                  ? "border-primary/50 bg-primary/10 text-primary"
                                  : "border-border bg-surface-muted/50 text-foreground hover:bg-surface-muted"
                              }`}
                            >
                              <span className="font-bold">OT</span>
                              <span className="text-muted">|</span>
                              <span>
                                {(attendance?.overtimeMinutes || 0) > 0
                                  ? formatHm(attendance!.overtimeMinutes!)
                                  : "Overtime"}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                workspaceId &&
                                markAttendance({
                                  workspaceId,
                                  body: { employeeId: employee._id, date, status: "on_leave" },
                                })
                              }
                              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                                isLeave
                                  ? "border-purple-500 bg-purple-500/15 text-purple-500"
                                  : "border-border bg-surface-muted/50 text-foreground hover:bg-surface-muted"
                              }`}
                            >
                              <span className="font-bold">L</span>
                              <span className="text-muted">|</span>
                              <span>Leave</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MONTHLY TAB */}
      {tab === "monthly" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(2000, m - 1, 1).toLocaleString("en", { month: "long" })}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-24 rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {monthlyLoading ? (
              <div className="p-8 text-center text-xs text-muted">Loading monthly summary...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Present</th>
                      <th className="px-4 py-3">Late</th>
                      <th className="px-4 py-3">Half Day</th>
                      <th className="px-4 py-3">On Leave</th>
                      <th className="px-4 py-3">Absent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(monthlyRes?.data.summary ?? []).map((row) => (
                      <tr key={row.employee._id}>
                        <td className="px-4 py-3 font-mono font-semibold text-primary">
                          {row.employee.employeeCode}
                        </td>
                        <td className="px-4 py-3 font-semibold text-foreground">
                          {row.employee.firstName} {row.employee.lastName}
                        </td>
                        <td className="px-4 py-3 font-bold text-emerald-500">
                          {row.counts.present}
                        </td>
                        <td className="px-4 py-3 font-bold text-amber-500">{row.counts.late}</td>
                        <td className="px-4 py-3 font-bold text-blue-500">
                          {row.counts.half_day}
                        </td>
                        <td className="px-4 py-3 font-bold text-purple-500">
                          {row.counts.on_leave}
                        </td>
                        <td className="px-4 py-3 font-bold text-rose-500">{row.counts.absent}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LEAVES TAB */}
      {/* MODALS */}
      {activeModal && workspaceId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-foreground">
                {activeModal.type === "fine" && "Record Fine"}
                {activeModal.type === "ot" && "Record Overtime"}
                {activeModal.type === "note" && "Attendance Note"}
                {activeModal.type === "logs" && "Attendance Audit Logs"}
                {activeModal.type === "punch" && "Punches"}
                {activeModal.type === "breaks" && "Breaks"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeModal.type === "fine" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await markAttendance({
                    workspaceId,
                    body: {
                      employeeId: activeModal.row.employee._id,
                      date,
                      fineMinutes: fineForm.minutes,
                      fineAmount: fineForm.amount,
                      fineReason: fineForm.reason,
                      actionLabel: `Fine recorded (${fineForm.minutes}m / ${fineForm.amount})`,
                    },
                  }).unwrap();
                  toast.success("Fine updated");
                  setActiveModal(null);
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-muted mb-1">Fine Minutes</label>
                    <input
                      type="number"
                      min={0}
                      value={fineForm.minutes}
                      onChange={(e) =>
                        setFineForm((f) => ({ ...f, minutes: Number(e.target.value) }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">
                      Fine Amount ({workspace?.currency || "INR"})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={fineForm.amount}
                      onChange={(e) =>
                        setFineForm((f) => ({ ...f, amount: Number(e.target.value) }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Reason"
                  value={fineForm.reason}
                  onChange={(e) => setFineForm((f) => ({ ...f, reason: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                >
                  Save Fine
                </button>
              </form>
            )}

            {activeModal.type === "ot" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await markAttendance({
                    workspaceId,
                    body: {
                      employeeId: activeModal.row.employee._id,
                      date,
                      overtimeMinutes: otForm.minutes,
                      overtimeAmount: otForm.amount,
                      actionLabel: `Overtime recorded (${otForm.minutes}m)`,
                    },
                  }).unwrap();
                  toast.success("Overtime updated");
                  setActiveModal(null);
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-muted mb-1">Overtime Minutes</label>
                    <input
                      type="number"
                      min={0}
                      value={otForm.minutes}
                      onChange={(e) =>
                        setOtForm((f) => ({ ...f, minutes: Number(e.target.value) }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">
                      OT Amount ({workspace?.currency || "INR"})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={otForm.amount}
                      onChange={(e) =>
                        setOtForm((f) => ({ ...f, amount: Number(e.target.value) }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                >
                  Save Overtime
                </button>
              </form>
            )}

            {activeModal.type === "note" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await markAttendance({
                    workspaceId,
                    body: {
                      employeeId: activeModal.row.employee._id,
                      date,
                      remarks: noteText,
                      actionLabel: "Note updated",
                    },
                  }).unwrap();
                  toast.success("Note saved");
                  setActiveModal(null);
                }}
                className="space-y-3 text-xs"
              >
                <textarea
                  rows={3}
                  placeholder="Enter attendance note..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-3"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                >
                  Save Note
                </button>
              </form>
            )}

            {activeModal.type === "punch" && (() => {
              const hasOpenPunch = punchesList.some((p) => p.checkIn && !p.checkOut);
              const handleSinglePunch = async (action: "punch_in" | "punch_out") => {
                if (!workspaceId || !singlePunchTime) {
                  toast.error("Select a valid time");
                  return;
                }
                setSingleActionSaving(true);
                try {
                  await markAttendance({
                    workspaceId,
                    body: {
                      employeeId: activeModal.row.employee._id,
                      date,
                      punchAction: action,
                      time: singlePunchTime,
                      autoEvaluate: true,
                    },
                  }).unwrap();
                  toast.success(
                    action === "punch_in"
                      ? `Marked Punch In at ${singlePunchTime}`
                      : `Marked Punch Out at ${singlePunchTime}`
                  );
                  setActiveModal(null);
                } catch (err: unknown) {
                  const msg =
                    (err as { data?: { message?: string } })?.data?.message ||
                    "Failed to mark punch";
                  toast.error(msg);
                } finally {
                  setSingleActionSaving(false);
                }
              };
              return (
                <div className="space-y-4 text-xs">
                  {/* Mark In / Out Separately */}
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">Mark In / Out Separately</span>
                      <span className="text-[10px] font-semibold uppercase text-muted">
                        {hasOpenPunch ? "Open Punch Active" : "No Open Punch"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="time"
                        value={singlePunchTime}
                        onChange={(e) => setSinglePunchTime(e.target.value)}
                        className="rounded-xl border border-border bg-background px-3 py-1.5"
                      />
                      <button
                        type="button"
                        disabled={singleActionSaving || hasOpenPunch}
                        onClick={() => void handleSinglePunch("punch_in")}
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                      >
                        Mark Punch In
                      </button>
                      <button
                        type="button"
                        disabled={singleActionSaving || !hasOpenPunch}
                        onClick={() => void handleSinglePunch("punch_out")}
                        className="rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-500 disabled:opacity-40 cursor-pointer"
                      >
                        Mark Punch Out
                      </button>
                    </div>
                  </div>

                  {/* Punch Sessions Editor */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const cleanPunches = punchesList
                        .filter((p) => p.checkIn)
                        .map((p) => ({
                          ...p,
                          checkOut: p.checkOut || undefined,
                        }));
                      await markAttendance({
                        workspaceId,
                        body: {
                          employeeId: activeModal.row.employee._id,
                          date,
                          punches: cleanPunches,
                          autoEvaluate: true,
                          actionLabel: `Updated ${cleanPunches.length} punch(es)`,
                        },
                      }).unwrap();
                      toast.success("Punches updated & evaluated against shift");
                      setActiveModal(null);
                    }}
                    className="space-y-3 border-t border-border pt-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">Punch Sessions</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPunchesList((prev) => [...prev, { checkIn: "", checkOut: "" }])
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary cursor-pointer"
                      >
                        <Plus className="h-3 w-3" /> Add Punch
                      </button>
                    </div>
                    {punchesList.length === 0 ? (
                      <div className="text-[11px] text-muted">No punch sessions recorded.</div>
                    ) : (
                      punchesList.map((p, idx) => (
                        <div key={idx} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                          <input
                            type="time"
                            required
                            value={p.checkIn}
                            onChange={(e) =>
                              setPunchesList((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, checkIn: e.target.value } : item
                                )
                              )
                            }
                            className="rounded-xl border border-border bg-background px-3 py-2"
                          />
                          <input
                            type="time"
                            value={p.checkOut || ""}
                            onChange={(e) =>
                              setPunchesList((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, checkOut: e.target.value } : item
                                )
                              )
                            }
                            className="rounded-xl border border-border bg-background px-3 py-2"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPunchesList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded-lg p-1.5 text-muted hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                    >
                      Save Punches
                    </button>
                  </form>
                </div>
              );
            })()}

            {activeModal.type === "breaks" && (() => {
              const hasOpenBreak = breaksList.some((b) => b.startTime && !b.endTime);
              const handleSingleBreak = async (action: "break_in" | "break_out") => {
                if (!workspaceId || !singleBreakTime) {
                  toast.error("Select a valid time");
                  return;
                }
                setSingleActionSaving(true);
                try {
                  await markAttendance({
                    workspaceId,
                    body: {
                      employeeId: activeModal.row.employee._id,
                      date,
                      punchAction: action,
                      time: singleBreakTime,
                      breakType: singleBreakType,
                      autoEvaluate: true,
                    },
                  }).unwrap();
                  toast.success(
                    action === "break_in"
                      ? `Marked Break In at ${singleBreakTime}`
                      : `Marked Break Out at ${singleBreakTime}`
                  );
                  setActiveModal(null);
                } catch (err: unknown) {
                  const msg =
                    (err as { data?: { message?: string } })?.data?.message ||
                    "Failed to mark break";
                  toast.error(msg);
                } finally {
                  setSingleActionSaving(false);
                }
              };
              return (
                <div className="space-y-4 text-xs">
                  {/* Mark Break Start / End Separately */}
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">
                        Mark Break Start / End Separately
                      </span>
                      <span className="text-[10px] font-semibold uppercase text-muted">
                        {hasOpenBreak ? "Active Break" : "No Active Break"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="time"
                        value={singleBreakTime}
                        onChange={(e) => setSingleBreakTime(e.target.value)}
                        className="rounded-xl border border-border bg-background px-3 py-1.5"
                      />
                      <select
                        value={singleBreakType}
                        onChange={(e) =>
                          setSingleBreakType(e.target.value as BreakSession["type"])
                        }
                        disabled={hasOpenBreak}
                        className="rounded-xl border border-border bg-background px-2 py-1.5 disabled:opacity-50"
                      >
                        <option value="lunch">Lunch</option>
                        <option value="tea">Tea</option>
                        <option value="personal">Personal</option>
                        <option value="other">Other</option>
                      </select>
                      <button
                        type="button"
                        disabled={singleActionSaving || hasOpenBreak}
                        onClick={() => void handleSingleBreak("break_in")}
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                      >
                        Mark Break In
                      </button>
                      <button
                        type="button"
                        disabled={singleActionSaving || !hasOpenBreak}
                        onClick={() => void handleSingleBreak("break_out")}
                        className="rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-500 disabled:opacity-40 cursor-pointer"
                      >
                        Mark Break Out
                      </button>
                    </div>
                  </div>

                  {/* Break Sessions Editor */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const cleanBreaks = breaksList
                        .filter((b) => b.startTime)
                        .map((b) => ({
                          ...b,
                          endTime: b.endTime || undefined,
                        }));
                      await markAttendance({
                        workspaceId,
                        body: {
                          employeeId: activeModal.row.employee._id,
                          date,
                          breaks: cleanBreaks,
                          autoEvaluate: true,
                          actionLabel: `Updated ${cleanBreaks.length} break(s)`,
                        },
                      }).unwrap();
                      toast.success("Breaks updated & evaluated against shift");
                      setActiveModal(null);
                    }}
                    className="space-y-3 border-t border-border pt-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">Break Sessions</span>
                      <button
                        type="button"
                        onClick={() =>
                          setBreaksList((prev) => [
                            ...prev,
                            { startTime: "", endTime: "", type: "lunch" },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-foreground cursor-pointer"
                      >
                        <Plus className="h-3 w-3" /> Add Break
                      </button>
                    </div>
                    {breaksList.length === 0 ? (
                      <div className="text-[11px] text-muted">No breaks added.</div>
                    ) : (
                      breaksList.map((b, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-2"
                        >
                          <input
                            type="time"
                            required
                            value={b.startTime}
                            onChange={(e) =>
                              setBreaksList((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, startTime: e.target.value } : item
                                )
                              )
                            }
                            className="rounded-xl border border-border bg-background px-2 py-2"
                          />
                          <input
                            type="time"
                            value={b.endTime || ""}
                            onChange={(e) =>
                              setBreaksList((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, endTime: e.target.value } : item
                                )
                              )
                            }
                            className="rounded-xl border border-border bg-background px-2 py-2"
                          />
                          <select
                            value={b.type}
                            onChange={(e) =>
                              setBreaksList((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, type: e.target.value as BreakSession["type"] }
                                    : item
                                )
                              )
                            }
                            className="rounded-xl border border-border bg-background px-2 py-2"
                          >
                            <option value="lunch">Lunch</option>
                            <option value="tea">Tea</option>
                            <option value="personal">Personal</option>
                            <option value="other">Other</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setBreaksList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded-lg p-1.5 text-muted hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                    >
                      Save Breaks
                    </button>
                  </form>
                </div>
              );
            })()}

            {activeModal.type === "logs" && (
              <div className="space-y-4 text-xs">
                {(activeModal.row.attendance?.punches ?? []).length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold text-muted uppercase text-[10px]">
                      Punch Selfies &amp; Locations
                    </div>
                    {(activeModal.row.attendance?.punches ?? []).map((p, i) => (
                      <div key={i} className="rounded-xl border border-border p-3 space-y-1.5">
                        <div className="font-semibold">
                          In: {p.checkIn} • Out: {p.checkOut || "Active"}
                        </div>
                        {p.latitude !== null && p.latitude !== undefined && (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=17/${p.latitude}/${p.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-[11px] text-primary hover:underline mr-3"
                          >
                            In: {p.geofenceName || p.locationAddress || `${p.latitude}, ${p.longitude}`}
                          </a>
                        )}
                        {p.outLatitude !== null && p.outLatitude !== undefined && (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${p.outLatitude}&mlon=${p.outLongitude}#map=17/${p.outLatitude}/${p.outLongitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-[11px] text-muted hover:underline"
                          >
                            Out: {p.outLocationAddress || `${p.outLatitude}, ${p.outLongitude}`}
                          </a>
                        )}
                        {(p.checkInSelfieUrl || p.checkOutSelfieUrl) && (
                          <div className="flex gap-2 pt-1">
                            {p.checkInSelfieUrl && (
                              <img
                                src={p.checkInSelfieUrl}
                                alt="Check-in selfie"
                                className="h-14 w-14 rounded-lg border border-border object-cover"
                              />
                            )}
                            {p.checkOutSelfieUrl && (
                              <img
                                src={p.checkOutSelfieUrl}
                                alt="Check-out selfie"
                                className="h-14 w-14 rounded-lg border border-border object-cover"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {(activeModal.row.attendance?.breaks ?? []).length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold text-muted uppercase text-[10px]">
                      Break Logs
                    </div>
                    {(activeModal.row.attendance?.breaks ?? []).map((b, i) => (
                      <div key={i} className="rounded-xl border border-border p-3 space-y-1">
                        <div className="font-semibold capitalize">
                          {b.type}: {b.startTime} – {b.endTime || "Active"}
                        </div>
                        {b.latitude !== null && b.latitude !== undefined && (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${b.latitude}&mlon=${b.longitude}#map=17/${b.latitude}/${b.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-[11px] text-primary hover:underline mr-3"
                          >
                            Start: {b.locationAddress || `${b.latitude}, ${b.longitude}`}
                          </a>
                        )}
                        {b.endLatitude !== null && b.endLatitude !== undefined && (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${b.endLatitude}&mlon=${b.endLongitude}#map=17/${b.endLatitude}/${b.endLongitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-[11px] text-muted hover:underline"
                          >
                            End: {b.endLocationAddress || `${b.endLatitude}, ${b.endLongitude}`}
                          </a>
                        )}
                        {(b.startSelfieUrl || b.endSelfieUrl) && (
                          <div className="flex gap-2 pt-1">
                            {b.startSelfieUrl && (
                              <img
                                src={b.startSelfieUrl}
                                alt="Break start selfie"
                                className="h-12 w-12 rounded-lg border border-border object-cover"
                              />
                            )}
                            {b.endSelfieUrl && (
                              <img
                                src={b.endSelfieUrl}
                                alt="Break end selfie"
                                className="h-12 w-12 rounded-lg border border-border object-cover"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="font-bold text-muted uppercase text-[10px]">Audit Trail</div>
                  {(activeModal.row.attendance?.logs ?? []).length === 0 ? (
                    <div className="py-4 text-center text-muted">No audit logs recorded yet.</div>
                  ) : (
                    (activeModal.row.attendance?.logs ?? []).map((l, idx) => (
                      <div key={idx} className="rounded-xl border border-border p-3">
                        <div className="font-bold text-foreground">{l.action}</div>
                        <div className="text-[11px] text-muted">
                          By {l.byName || "System"} • {new Date(l.at).toLocaleString()}
                        </div>
                        {l.note && <div className="mt-1 text-foreground">{l.note}</div>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {showBulkModal && (
        <BulkAttendanceModal
          open={showBulkModal}
          onClose={() => setShowBulkModal(false)}
          initialDate={date}
          rows={dailyRows}
          saving={bulkSaving}
          onSubmit={handleBulkSubmit}
        />
      )}

      {showBulkUploadModal && workspaceId && (
        <BulkUploadAttendanceModal
          open={showBulkUploadModal}
          onClose={() => setShowBulkUploadModal(false)}
          workspaceId={workspaceId}
          sampleRows={dailyRows}
        />
      )}
    </div>
  );
}
