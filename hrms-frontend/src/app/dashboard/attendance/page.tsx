"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  Plus,
  Search,
  Settings,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { BreakSession, PunchSession } from "@/types/hrms";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useAssignRosterCellMutation,
  useBulkAssignRosterMutation,
  useBulkMarkAttendanceMutation,
  useCopyRosterWeekMutation,
  useCreateRegularisationRequestMutation,
  useGetDailyAttendanceQuery,
  useGetMonthlyAttendanceSummaryQuery,
  useGetPendingApprovalsQuery,
  useGetRegularisationRequestsQuery,
  useGetRosterGridQuery,
  useGetShiftsQuery,
  useMarkAttendanceMutation,
  useUpdateAttendanceApprovalMutation,
  useUpdateRegularisationStatusMutation,
  type DailyAttendanceRow,
} from "@/store/api/attendanceApiSlice";
import { useGetEmployeesQuery } from "@/store/api/employeeApiSlice";
import { useGetAuthDepartmentsQuery } from "@/store/api/directoryApiSlice";
import {
  useCreateLeaveRequestMutation,
  useGetLeaveRequestsQuery,
  useGetLeaveTypesQuery,
  useUpdateLeaveStatusMutation,
} from "@/store/api/leaveApiSlice";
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
  const [tab, setTab] = useState<"summary" | "roster" | "monthly" | "leaves">("summary");

  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [deptFilter, setDeptFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(today));
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);

  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());

  // Roster selection & modals
  const [selectedRosterEmpIds, setSelectedRosterEmpIds] = useState<string[]>([]);
  const [editingCell, setEditingCell] = useState<{ empId: string; date: string } | null>(null);
  const [showBulkRoster, setShowBulkRoster] = useState(false);
  const [bulkRoster, setBulkRoster] = useState({
    startDate: weekStart,
    endDate: weekEnd,
    shiftId: "",
    department: "all",
    weeklyOffDays: [0] as number[],
  });

  // Summary action modals
  const [activeModal, setActiveModal] = useState<
    | null
    | { type: "fine"; row: DailyAttendanceRow }
    | { type: "ot"; row: DailyAttendanceRow }
    | { type: "note"; row: DailyAttendanceRow }
    | { type: "logs"; row: DailyAttendanceRow }
    | { type: "work"; row: DailyAttendanceRow }
    | { type: "punch"; row: DailyAttendanceRow }
    | { type: "approvals" }
    | { type: "regularisation" }
  >(null);

  const [fineForm, setFineForm] = useState({ minutes: 0, amount: 0, reason: "" });
  const [otForm, setOtForm] = useState({ minutes: 0, amount: 0 });
  const [noteText, setNoteText] = useState("");
  const [workText, setWorkText] = useState("");
  const [punchesList, setPunchesList] = useState<PunchSession[]>([]);
  const [breaksList, setBreaksList] = useState<BreakSession[]>([]);
  const [regForm, setRegForm] = useState({
    employeeId: "",
    date: today,
    requestedCheckIn: "",
    requestedCheckOut: "",
    requestedStatus: "present" as "present" | "half_day" | "late" | "on_leave",
    reason: "",
  });

  const { data: authDeptsRes } = useGetAuthDepartmentsQuery();
  const authDepartments = authDeptsRes?.data ?? [];

  const { data: dailyRes, isLoading: dailyLoading } = useGetDailyAttendanceQuery(
    { workspaceId: workspaceId || "", date, department: deptFilter },
    { skip: !workspaceId || tab !== "summary" }
  );
  const { data: rosterRes, isLoading: rosterLoading } = useGetRosterGridQuery(
    {
      workspaceId: workspaceId || "",
      startDate: weekStart,
      endDate: weekEnd,
      department: deptFilter,
    },
    { skip: !workspaceId || tab !== "roster" }
  );
  const { data: monthlyRes, isLoading: monthlyLoading } = useGetMonthlyAttendanceSummaryQuery(
    { workspaceId: workspaceId || "", month, year },
    { skip: !workspaceId || tab !== "monthly" }
  );
  const { data: leavesRes } = useGetLeaveRequestsQuery(
    { workspaceId: workspaceId || "" },
    { skip: !workspaceId || tab !== "leaves" }
  );
  const { data: leaveTypesRes } = useGetLeaveTypesQuery(workspaceId || "", {
    skip: !workspaceId || tab !== "leaves",
  });
  const { data: employeesRes } = useGetEmployeesQuery(
    { workspaceId: workspaceId || "", status: "active" },
    { skip: !workspaceId }
  );
  const { data: shiftsRes } = useGetShiftsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const { data: pendingRes } = useGetPendingApprovalsQuery(workspaceId || "", {
    skip: !workspaceId || activeModal?.type !== "approvals",
  });
  const { data: regListRes } = useGetRegularisationRequestsQuery(
    { workspaceId: workspaceId || "" },
    { skip: !workspaceId || activeModal?.type !== "regularisation" }
  );

  const [markAttendance] = useMarkAttendanceMutation();
  const [bulkMark, { isLoading: bulkSaving }] = useBulkMarkAttendanceMutation();
  const [assignRosterCell] = useAssignRosterCellMutation();
  const [bulkAssignRoster, { isLoading: bulkRosterSaving }] = useBulkAssignRosterMutation();
  const [copyRosterWeek, { isLoading: copyingWeek }] = useCopyRosterWeekMutation();
  const [updateApproval] = useUpdateAttendanceApprovalMutation();
  const [createReg] = useCreateRegularisationRequestMutation();
  const [updateRegStatus] = useUpdateRegularisationStatusMutation();
  const [createLeave] = useCreateLeaveRequestMutation();
  const [updateLeaveStatus] = useUpdateLeaveStatusMutation();

  const [leaveForm, setLeaveForm] = useState({
    employeeId: "",
    leaveTypeId: "",
    startDate: today,
    endDate: today,
    reason: "",
  });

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

  const rosterRows = useMemo(() => {
    const rows = rosterRes?.data.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      ({ employee }) =>
        `${employee.firstName} ${employee.lastName || ""}`.toLowerCase().includes(q) ||
        employee.employeeCode.toLowerCase().includes(q)
    );
  }, [rosterRes, search]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const summary = dailyRes?.data.summary;
  const shifts = shiftsRes?.data ?? [];
  const rosterData = rosterRes?.data;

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

  const handleBulkAddPresent = async () => {
    if (!workspaceId || dailyRows.length === 0) return;
    try {
      await bulkMark({
        workspaceId,
        body: {
          date,
          entries: dailyRows
            .filter((r) => r.roster?.dayType !== "week_off")
            .map((r) => ({
              employeeId: r.employee._id,
              status: r.attendance?.status || "present",
              checkIn: r.attendance?.checkIn || r.effectiveShift?.startTime || undefined,
              checkOut: r.attendance?.checkOut || r.effectiveShift?.endTime || undefined,
            })),
        },
      }).unwrap();
      toast.success(`Bulk attendance updated for ${formatDisplayDate(date)}`);
    } catch {
      toast.error("Bulk mark failed");
    }
  };

  const handleBulkRosterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      const res = await bulkAssignRoster({
        workspaceId,
        body: {
          employeeIds: selectedRosterEmpIds.length > 0 ? selectedRosterEmpIds : undefined,
          startDate: bulkRoster.startDate,
          endDate: bulkRoster.endDate,
          shiftId: bulkRoster.shiftId || shifts.find((s) => s.isDefault)?._id || shifts[0]?._id,
          department: bulkRoster.department,
          weeklyOffDays: bulkRoster.weeklyOffDays,
        },
      }).unwrap();
      toast.success(
        `Roster applied for ${res.data.employeesCount} staff across ${res.data.daysCount} day(s)`
      );
      setShowBulkRoster(false);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to apply roster";
      toast.error(msg);
    }
  };

  const handleCopyPrevWeek = async () => {
    if (!workspaceId) return;
    try {
      const res = await copyRosterWeek({
        workspaceId,
        body: { sourceStartDate: addDays(weekStart, -7), targetStartDate: weekStart },
      }).unwrap();
      toast.success(`Copied ${res.data.copiedEntries} roster entries`);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "No roster entries found in previous week";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-bold text-foreground">
            {tab === "roster" ? "Roster Management" : "Attendance Summary"}
          </h1>
          {summary && summary.otherDatesPendingCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveModal({ type: "approvals" })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-500 cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Approval pending for other dates</span>
              <span className="underline ml-1">View</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-card p-1 text-xs">
            {[
              { id: "summary", label: "Summary" },
              { id: "roster", label: "Roster" },
              { id: "monthly", label: "Monthly" },
              { id: "leaves", label: "Leaves" },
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

          <Link
            href="/dashboard/attendance/settings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-primary hover:bg-surface-muted transition"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Settings</span>
          </Link>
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
              <span className="text-xs font-medium text-muted">
                <span className="inline-block h-2 w-2 rounded-full bg-rose-500 mr-1.5" />
                Total Pending for Approval :{" "}
                <strong className="text-foreground">{summary?.pendingApprovals ?? 0}</strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveModal({ type: "approvals" })}
                className="rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
              >
                Review
              </button>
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
            <button
              type="button"
              onClick={() => setActiveModal({ type: "regularisation" })}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5 text-primary" />
              <span>Regularisation Requests</span>
            </button>
            <button
              type="button"
              disabled={bulkSaving || dailyRows.length === 0}
              onClick={handleBulkAddPresent}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5 text-primary" />
              <span>{bulkSaving ? "Saving..." : "Bulk Add Attendance"}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("leaves")}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
            >
              <CalendarClock className="h-3.5 w-3.5 text-primary" />
              <span>Leaves</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("roster")}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
            >
              <CalendarDays className="h-3.5 w-3.5 text-primary" />
              <span>Shift Roster</span>
            </button>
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
                            </div>

                            <div className="text-xs text-muted">
                              {isAbsent ? (
                                <span className="font-semibold text-rose-500">Absent</span>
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
                                      : [
                                          {
                                            checkIn: effectiveShift?.startTime || "",
                                            checkOut: effectiveShift?.endTime || "",
                                          },
                                        ];
                                  setPunchesList(existingPunches);
                                  setBreaksList(attendance?.breaks || []);
                                  setActiveModal({ type: "punch", row });
                                }}
                                className="hover:underline cursor-pointer"
                              >
                                Punches & Breaks
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setWorkText(attendance?.dailyWorkEntry || "");
                                  setActiveModal({ type: "work", row });
                                }}
                                className="hover:underline cursor-pointer"
                              >
                                Work Entry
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

      {/* ROSTER TAB (Screenshot 3) */}
      {tab === "roster" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  placeholder="Search by name or staff ID"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-xs text-foreground"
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
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2 py-1.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setWeekStart((w) => addDays(w, -7))}
                  className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2">
                  {formatDisplayDate(weekStart)} - {formatDisplayDate(weekEnd)}
                </span>
                <button
                  type="button"
                  onClick={() => setWeekStart((w) => addDays(w, 7))}
                  className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={copyingWeek}
                onClick={handleCopyPrevWeek}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Prev Week</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBulkRoster((b) => ({
                    ...b,
                    startDate: weekStart,
                    endDate: weekEnd,
                    shiftId: b.shiftId || shifts.find((s) => s.isDefault)?._id || shifts[0]?._id || "",
                  }));
                  setShowBulkRoster((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>
                  Bulk Assign{selectedRosterEmpIds.length > 0 ? ` (${selectedRosterEmpIds.length})` : ""}
                </span>
              </button>
            </div>
          </div>

          {showBulkRoster && (
            <form
              onSubmit={handleBulkRosterSubmit}
              className="rounded-2xl border border-primary/30 bg-card p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">
                  Bulk Assign Roster{" "}
                  {selectedRosterEmpIds.length > 0
                    ? `(${selectedRosterEmpIds.length} selected staff)`
                    : "(All matching staff)"}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowBulkRoster(false)}
                  className="text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="date"
                  required
                  value={bulkRoster.startDate}
                  onChange={(e) => setBulkRoster((b) => ({ ...b, startDate: e.target.value }))}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  required
                  value={bulkRoster.endDate}
                  onChange={(e) => setBulkRoster((b) => ({ ...b, endDate: e.target.value }))}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
                <select
                  value={bulkRoster.shiftId}
                  onChange={(e) => setBulkRoster((b) => ({ ...b, shiftId: e.target.value }))}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  {shifts.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.startTime}–{s.endTime})
                    </option>
                  ))}
                </select>
                <select
                  value={bulkRoster.department}
                  onChange={(e) => setBulkRoster((b) => ({ ...b, department: e.target.value }))}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <option value="all">All Departments</option>
                  {authDepartments.map((d) => (
                    <option key={d._id} value={d.code}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold">Weekly Off:</span>
                  {WEEK_DAYS.map((wd) => {
                    const checked = bulkRoster.weeklyOffDays.includes(wd.idx);
                    return (
                      <button
                        key={wd.idx}
                        type="button"
                        onClick={() =>
                          setBulkRoster((b) => ({
                            ...b,
                            weeklyOffDays: checked
                              ? b.weeklyOffDays.filter((x) => x !== wd.idx)
                              : [...b.weeklyOffDays, wd.idx],
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                          checked
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background text-muted"
                        }`}
                      >
                        {wd.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  disabled={bulkRosterSaving}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                >
                  {bulkRosterSaving ? "Applying..." : "Apply Roster"}
                </button>
              </div>
            </form>
          )}

          {/* 7-Day Matrix */}
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {rosterLoading ? (
              <div className="p-8 text-center text-xs text-muted">Loading roster...</div>
            ) : !rosterData || rosterRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-muted">No staff found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-muted/30">
                    <tr>
                      <th className="px-4 py-3 min-w-[200px]">
                        <label className="inline-flex items-center gap-2 font-bold text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={
                              rosterRows.length > 0 &&
                              selectedRosterEmpIds.length === rosterRows.length
                            }
                            onChange={(e) =>
                              setSelectedRosterEmpIds(
                                e.target.checked ? rosterRows.map((r) => r.employee._id) : []
                              )
                            }
                          />
                          <span>All Staff</span>
                        </label>
                      </th>
                      {rosterData.dates.map((d) => {
                        const dt = new Date(`${d}T00:00:00Z`);
                        const weekday = dt.toLocaleDateString("en", {
                          weekday: "long",
                          timeZone: "UTC",
                        });
                        const dayNum = d.slice(8);
                        const isToday = d === today;
                        return (
                          <th key={d} className="px-2 py-3 text-center min-w-[125px] font-medium">
                            <span className="text-muted">{weekday}</span>{" "}
                            <span
                              className={`ml-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold ${
                                isToday ? "bg-primary text-primary-foreground" : "text-foreground"
                              }`}
                            >
                              {dayNum}
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rosterRows.map(({ employee, days }) => {
                      const checked = selectedRosterEmpIds.includes(employee._id);
                      const defaultShiftName =
                        typeof employee.shiftId === "object" && employee.shiftId
                          ? employee.shiftId.name
                          : "DEFAULT SHIFT";

                      return (
                        <tr key={employee._id} className="hover:bg-surface-muted/20">
                          <td className="px-4 py-4">
                            <label className="flex items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={checked}
                                onChange={() =>
                                  setSelectedRosterEmpIds((prev) =>
                                    checked
                                      ? prev.filter((id) => id !== employee._id)
                                      : [...prev, employee._id]
                                  )
                                }
                              />
                              <div>
                                <div className="font-semibold text-foreground">
                                  {employee.firstName} {employee.lastName}
                                </div>
                                <div className="text-[10px] uppercase tracking-wide text-muted">
                                  {defaultShiftName}
                                </div>
                              </div>
                            </label>
                          </td>
                          {rosterData.dates.map((d) => {
                            const entry = days[d];
                            const isEditing =
                              editingCell?.empId === employee._id && editingCell?.date === d;
                            const shiftObj =
                              entry && typeof entry.shiftId === "object" ? entry.shiftId : null;

                            return (
                              <td key={d} className="px-2 py-3 text-center align-middle">
                                {isEditing ? (
                                  <select
                                    autoFocus
                                    onBlur={() => setEditingCell(null)}
                                    defaultValue={
                                      entry?.dayType === "week_off"
                                        ? "WEEK_OFF"
                                        : entry?.dayType === "holiday"
                                        ? "HOLIDAY"
                                        : shiftObj?._id || ""
                                    }
                                    onChange={async (e) => {
                                      if (!workspaceId) return;
                                      const val = e.target.value;
                                      await assignRosterCell({
                                        workspaceId,
                                        body:
                                          val === "WEEK_OFF"
                                            ? {
                                                employeeId: employee._id,
                                                date: d,
                                                dayType: "week_off",
                                              }
                                            : val === "HOLIDAY"
                                            ? {
                                                employeeId: employee._id,
                                                date: d,
                                                dayType: "holiday",
                                              }
                                            : {
                                                employeeId: employee._id,
                                                date: d,
                                                dayType: "working",
                                                shiftId: val || null,
                                              },
                                      }).unwrap();
                                      setEditingCell(null);
                                      toast.success("Roster updated");
                                    }}
                                    className="w-full rounded-lg border border-primary bg-background px-1.5 py-1 text-[11px]"
                                  >
                                    <option value="">Default</option>
                                    {shifts.map((s) => (
                                      <option key={s._id} value={s._id}>
                                        {s.name}
                                      </option>
                                    ))}
                                    <option value="WEEK_OFF">Weekly Off</option>
                                    <option value="HOLIDAY">Holiday</option>
                                  </select>
                                ) : entry?.dayType === "week_off" ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCell({ empId: employee._id, date: d })}
                                    className="w-full rounded-lg bg-surface-muted px-2 py-1.5 text-[11px] font-semibold text-foreground hover:bg-primary/10 cursor-pointer"
                                  >
                                    Weekly Off
                                  </button>
                                ) : entry?.dayType === "holiday" ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCell({ empId: employee._id, date: d })}
                                    className="w-full rounded-lg bg-amber-500/15 px-2 py-1.5 text-[11px] font-semibold text-amber-500 cursor-pointer"
                                  >
                                    Holiday
                                  </button>
                                ) : shiftObj ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCell({ empId: employee._id, date: d })}
                                    className="w-full rounded-lg bg-primary/10 px-2 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                                  >
                                    {shiftObj.name}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCell({ empId: employee._id, date: d })}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-primary hover:bg-primary/10 transition cursor-pointer"
                                    title="Assign Shift or Weekly Off"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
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
      {tab === "leaves" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!workspaceId) return;
              await createLeave({ workspaceId, body: leaveForm }).unwrap();
              toast.success("Leave request submitted");
              setLeaveForm({
                employeeId: "",
                leaveTypeId: "",
                startDate: today,
                endDate: today,
                reason: "",
              });
            }}
            className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3 self-start"
          >
            <h2 className="text-sm font-bold text-foreground">New Leave Request</h2>
            <select
              required
              value={leaveForm.employeeId}
              onChange={(e) => setLeaveForm((f) => ({ ...f, employeeId: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            >
              <option value="">Select Employee *</option>
              {(employeesRes?.data ?? []).map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.employeeCode} — {emp.firstName} {emp.lastName}
                </option>
              ))}
            </select>
            <select
              required
              value={leaveForm.leaveTypeId}
              onChange={(e) => setLeaveForm((f) => ({ ...f, leaveTypeId: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            >
              <option value="">Select Leave Type *</option>
              {(leaveTypesRes?.data ?? []).map((lt) => (
                <option key={lt._id} value={lt._id}>
                  {lt.name} ({lt.code})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm((f) => ({ ...f, startDate: e.target.value }))}
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm((f) => ({ ...f, endDate: e.target.value }))}
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              placeholder="Reason"
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
            >
              Submit Leave Request
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-bold text-foreground mb-4">Leave Requests</h2>
            <div className="divide-y divide-border">
              {(leavesRes?.data ?? []).map((lr) => {
                const emp = typeof lr.employeeId === "object" ? lr.employeeId : null;
                const lt = typeof lr.leaveTypeId === "object" ? lr.leaveTypeId : null;
                return (
                  <div key={lr._id} className="flex items-center justify-between py-3 gap-3">
                    <div>
                      <div className="text-xs font-bold text-foreground">
                        {emp ? `${emp.firstName} ${emp.lastName || ""}` : "Employee"} •{" "}
                        <span className="text-primary">{lt?.name || "Leave"}</span>
                      </div>
                      <div className="text-[11px] text-muted">
                        {lr.startDate} to {lr.endDate} ({lr.days} day(s))
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase">
                        {lr.status}
                      </span>
                      {lr.status === "pending" && workspaceId && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateLeaveStatus({
                                workspaceId,
                                requestId: lr._id,
                                body: { status: "approved" },
                              })
                            }
                            className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-500 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateLeaveStatus({
                                workspaceId,
                                requestId: lr._id,
                                body: { status: "rejected" },
                              })
                            }
                            className="rounded-lg bg-rose-500/15 p-1.5 text-rose-500 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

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
                {activeModal.type === "work" && "Daily Work Entry"}
                {activeModal.type === "punch" && "Punches & Breaks"}
                {activeModal.type === "approvals" && "Pending Approvals"}
                {activeModal.type === "regularisation" && "Regularisation Requests"}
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

            {activeModal.type === "work" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await markAttendance({
                    workspaceId,
                    body: {
                      employeeId: activeModal.row.employee._id,
                      date,
                      dailyWorkEntry: workText,
                      actionLabel: "Daily work entry updated",
                    },
                  }).unwrap();
                  toast.success("Work entry saved");
                  setActiveModal(null);
                }}
                className="space-y-3 text-xs"
              >
                <textarea
                  rows={3}
                  placeholder="Describe daily work..."
                  value={workText}
                  onChange={(e) => setWorkText(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-3"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                >
                  Save Work Entry
                </button>
              </form>
            )}

            {activeModal.type === "punch" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const cleanPunches = punchesList.filter((p) => p.checkIn);
                  const cleanBreaks = breaksList.filter((b) => b.startTime);
                  await markAttendance({
                    workspaceId,
                    body: {
                      employeeId: activeModal.row.employee._id,
                      date,
                      punches: cleanPunches,
                      breaks: cleanBreaks,
                      autoEvaluate: true,
                      actionLabel: `Updated ${cleanPunches.length} punch(es), ${cleanBreaks.length} break(s)`,
                    },
                  }).unwrap();
                  toast.success("Punches & breaks evaluated against shift");
                  setActiveModal(null);
                }}
                className="space-y-4 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">Punch In / Out Sessions</span>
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
                  {punchesList.map((p, idx) => (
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
                  ))}
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">Breaks</span>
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
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                >
                  Save & Auto-Evaluate
                </button>
              </form>
            )}

            {activeModal.type === "logs" && (
              <div className="space-y-2 text-xs">
                {(activeModal.row.attendance?.logs ?? []).length === 0 ? (
                  <div className="py-6 text-center text-muted">No logs recorded yet.</div>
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
            )}

            {activeModal.type === "approvals" && (
              <div className="space-y-3 text-xs">
                {(pendingRes?.data.attendancePending ?? []).length === 0 &&
                (pendingRes?.data.regularisationPending ?? []).length === 0 ? (
                  <div className="py-6 text-center text-muted">No pending approvals.</div>
                ) : (
                  <>
                    {(pendingRes?.data.attendancePending ?? []).map((item) => (
                      <div
                        key={item._id}
                        className="flex items-center justify-between rounded-xl border border-border p-3"
                      >
                        <div>
                          <div className="font-bold">
                            {item.employeeId?.firstName} {item.employeeId?.lastName} ({item.date})
                          </div>
                          <div className="text-[11px] text-muted">Status: {item.status}</div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateApproval({
                                workspaceId,
                                attendanceId: item._id,
                                approvalStatus: "approved",
                              })
                            }
                            className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-500 cursor-pointer"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateApproval({
                                workspaceId,
                                attendanceId: item._id,
                                approvalStatus: "rejected",
                              })
                            }
                            className="rounded-lg bg-rose-500/15 p-1.5 text-rose-500 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {(pendingRes?.data.regularisationPending ?? []).map((reg) => {
                      const emp = typeof reg.employeeId === "object" ? reg.employeeId : null;
                      return (
                        <div
                          key={reg._id}
                          className="flex items-center justify-between rounded-xl border border-border p-3"
                        >
                          <div>
                            <div className="font-bold">
                              Regularisation: {emp?.firstName} {emp?.lastName} ({reg.date})
                            </div>
                            <div className="text-[11px] text-muted">
                              {reg.requestedStatus} • {reg.reason}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateRegStatus({
                                  workspaceId,
                                  requestId: reg._id,
                                  body: { status: "approved" },
                                })
                              }
                              className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-500 cursor-pointer"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateRegStatus({
                                  workspaceId,
                                  requestId: reg._id,
                                  body: { status: "rejected" },
                                })
                              }
                              className="rounded-lg bg-rose-500/15 p-1.5 text-rose-500 cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}

            {activeModal.type === "regularisation" && (
              <div className="space-y-4 text-xs">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await createReg({ workspaceId, body: regForm }).unwrap();
                    toast.success("Regularisation request submitted");
                    setRegForm({
                      employeeId: "",
                      date: today,
                      requestedCheckIn: "",
                      requestedCheckOut: "",
                      requestedStatus: "present",
                      reason: "",
                    });
                  }}
                  className="space-y-2 rounded-xl border border-border bg-surface-muted/30 p-3"
                >
                  <select
                    required
                    value={regForm.employeeId}
                    onChange={(e) => setRegForm((f) => ({ ...f, employeeId: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  >
                    <option value="">Select Employee *</option>
                    {(employeesRes?.data ?? []).map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.employeeCode} — {emp.firstName} {emp.lastName}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="date"
                      required
                      value={regForm.date}
                      onChange={(e) => setRegForm((f) => ({ ...f, date: e.target.value }))}
                      className="rounded-xl border border-border bg-background px-2 py-2"
                    />
                    <input
                      type="time"
                      value={regForm.requestedCheckIn}
                      onChange={(e) =>
                        setRegForm((f) => ({ ...f, requestedCheckIn: e.target.value }))
                      }
                      className="rounded-xl border border-border bg-background px-2 py-2"
                    />
                    <input
                      type="time"
                      value={regForm.requestedCheckOut}
                      onChange={(e) =>
                        setRegForm((f) => ({ ...f, requestedCheckOut: e.target.value }))
                      }
                      className="rounded-xl border border-border bg-background px-2 py-2"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Reason"
                    value={regForm.reason}
                    onChange={(e) => setRegForm((f) => ({ ...f, reason: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-primary py-2 font-semibold text-primary-foreground cursor-pointer"
                  >
                    Submit Regularisation
                  </button>
                </form>

                <div className="divide-y divide-border">
                  {(regListRes?.data ?? []).map((r) => {
                    const emp = typeof r.employeeId === "object" ? r.employeeId : null;
                    return (
                      <div key={r._id} className="flex items-center justify-between py-2.5">
                        <div>
                          <div className="font-bold">
                            {emp?.firstName} {emp?.lastName} ({r.date})
                          </div>
                          <div className="text-[11px] text-muted">{r.reason}</div>
                        </div>
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-bold uppercase">
                          {r.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
