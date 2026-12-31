"use client";

import { useEffect, useState } from "react";
import { Save, Send } from "lucide-react";
import { toast } from "sonner";
import { useUpdateEmployeeMutation } from "@/store/api/employeeApiSlice";
import { useCreateSalaryRevisionMutation } from "@/store/api/salaryApiSlice";
import { getIstTodayIso } from "@/lib/date";
import type { Employee } from "@/types/hrms";

export function EmployeeSalaryStructureTab({
  workspaceId,
  employee,
  currency,
}: {
  workspaceId: string;
  employee: Employee;
  currency: string;
}) {
  const [updateEmployee, { isLoading: saving }] = useUpdateEmployeeMutation();
  const [createRevision, { isLoading: requesting }] = useCreateSalaryRevisionMutation();

  const [sal, setSal] = useState({ basic: 0, hra: 0, allowances: 0, deductions: 0 });
  const [rev, setRev] = useState({
    proposedCtc: 0,
    effectiveFrom: getIstTodayIso(),
    reason: "",
  });

  useEffect(() => {
    const s = employee.salaryStructure || { basic: 0, hra: 0, allowances: 0, deductions: 0 };
    setSal(s);
    const currentNet = s.basic + s.hra + s.allowances - s.deductions;
    setRev((r) => ({ ...r, proposedCtc: currentNet }));
  }, [employee]);

  const gross = sal.basic + sal.hra + sal.allowances;
  const net = gross - sal.deductions;

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateEmployee({
        workspaceId,
        employeeId: employee._id,
        body: { salaryStructure: sal },
      }).unwrap();
      toast.success("Salary structure updated");
    } catch {
      toast.error("Failed to update salary structure");
    }
  };

  const handleRequestRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createRevision({
        workspaceId,
        body: {
          employeeId: employee._id,
          currentCtc: net,
          proposedCtc: Number(rev.proposedCtc),
          effectiveFrom: rev.effectiveFrom,
          reason: rev.reason,
        },
      }).unwrap();
      toast.success("Salary revision request submitted");
      setRev((r) => ({ ...r, reason: "" }));
    } catch {
      toast.error("Failed to submit revision request");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        onSubmit={handleSaveStructure}
        className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-sm font-bold text-foreground">
            Monthly Salary Structure ({currency})
          </h3>
          <span className="text-xs font-bold text-primary">
            Net: {currency} {net.toLocaleString()}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["basic", "Basic Salary"],
              ["hra", "HRA"],
              ["allowances", "Allowances"],
              ["deductions", "Deductions"],
            ] as const
          ).map(([k, lbl]) => (
            <div key={k}>
              <label className="block text-xs font-semibold mb-1">{lbl}</label>
              <input
                type="number"
                min={0}
                value={sal[k]}
                onChange={(e) => setSal((s) => ({ ...s, [k]: Number(e.target.value) }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? "Saving..." : "Update Structure"}</span>
        </button>
      </form>

      <form
        onSubmit={handleRequestRevision}
        className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4"
      >
        <h3 className="text-sm font-bold text-foreground border-b border-border pb-3">
          Request Salary Revision
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold mb-1">
              Proposed Net Pay ({currency})
            </label>
            <input
              type="number"
              min={0}
              required
              value={rev.proposedCtc}
              onChange={(e) => setRev((r) => ({ ...r, proposedCtc: Number(e.target.value) }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Effective From</label>
            <input
              type="date"
              required
              value={rev.effectiveFrom}
              onChange={(e) => setRev((r) => ({ ...r, effectiveFrom: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Reason / Notes</label>
            <input
              type="text"
              placeholder="e.g. Annual appraisal"
              value={rev.reason}
              onChange={(e) => setRev((r) => ({ ...r, reason: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={requesting}
          className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary hover:bg-primary/20 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{requesting ? "Submitting..." : "Submit Revision Request"}</span>
        </button>
      </form>
    </div>
  );
}
