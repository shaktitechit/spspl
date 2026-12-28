"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, CalendarDays, Check, Clock, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useCreateLeaveRequestMutation,
  useGetLeaveRequestsQuery,
  useGetLeaveTypesQuery,
  useUpdateLeaveStatusMutation,
} from "@/store/api/leaveApiSlice";
import { useGetEmployeesQuery } from "@/store/api/employeeApiSlice";

function getLocalTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export default function LeaveRequestsPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const today = useMemo(() => getLocalTodayIso(), []);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected" | "cancelled"
  >("all");
  const [search, setSearch] = useState("");
  const [leaveForm, setLeaveForm] = useState({
    employeeId: "",
    leaveTypeId: "",
    startDate: today,
    endDate: today,
    reason: "",
  });

  const { data: leavesRes, isLoading } = useGetLeaveRequestsQuery(
    { workspaceId: workspaceId || "" },
    {
      skip: !workspaceId,
      pollingInterval: 15000,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    }
  );
  const { data: leaveTypesRes } = useGetLeaveTypesQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const { data: employeesRes } = useGetEmployeesQuery(
    { workspaceId: workspaceId || "", status: "active" },
    { skip: !workspaceId }
  );

  const [createLeave, { isLoading: creating }] = useCreateLeaveRequestMutation();
  const [updateLeaveStatus, { isLoading: updating }] = useUpdateLeaveStatusMutation();

  const leaveRequests = leavesRes?.data ?? [];
  const leaveTypes = leaveTypesRes?.data ?? [];
  const pendingCount = leaveRequests.filter((l) => l.status === "pending").length;
  const approvedCount = leaveRequests.filter((l) => l.status === "approved").length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaveRequests.filter((lr) => {
      if (statusFilter !== "all" && lr.status !== statusFilter) return false;
      if (!q) return true;
      const emp = typeof lr.employeeId === "object" ? lr.employeeId : null;
      const lt = typeof lr.leaveTypeId === "object" ? lr.leaveTypeId : null;
      const name = `${emp?.firstName || ""} ${emp?.lastName || ""}`.toLowerCase();
      return (
        name.includes(q) ||
        (lt?.name || "").toLowerCase().includes(q) ||
        lr.startDate.includes(q)
      );
    });
  }, [leaveRequests, statusFilter, search]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      await createLeave({ workspaceId, body: leaveForm }).unwrap();
      toast.success("Leave request submitted");
      setLeaveForm({
        employeeId: "",
        leaveTypeId: "",
        startDate: today,
        endDate: today,
        reason: "",
      });
    } catch {
      toast.error("Failed to submit leave request");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Daily Attendance</span>
          </Link>
          <h1 className="text-lg font-bold text-foreground">Leave Requests</h1>
          <p className="text-xs text-muted">
            Apply for employee leaves and approve or reject pending leave requests.
          </p>
        </div>

        <Link
          href="/dashboard/attendance/leave-policy"
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-primary hover:bg-surface-muted transition"
        >
          <CalendarCheck className="h-3.5 w-3.5" />
          <span>Leave Policy</span>
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Leave Requests</span>
            <CalendarDays className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{leaveRequests.length}</p>
          <p className="mt-1 text-[11px] text-muted">{leaveTypes.length} active leave types</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Pending Approval</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{pendingCount}</p>
          <p className="mt-1 text-[11px] text-muted">Awaiting manager/HR action</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Approved Leaves</span>
            <CalendarCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{approvedCount}</p>
          <p className="mt-1 text-[11px] text-muted">Synced with attendance calendar</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* New Leave Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3 self-start text-xs"
        >
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-2.5">
            New Leave Request
          </h2>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">Employee *</label>
            <select
              required
              value={leaveForm.employeeId}
              onChange={(e) => setLeaveForm((f) => ({ ...f, employeeId: e.target.value }))}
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
            <label className="block text-[11px] font-semibold text-muted mb-1">Leave Type *</label>
            <select
              required
              value={leaveForm.leaveTypeId}
              onChange={(e) => setLeaveForm((f) => ({ ...f, leaveTypeId: e.target.value }))}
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm((f) => ({ ...f, startDate: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">End Date *</label>
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm((f) => ({ ...f, endDate: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">Reason</label>
            <textarea
              rows={2}
              placeholder="Optional reason..."
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background p-2.5 text-foreground"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {creating ? "Submitting..." : "Submit Leave Request"}
          </button>
        </form>

        {/* Leave Requests List */}
        <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                placeholder="Search employee or leave type..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-1.5 text-xs text-foreground"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["all", "pending", "approved", "rejected", "cancelled"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                    statusFilter === st
                      ? "bg-primary/15 text-primary border border-primary/30"
                      : "bg-surface-muted/50 text-muted border border-transparent hover:text-foreground"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <p className="py-8 text-center text-xs text-muted">Loading leave requests...</p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">No leave requests found.</p>
          ) : (
            <div className="divide-y divide-border">
              {filtered.map((lr) => {
                const emp = typeof lr.employeeId === "object" ? lr.employeeId : null;
                const lt = typeof lr.leaveTypeId === "object" ? lr.leaveTypeId : null;
                return (
                  <div
                    key={lr._id}
                    className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold text-foreground">
                        {emp ? `${emp.firstName} ${emp.lastName || ""}` : "Employee"} •{" "}
                        <span className="text-primary">{lt?.name || "Leave"}</span>
                      </div>
                      <div className="text-[11px] text-muted">
                        {lr.startDate} to {lr.endDate} ({lr.days} day(s))
                      </div>
                      {lr.reason && <div className="text-[11px] text-muted">{lr.reason}</div>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          lr.status === "approved"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : lr.status === "rejected"
                            ? "bg-rose-500/15 text-rose-500"
                            : lr.status === "cancelled"
                            ? "bg-slate-500/15 text-slate-400"
                            : "bg-amber-500/15 text-amber-500"
                        }`}
                      >
                        {lr.status}
                      </span>
                      {(lr.status === "pending" || lr.status === "approved") && workspaceId && (
                        <button
                          type="button"
                          disabled={updating}
                          onClick={async () => {
                            await updateLeaveStatus({
                              workspaceId,
                              requestId: lr._id,
                              body: { status: "cancelled" },
                            }).unwrap();
                            toast.success("Leave cancelled");
                          }}
                          className="rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-muted hover:text-rose-500 hover:border-rose-500/40 cursor-pointer"
                          title="Cancel Leave"
                        >
                          Cancel
                        </button>
                      )}
                      {lr.status === "pending" && workspaceId && (
                        <>
                          <button
                            type="button"
                            disabled={updating}
                            onClick={async () => {
                              await updateLeaveStatus({
                                workspaceId,
                                requestId: lr._id,
                                body: { status: "approved" },
                              }).unwrap();
                              toast.success("Leave approved");
                            }}
                            className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                            title="Approve"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={updating}
                            onClick={async () => {
                              await updateLeaveStatus({
                                workspaceId,
                                requestId: lr._id,
                                body: { status: "rejected" },
                              }).unwrap();
                              toast.success("Leave rejected");
                            }}
                            className="rounded-lg bg-rose-500/15 p-1.5 text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                            title="Reject"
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
          )}
        </div>
      </div>
    </div>
  );
}
