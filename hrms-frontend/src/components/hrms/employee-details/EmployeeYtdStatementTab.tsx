"use client";

import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { useGetEmployeeYtdStatementQuery } from "@/store/api/employeeApiSlice";

export function EmployeeYtdStatementTab({
  workspaceId,
  employeeId,
  currency,
}: {
  workspaceId: string;
  employeeId: string;
  currency: string;
}) {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, isLoading } = useGetEmployeeYtdStatementQuery({ workspaceId, employeeId, year });

  const totals = data?.data.totals;
  const monthly = data?.data.monthly ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">YTD Earnings & Deductions</h3>
        </div>
        <input
          type="number"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="w-24 rounded-xl border border-border bg-card px-3 py-1.5 text-xs"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">YTD Gross</div>
          <p className="mt-2 text-xl font-bold text-foreground">
            {currency} {(totals?.grossPay ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">YTD Deductions</div>
          <p className="mt-2 text-xl font-bold text-rose-500">
            {currency} {(totals?.deductions ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">YTD Net Paid</div>
          <p className="mt-2 text-xl font-bold text-primary">
            {currency} {(totals?.netPay ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">Payable Days</div>
          <p className="mt-2 text-xl font-bold text-foreground">{totals?.payableDays ?? 0}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-6 text-center text-xs text-muted">Loading YTD statement...</div>
        ) : monthly.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            No payroll records for {year}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/70 text-[11px] font-bold uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5">Month</th>
                  <th className="px-4 py-2.5">Basic</th>
                  <th className="px-4 py-2.5">HRA</th>
                  <th className="px-4 py-2.5">Allowances</th>
                  <th className="px-4 py-2.5">Gross</th>
                  <th className="px-4 py-2.5">Deductions</th>
                  <th className="px-4 py-2.5">Net Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {monthly.map((m) => (
                  <tr key={m._id}>
                    <td className="px-4 py-2.5 font-semibold">
                      {new Date(2000, m.month - 1, 1).toLocaleString("en", { month: "short" })}
                    </td>
                    <td className="px-4 py-2.5">{m.basic.toLocaleString()}</td>
                    <td className="px-4 py-2.5">{m.hra.toLocaleString()}</td>
                    <td className="px-4 py-2.5">{m.allowances.toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-semibold">{m.grossPay.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-rose-500">{m.deductions.toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-bold text-primary">
                      {m.netPay.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
