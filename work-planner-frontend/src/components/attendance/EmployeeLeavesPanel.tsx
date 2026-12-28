"use client";

import { useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useApplyLeaveMutation, useCancelLeaveMutation, useGetMyLeavesQuery } from "@/store/api/attendanceApiSlice";

export function EmployeeLeavesPanel({ workspaceId }: { workspaceId: string }) {
  const {
    data,
    isLoading,
    isFetching,
    refetch,
  } = useGetMyLeavesQuery(workspaceId, {
    pollingInterval: 10000,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const [applyLeave, { isLoading: applying }] = useApplyLeaveMutation();
  const [cancelLeave, { isLoading: cancelling }] = useCancelLeaveMutation();

  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected" | "cancelled"
  >("all");
  const [form, setForm] = useState({
    leaveTypeId: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: "",
  });

  const balances = data?.data.balances ?? [];
  const requests = data?.data.requests ?? [];

  const filteredRequests = useMemo(() => {
    if (statusFilter === "all") return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const counts = useMemo(
    () => ({
      all: requests.length,
      pending: requests.filter((r) => r.status === "pending").length,
      approved: requests.filter((r) => r.status === "approved").length,
      rejected: requests.filter((r) => r.status === "rejected").length,
      cancelled: requests.filter((r) => r.status === "cancelled").length,
    }),
    [requests]
  );

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.leaveTypeId) {
      toast.error("Select a leave type");
      return;
    }
    try {
      await applyLeave({ workspaceId, ...form }).unwrap();
      toast.success("Leave request submitted");
      setForm((f) => ({ ...f, reason: "" }));
    } catch {
      toast.error("Failed to submit leave request");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {balances.map((b) => (
          <div key={b.leaveTypeId} className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{b.name}</span>
              <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-primary">
                {b.code}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold">
              {b.remaining} <span className="text-xs font-normal text-muted">/ {b.annualQuota}</span>
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleApply}
          className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-1 self-start"
        >
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Plus className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold">Apply Leave</h3>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Leave Type *</label>
            <select
              required
              value={form.leaveTypeId}
              onChange={(e) => setForm((f) => ({ ...f, leaveTypeId: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            >
              <option value="">Select leave type...</option>
              {balances.map((b) => (
                <option key={b.leaveTypeId} value={b.leaveTypeId}>
                  {b.name} ({b.remaining} left)
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">From</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">To</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reason</label>
            <textarea
              rows={2}
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={applying}
            className="w-full rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
          >
            {applying ? "Submitting..." : "Submit Leave Request"}
          </button>
        </form>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">My Leave Requests</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-muted hover:text-foreground cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", "pending", "approved", "rejected", "cancelled"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer border ${
                  statusFilter === st
                    ? "bg-primary/15 border-primary/30 text-primary"
                    : "bg-surface-muted/40 border-transparent text-muted hover:text-foreground"
                }`}
              >
                {st} ({counts[st]})
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="text-xs text-muted">Loading...</div>
          ) : filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
              No {statusFilter === "all" ? "" : statusFilter} leave requests yet.
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {filteredRequests.map((r) => {
                const lt = typeof r.leaveTypeId === "object" ? r.leaveTypeId : null;
                const badgeCls =
                  r.status === "approved"
                    ? "bg-emerald-500/15 text-emerald-500"
                    : r.status === "rejected"
                    ? "bg-rose-500/15 text-rose-500"
                    : r.status === "cancelled"
                    ? "bg-slate-500/15 text-slate-400"
                    : "bg-amber-500/15 text-amber-500";
                return (
                  <div key={r._id} className="flex items-center justify-between px-4 py-3 text-xs gap-3">
                    <div className="space-y-0.5">
                      <div className="font-bold">
                        {lt?.name || "Leave"} ({r.days}d)
                      </div>
                      <div className="text-[11px] text-muted">
                        {r.startDate} → {r.endDate}
                      </div>
                      {r.reason && <div className="text-[11px] text-muted">{r.reason}</div>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${badgeCls}`}>
                        {r.status}
                      </span>
                      {(r.status === "pending" || r.status === "approved") && (
                        <button
                          type="button"
                          disabled={cancelling}
                          onClick={async () => {
                            try {
                              await cancelLeave({ requestId: r._id, workspaceId }).unwrap();
                              toast.success("Leave cancelled");
                            } catch {
                              toast.error("Failed to cancel leave");
                            }
                          }}
                          className="rounded-lg border border-border px-2 py-1 text-[10px] font-semibold text-muted hover:text-rose-500 hover:border-rose-500/40 cursor-pointer"
                        >
                          Cancel
                        </button>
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
