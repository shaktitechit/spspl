"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, Check, Clock, Search, ShieldCheck, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGetPendingApprovalsQuery,
  useUpdateAttendanceApprovalMutation,
  useUpdateRegularisationStatusMutation,
} from "@/store/api/attendanceApiSlice";
import {
  useGetLeaveRequestsQuery,
  useUpdateLeaveStatusMutation,
} from "@/store/api/leaveApiSlice";

type ApprovalTab = "attendance" | "regularisation" | "leaves";

export default function PendingApprovalsPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<ApprovalTab>("attendance");

  const { data: pendingRes, isLoading } = useGetPendingApprovalsQuery(workspaceId || "", {
    skip: !workspaceId,
    pollingInterval: 15000,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const { data: leavesRes, isLoading: leavesLoading } = useGetLeaveRequestsQuery(
    { workspaceId: workspaceId || "" },
    {
      skip: !workspaceId,
      pollingInterval: 15000,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    }
  );
  const [updateApproval, { isLoading: updatingAtt }] = useUpdateAttendanceApprovalMutation();
  const [updateRegStatus, { isLoading: updatingReg }] = useUpdateRegularisationStatusMutation();
  const [updateLeaveStatus, { isLoading: updatingLeave }] = useUpdateLeaveStatusMutation();

  const attendancePending = pendingRes?.data.attendancePending ?? [];
  const regularisationPending = pendingRes?.data.regularisationPending ?? [];
  const leavesPending = useMemo(
    () => (leavesRes?.data ?? []).filter((lr) => lr.status === "pending"),
    [leavesRes]
  );

  const filteredAttendance = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attendancePending;
    return attendancePending.filter((item) => {
      const name = `${item.employeeId?.firstName || ""} ${item.employeeId?.lastName || ""}`.toLowerCase();
      const code = (item.employeeId?.employeeCode || "").toLowerCase();
      return name.includes(q) || code.includes(q) || item.date.includes(q);
    });
  }, [attendancePending, search]);

  const filteredRegularisations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return regularisationPending;
    return regularisationPending.filter((reg) => {
      const emp = typeof reg.employeeId === "object" ? reg.employeeId : null;
      const name = `${emp?.firstName || ""} ${emp?.lastName || ""}`.toLowerCase();
      const code = (emp?.employeeCode || "").toLowerCase();
      return name.includes(q) || code.includes(q) || reg.date.includes(q);
    });
  }, [regularisationPending, search]);

  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leavesPending;
    return leavesPending.filter((lr) => {
      const emp = typeof lr.employeeId === "object" ? lr.employeeId : null;
      const lt = typeof lr.leaveTypeId === "object" ? lr.leaveTypeId : null;
      const name = `${emp?.firstName || ""} ${emp?.lastName || ""}`.toLowerCase();
      return (
        name.includes(q) ||
        (lt?.name || "").toLowerCase().includes(q) ||
        lr.startDate.includes(q)
      );
    });
  }, [leavesPending, search]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const totalPending =
    attendancePending.length + regularisationPending.length + leavesPending.length;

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
          <h1 className="text-lg font-bold text-foreground">Pending Approvals</h1>
          <p className="text-xs text-muted">
            Review and approve or reject pending attendance logs, regularisations, and leave requests.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Pending</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{totalPending}</p>
          <p className="mt-1 text-[11px] text-muted">Items awaiting review</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Attendance Pending</span>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{attendancePending.length}</p>
          <p className="mt-1 text-[11px] text-muted">Punches requiring verification</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Regularisation Pending</span>
            <UserCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{regularisationPending.length}</p>
          <p className="mt-1 text-[11px] text-muted">Time correction requests</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Leaves Pending</span>
            <CalendarCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{leavesPending.length}</p>
          <p className="mt-1 text-[11px] text-muted">Leave requests awaiting decision</p>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                id: "attendance" as const,
                label: "Attendance",
                count: attendancePending.length,
                icon: ShieldCheck,
              },
              {
                id: "regularisation" as const,
                label: "Regularisation",
                count: regularisationPending.length,
                icon: UserCheck,
              },
              {
                id: "leaves" as const,
                label: "Leaves",
                count: leavesPending.length,
                icon: CalendarCheck,
              },
            ]
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-primary/15 border-primary/30 text-primary shadow-xs"
                    : "bg-card border-border text-muted hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? "bg-primary text-primary-foreground" : "bg-surface-muted text-foreground"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            placeholder="Search employee, type, or date..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-xs text-foreground"
          />
        </div>
      </div>

      {isLoading || leavesLoading ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-xs text-muted">
          Loading pending approvals...
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
          {/* Attendance Tab */}
          {activeTab === "attendance" && (
            <>
              <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">
                Attendance Pending ({filteredAttendance.length})
              </h2>
              {filteredAttendance.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted">No pending attendance logs.</p>
              ) : (
                <div className="space-y-3">
                  {filteredAttendance.map((item) => (
                    <div
                      key={item._id}
                      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface-muted/20 p-3.5"
                    >
                      <div className="space-y-0.5 text-xs">
                        <div className="font-bold text-foreground">
                          {item.employeeId?.firstName} {item.employeeId?.lastName}{" "}
                          <span className="font-mono text-[11px] text-muted">
                            ({item.employeeId?.employeeCode})
                          </span>
                        </div>
                        <div className="text-[11px] text-muted">
                          Date: {item.date} • Status:{" "}
                          <span className="font-semibold uppercase text-foreground">{item.status}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={updatingAtt}
                          onClick={async () => {
                            if (!workspaceId) return;
                            await updateApproval({
                              workspaceId,
                              attendanceId: item._id,
                              approvalStatus: "approved",
                            }).unwrap();
                            toast.success("Attendance approved");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={updatingAtt}
                          onClick={async () => {
                            if (!workspaceId) return;
                            await updateApproval({
                              workspaceId,
                              attendanceId: item._id,
                              approvalStatus: "rejected",
                            }).unwrap();
                            toast.success("Attendance rejected");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Regularisation Tab */}
          {activeTab === "regularisation" && (
            <>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 className="text-sm font-bold text-foreground">
                  Regularisation Pending ({filteredRegularisations.length})
                </h2>
                <Link
                  href="/dashboard/attendance/regularisation"
                  className="text-[11px] font-semibold text-primary hover:underline"
                >
                  View All Requests
                </Link>
              </div>
              {filteredRegularisations.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted">
                  No pending regularisation requests.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredRegularisations.map((reg) => {
                    const emp = typeof reg.employeeId === "object" ? reg.employeeId : null;
                    return (
                      <div
                        key={reg._id}
                        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface-muted/20 p-3.5"
                      >
                        <div className="space-y-0.5 text-xs">
                          <div className="font-bold text-foreground">
                            {emp?.firstName} {emp?.lastName}{" "}
                            <span className="font-mono text-[11px] text-muted">
                              ({reg.date})
                            </span>
                          </div>
                          <div className="text-[11px] text-muted">
                            Requested: {reg.requestedStatus}
                            {reg.requestedCheckIn ? ` • In ${reg.requestedCheckIn}` : ""}
                            {reg.requestedCheckOut ? ` / Out ${reg.requestedCheckOut}` : ""}
                          </div>
                          {reg.reason && (
                            <div className="text-[11px] text-muted">Reason: {reg.reason}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={updatingReg}
                            onClick={async () => {
                              if (!workspaceId) return;
                              await updateRegStatus({
                                workspaceId,
                                requestId: reg._id,
                                body: { status: "approved" },
                              }).unwrap();
                              toast.success("Regularisation approved");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingReg}
                            onClick={async () => {
                              if (!workspaceId) return;
                              await updateRegStatus({
                                workspaceId,
                                requestId: reg._id,
                                body: { status: "rejected" },
                              }).unwrap();
                              toast.success("Regularisation rejected");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Leaves Tab */}
          {activeTab === "leaves" && (
            <>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 className="text-sm font-bold text-foreground">
                  Leaves Pending ({filteredLeaves.length})
                </h2>
                <Link
                  href="/dashboard/attendance/leaves"
                  className="text-[11px] font-semibold text-primary hover:underline"
                >
                  View All Leaves
                </Link>
              </div>
              {filteredLeaves.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted">
                  No pending leave requests.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredLeaves.map((lr) => {
                    const emp = typeof lr.employeeId === "object" ? lr.employeeId : null;
                    const lt = typeof lr.leaveTypeId === "object" ? lr.leaveTypeId : null;
                    return (
                      <div
                        key={lr._id}
                        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface-muted/20 p-3.5"
                      >
                        <div className="space-y-0.5 text-xs">
                          <div className="font-bold text-foreground">
                            {emp ? `${emp.firstName} ${emp.lastName || ""}` : "Employee"} •{" "}
                            <span className="text-primary">{lt?.name || "Leave"}</span>
                          </div>
                          <div className="text-[11px] text-muted">
                            {lr.startDate} to {lr.endDate} ({lr.days} day(s))
                          </div>
                          {lr.reason && (
                            <div className="text-[11px] text-muted">Reason: {lr.reason}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={updatingLeave}
                            onClick={async () => {
                              if (!workspaceId) return;
                              await updateLeaveStatus({
                                workspaceId,
                                requestId: lr._id,
                                body: { status: "approved" },
                              }).unwrap();
                              toast.success("Leave approved");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingLeave}
                            onClick={async () => {
                              if (!workspaceId) return;
                              await updateLeaveStatus({
                                workspaceId,
                                requestId: lr._id,
                                body: { status: "rejected" },
                              }).unwrap();
                              toast.success("Leave rejected");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
