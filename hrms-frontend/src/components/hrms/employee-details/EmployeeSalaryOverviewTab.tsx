"use client";

import { BadgePercent, Receipt, Wallet } from "lucide-react";
import { useGetEmployeeSalaryOverviewQuery } from "@/store/api/employeeApiSlice";

export function EmployeeSalaryOverviewTab({
  workspaceId,
  employeeId,
  currency,
}: {
  workspaceId: string;
  employeeId: string;
  currency: string;
}) {
  const { data, isLoading } = useGetEmployeeSalaryOverviewQuery({ workspaceId, employeeId });

  if (isLoading) {
    return <div className="text-xs text-muted">Loading salary overview...</div>;
  }

  const s = data?.data.salaryStructure || { basic: 0, hra: 0, allowances: 0, deductions: 0 };
  const gross = (s.basic || 0) + (s.hra || 0) + (s.allowances || 0);
  const net = gross - (s.deductions || 0);
  const payslips = data?.data.payslips ?? [];
  const revisions = data?.data.revisions ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Monthly Gross</span>
            <Wallet className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {currency} {gross.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Deductions</span>
            <BadgePercent className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {currency} {(s.deductions || 0).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Net Monthly Pay</span>
            <Receipt className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-primary">
            {currency} {net.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-foreground">Recent Payslips</h3>
          {payslips.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted">
              No payslips generated yet.
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {payslips.map((p) => (
                <div key={p._id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <div>
                    <div className="font-bold">
                      {new Date(2000, p.month - 1, 1).toLocaleString("en", { month: "short" })}{" "}
                      {p.year}
                    </div>
                    <div className="text-[11px] text-muted">{p.payableDays} payable days</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-foreground">
                      {currency} {p.netPay.toLocaleString()}
                    </div>
                    <div className="text-[10px] uppercase text-primary font-bold">{p.status}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-foreground">Salary Revisions</h3>
          {revisions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted">
              No salary revision history.
            </div>
          ) : (
            <div className="space-y-2.5">
              {revisions.map((r) => (
                <div
                  key={r._id}
                  className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold">
                      {currency} {r.currentCtc.toLocaleString()} →{" "}
                      <span className="text-primary">{currency} {r.proposedCtc.toLocaleString()}</span>
                    </div>
                    <div className="text-[11px] text-muted">Effective {r.effectiveFrom}</div>
                  </div>
                  <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
