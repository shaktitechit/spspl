"use client";

import { CalendarCheck, Check, X } from "lucide-react";
import { toast } from "sonner";
import { useGetEmployeeLeavesQuery } from "@/store/api/employeeApiSlice";
import { useUpdateLeaveStatusMutation } from "@/store/api/leaveApiSlice";

export function EmployeeLeavesTab({
  workspaceId,
  employeeId,
}: {
  workspaceId: string;
  employeeId: string;
}) {
  const { data, isLoading } = useGetEmployeeLeavesQuery({ workspaceId, employeeId });
  const [updateLeaveStatus] = useUpdateLeaveStatusMutation();

  if (isLoading) {
    return <div className="text-xs text-muted">Loading leave balances...</div>;
  }

  const balances = data?.data.balances ?? [];
  const requests = data?.data.requests ?? [];

  const handleDecision = async (requestId: string, status: "approved" | "rejected") => {
    try {
      await updateLeaveStatus({ workspaceId, requestId, body: { status } }).unwrap();
      toast.success(`Leave ${status}`);
    } catch {
      toast.error("Failed to update leave status");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {balances.map((b) => (
          <div key={b.leaveTypeId} className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">{b.name}</span>
              <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-primary">
                {b.code}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {b.remaining}{" "}
              <span className="text-xs font-normal text-muted">/ {b.annualQuota}</span>
            </p>
            <p className="mt-1 text-[11px] text-muted">Used: {b.used} days</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">Leave Requests</h3>
        </div>
        {requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
            No leave requests found for this employee.
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border">
            {requests.map((r) => {
              const lt = typeof r.leaveTypeId === "object" ? r.leaveTypeId : null;
              return (
                <div
                  key={r._id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-foreground">
                      {lt?.name || "Leave"} ({r.days} day{r.days === 1 ? "" : "s"})
                    </div>
                    <div className="text-[11px] text-muted">
                      {r.startDate} → {r.endDate} {r.reason ? `• ${r.reason}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.status === "pending" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDecision(r._id, "approved")}
                          className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(r._id, "rejected")}
                          className="rounded-lg bg-rose-500/15 p-1.5 text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                        {r.status}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
