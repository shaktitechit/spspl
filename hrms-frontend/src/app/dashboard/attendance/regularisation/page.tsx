"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, Clock, Search, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useCreateRegularisationRequestMutation,
  useGetRegularisationRequestsQuery,
  useUpdateRegularisationStatusMutation,
} from "@/store/api/attendanceApiSlice";
import { useGetEmployeesQuery } from "@/store/api/employeeApiSlice";

function getLocalTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export default function RegularisationRequestsPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const today = useMemo(() => getLocalTodayIso(), []);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [regForm, setRegForm] = useState({
    employeeId: "",
    date: today,
    requestedCheckIn: "",
    requestedCheckOut: "",
    requestedStatus: "present" as "present" | "half_day" | "late" | "on_leave",
    reason: "",
  });

  const { data: regRes, isLoading } = useGetRegularisationRequestsQuery(
    { workspaceId: workspaceId || "" },
    { skip: !workspaceId }
  );
  const { data: employeesRes } = useGetEmployeesQuery(
    { workspaceId: workspaceId || "", status: "active" },
    { skip: !workspaceId }
  );
  const [createReg, { isLoading: creating }] = useCreateRegularisationRequestMutation();
  const [updateRegStatus, { isLoading: updating }] = useUpdateRegularisationStatusMutation();

  const requests = regRes?.data ?? [];
  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const approvedCount = requests.filter((r) => r.status === "approved").length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      const emp = typeof r.employeeId === "object" ? r.employeeId : null;
      const name = `${emp?.firstName || ""} ${emp?.lastName || ""}`.toLowerCase();
      const code = (emp?.employeeCode || "").toLowerCase();
      return name.includes(q) || code.includes(q) || r.date.includes(q);
    });
  }, [requests, statusFilter, search]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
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
    } catch {
      toast.error("Failed to submit regularisation request");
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
          <h1 className="text-lg font-bold text-foreground">Regularisation Requests</h1>
          <p className="text-xs text-muted">
            Submit and review attendance time correction and status regularisation requests.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Requests</span>
            <UserCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{requests.length}</p>
          <p className="mt-1 text-[11px] text-muted">All regularisation submissions</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Pending Review</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{pendingCount}</p>
          <p className="mt-1 text-[11px] text-muted">Awaiting approval</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Approved</span>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{approvedCount}</p>
          <p className="mt-1 text-[11px] text-muted">Applied to attendance logs</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* New Request Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3 self-start text-xs"
        >
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-2.5">
            New Regularisation Request
          </h2>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">Employee *</label>
            <select
              required
              value={regForm.employeeId}
              onChange={(e) => setRegForm((f) => ({ ...f, employeeId: e.target.value }))}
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Date *</label>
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
                    requestedStatus: e.target.value as
                      | "present"
                      | "half_day"
                      | "late"
                      | "on_leave",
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Check-In</label>
              <input
                type="time"
                value={regForm.requestedCheckIn}
                onChange={(e) => setRegForm((f) => ({ ...f, requestedCheckIn: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-muted mb-1">Check-Out</label>
              <input
                type="time"
                value={regForm.requestedCheckOut}
                onChange={(e) => setRegForm((f) => ({ ...f, requestedCheckOut: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">Reason</label>
            <textarea
              rows={2}
              placeholder="Explain missed punch or correction..."
              value={regForm.reason}
              onChange={(e) => setRegForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background p-2.5 text-foreground"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {creating ? "Submitting..." : "Submit Request"}
          </button>
        </form>

        {/* Requests List */}
        <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                placeholder="Search employee or date..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-1.5 text-xs text-foreground"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["all", "pending", "approved", "rejected"] as const).map((st) => (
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
            <p className="py-8 text-center text-xs text-muted">Loading requests...</p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">No regularisation requests found.</p>
          ) : (
            <div className="divide-y divide-border">
              {filtered.map((reg) => {
                const emp = typeof reg.employeeId === "object" ? reg.employeeId : null;
                return (
                  <div
                    key={reg._id}
                    className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold text-foreground">
                        {emp ? `${emp.firstName} ${emp.lastName || ""}` : "Employee"}{" "}
                        <span className="font-mono text-[11px] text-muted">
                          ({emp?.employeeCode || ""})
                        </span>
                      </div>
                      <div className="text-[11px] text-muted">
                        Date: <span className="font-semibold text-foreground">{reg.date}</span> •
                        Requested: <span className="uppercase">{reg.requestedStatus}</span>
                        {reg.requestedCheckIn ? ` • In ${reg.requestedCheckIn}` : ""}
                        {reg.requestedCheckOut ? ` / Out ${reg.requestedCheckOut}` : ""}
                      </div>
                      {reg.reason && <div className="text-[11px] text-muted">{reg.reason}</div>}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          reg.status === "approved"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : reg.status === "rejected"
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-amber-500/15 text-amber-500"
                        }`}
                      >
                        {reg.status}
                      </span>
                      {reg.status === "pending" && workspaceId && (
                        <>
                          <button
                            type="button"
                            disabled={updating}
                            onClick={async () => {
                              await updateRegStatus({
                                workspaceId,
                                requestId: reg._id,
                                body: { status: "approved" },
                              }).unwrap();
                              toast.success("Regularisation approved");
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
                              await updateRegStatus({
                                workspaceId,
                                requestId: reg._id,
                                body: { status: "rejected" },
                              }).unwrap();
                              toast.success("Regularisation rejected");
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
