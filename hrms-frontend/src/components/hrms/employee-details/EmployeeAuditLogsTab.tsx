"use client";

import { useState } from "react";
import { History } from "lucide-react";
import { useGetEmployeeAuditLogsQuery } from "@/store/api/employeeApiSlice";

export function EmployeeAuditLogsTab({
  workspaceId,
  employeeId,
}: {
  workspaceId: string;
  employeeId: string;
}) {
  const [category, setCategory] = useState("all");
  const { data, isLoading } = useGetEmployeeAuditLogsQuery({
    workspaceId,
    employeeId,
    category,
  });

  const logs = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">Activity & Audit Logs</h3>
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs"
        >
          <option value="all">All Categories</option>
          <option value="profile">Profile</option>
          <option value="salary">Salary</option>
          <option value="document">Documents</option>
          <option value="asset">Assets</option>
        </select>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        {isLoading ? (
          <div className="text-xs text-muted">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
            No audit events recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {logs.map((log) => (
              <div key={log._id} className="flex items-start justify-between gap-3 py-3 text-xs">
                <div>
                  <div className="font-semibold text-foreground">{log.summary}</div>
                  <div className="text-[11px] text-muted mt-0.5">
                    By {log.actorName || "Admin"} •{" "}
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary shrink-0">
                  {log.category}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
