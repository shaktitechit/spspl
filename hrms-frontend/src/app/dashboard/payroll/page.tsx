"use client";

import { useState } from "react";
import { CheckCircle2, Lock, Play, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGeneratePayrollRunMutation,
  useGetPayrollRunsQuery,
  useGetRunPayslipsQuery,
  useUpdatePayrollStatusMutation,
} from "@/store/api/payrollApiSlice";

export default function PayrollPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const { data: runsRes, isLoading: runsLoading } = useGetPayrollRunsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [generateRun, { isLoading: generating }] = useGeneratePayrollRunMutation();
  const [updateStatus] = useUpdatePayrollStatusMutation();

  const runs = runsRes?.data ?? [];
  const activeRunId = selectedRunId || runs[0]?._id || null;

  const { data: payslipsRes, isLoading: slipsLoading } = useGetRunPayslipsQuery(
    { workspaceId: workspaceId || "", runId: activeRunId || "" },
    { skip: !workspaceId || !activeRunId }
  );

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const handleGenerate = async () => {
    if (!workspaceId) return;
    try {
      const res = await generateRun({ workspaceId, body: { month, year } }).unwrap();
      setSelectedRunId(res.data._id);
      toast.success(`Payroll generated for ${month}/${year}`);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to generate payroll";
      toast.error(msg);
    }
  };

  const currency = workspace?.currency || "INR";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-foreground">
            Payroll {workspace ? `— ${workspace.name}` : ""}
          </h1>
          <p className="text-xs text-muted">
            Generate monthly payroll runs from employee salary structures and attendance records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {new Date(2000, m - 1, 1).toLocaleString("en", { month: "short" })}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-20 rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
          />
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{generating ? "Generating..." : "Run Payroll"}</span>
          </button>
        </div>
      </div>

      {/* Runs List */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {runsLoading ? (
          <div className="col-span-full text-xs text-muted">Loading payroll runs...</div>
        ) : runs.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <Wallet className="mx-auto h-8 w-8 text-muted" />
            <p className="mt-2 text-sm font-semibold text-foreground">No payroll runs yet</p>
            <p className="mt-1 text-xs text-muted">
              Select a month and year above and click &ldquo;Run Payroll&rdquo; to generate payslips.
            </p>
          </div>
        ) : (
          runs.map((run) => {
            const isSelected = run._id === activeRunId;
            return (
              <button
                key={run._id}
                type="button"
                onClick={() => setSelectedRunId(run._id)}
                className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                  isSelected
                    ? "border-primary bg-card ring-1 ring-primary/30"
                    : "border-border bg-card hover:border-primary/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-foreground">
                    {new Date(2000, run.month - 1, 1).toLocaleString("en", { month: "long" })}{" "}
                    {run.year}
                  </span>
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                    {run.status}
                  </span>
                </div>
                <div className="mt-2 text-lg font-extrabold text-foreground">
                  {currency} {run.totalNetPay.toLocaleString()}
                </div>
                <div className="mt-1 text-[11px] text-muted">{run.totalEmployees} employees</div>
              </button>
            );
          })
        )}
      </div>

      {/* Payslips Table */}
      {payslipsRes?.data && (
        <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Payslips —{" "}
                {new Date(2000, payslipsRes.data.run.month - 1, 1).toLocaleString("en", {
                  month: "long",
                })}{" "}
                {payslipsRes.data.run.year}
              </h2>
              <p className="text-[11px] text-muted">
                Total Gross: {currency} {payslipsRes.data.run.totalGrossPay.toLocaleString()} • Net
                Pay: {currency} {payslipsRes.data.run.totalNetPay.toLocaleString()}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {payslipsRes.data.run.status === "draft" && workspaceId && (
                <button
                  type="button"
                  onClick={() =>
                    updateStatus({
                      workspaceId,
                      runId: payslipsRes.data.run._id,
                      status: "locked",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" /> Lock Run
                </button>
              )}
              {payslipsRes.data.run.status !== "paid" && workspaceId && (
                <button
                  type="button"
                  onClick={() =>
                    updateStatus({
                      workspaceId,
                      runId: payslipsRes.data.run._id,
                      status: "paid",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                </button>
              )}
            </div>
          </div>

          {slipsLoading ? (
            <div className="p-8 text-center text-xs text-muted">Loading payslips...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Payable Days</th>
                    <th className="px-4 py-3">Gross</th>
                    <th className="px-4 py-3">Deductions</th>
                    <th className="px-4 py-3">Net Pay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payslipsRes.data.payslips.map((slip) => (
                    <tr key={slip._id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-3 font-mono font-semibold text-primary">
                        {slip.employeeId?.employeeCode}
                      </td>
                      <td className="px-4 py-3 font-semibold text-foreground">
                        {slip.employeeId?.firstName} {slip.employeeId?.lastName}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {slip.payableDays} / {slip.workingDays}
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {currency} {slip.grossPay.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-rose-500">
                        {currency} {slip.deductions.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-500">
                        {currency} {slip.netPay.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
