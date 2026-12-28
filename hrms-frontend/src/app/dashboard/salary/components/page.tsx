"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Layers, Plus, ShieldCheck, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useCreateSalaryComponentMutation,
  useDeleteSalaryComponentMutation,
  useGetSalaryComponentsQuery,
} from "@/store/api/salaryApiSlice";
import type { SalaryComponent } from "@/types/hrms";

export default function SalaryComponentsPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: compRes, isLoading } = useGetSalaryComponentsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [createComponent, { isLoading: creating }] = useCreateSalaryComponentMutation();
  const [deleteComponent] = useDeleteSalaryComponentMutation();

  const [filterType, setFilterType] = useState<string>("all");
  const [form, setForm] = useState({
    name: "",
    code: "",
    type: "earning" as SalaryComponent["type"],
    category: "allowance" as SalaryComponent["category"],
    calculationType: "fixed" as SalaryComponent["calculationType"],
    defaultValue: 0,
    isTaxable: true,
    isStatutory: false,
    showOnPayslip: true,
  });

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const components = compRes?.data ?? [];
  const filtered =
    filterType === "all" ? components : components.filter((c) => c.type === filterType);

  const earningsCount = components.filter((c) => c.type === "earning").length;
  const deductionsCount = components.filter((c) => c.type === "deduction").length;
  const statutoryCount = components.filter((c) => c.isStatutory).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !form.name.trim() || !form.code.trim()) return;
    try {
      await createComponent({ workspaceId, body: form }).unwrap();
      toast.success(`Component "${form.name}" created`);
      setForm({
        name: "",
        code: "",
        type: "earning",
        category: "allowance",
        calculationType: "fixed",
        defaultValue: 0,
        isTaxable: true,
        isStatutory: false,
        showOnPayslip: true,
      });
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to create salary component";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/payroll"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Payroll</span>
          </Link>
          <h1 className="text-lg font-bold text-foreground">Salary Components</h1>
          <p className="text-xs text-muted">
            Define earnings, deductions, statutory contributions, and calculation formulas.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          {["all", "earning", "deduction", "reimbursement"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
                filterType === t
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Components</span>
            <Layers className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{components.length}</p>
          <p className="mt-1 text-[11px] text-muted">
            {earningsCount} earnings • {deductionsCount} deductions
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Statutory Items</span>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{statutoryCount}</p>
          <p className="mt-1 text-[11px] text-muted">PF, ESI, PT, TDS</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Currency</span>
            <Wallet className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {workspace?.currency || "INR"}
          </p>
          <p className="mt-1 text-[11px] text-muted">Workspace payroll currency</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Create Component */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-1"
        >
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Plus className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">New Component</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Conveyance"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Code *</label>
              <input
                type="text"
                required
                placeholder="CONV"
                value={form.code}
                onChange={(e) =>
                  setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, type: e.target.value as SalaryComponent["type"] }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="earning">Earning</option>
                <option value="deduction">Deduction</option>
                <option value="reimbursement">Reimbursement</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    category: e.target.value as SalaryComponent["category"],
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="basic">Basic</option>
                <option value="hra">HRA</option>
                <option value="allowance">Allowance</option>
                <option value="statutory">Statutory</option>
                <option value="bonus">Bonus</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Calculation
              </label>
              <select
                value={form.calculationType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    calculationType: e.target.value as SalaryComponent["calculationType"],
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="fixed">Fixed Amount</option>
                <option value="percent_of_basic">% of Basic</option>
                <option value="percent_of_gross">% of Gross</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Default Value
              </label>
              <input
                type="number"
                min={0}
                value={form.defaultValue}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultValue: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isTaxable}
                onChange={(e) => setForm((f) => ({ ...f, isTaxable: e.target.checked }))}
              />
              <span>Taxable component</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isStatutory}
                onChange={(e) => setForm((f) => ({ ...f, isStatutory: e.target.checked }))}
              />
              <span>Statutory compliance item</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {creating ? "Adding..." : "Add Component"}
          </button>
        </form>

        {/* Components Table */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-bold text-foreground mb-4">Components Directory</h2>
          {isLoading ? (
            <div className="text-xs text-muted">Loading components...</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted/70 text-[11px] font-bold uppercase text-muted">
                  <tr>
                    <th className="px-4 py-2.5">Component</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Formula</th>
                    <th className="px-4 py-2.5">Flags</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((c) => (
                    <tr key={c._id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-foreground">{c.name}</div>
                        <div className="text-[10px] text-muted">{c.code}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            c.type === "earning"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : c.type === "deduction"
                              ? "bg-rose-500/15 text-rose-500"
                              : "bg-blue-500/15 text-blue-500"
                          }`}
                        >
                          {c.type}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-foreground">
                        {c.calculationType === "fixed"
                          ? `${workspace?.currency || "INR"} ${c.defaultValue}`
                          : `${c.defaultValue}% (${c.calculationType.replace("percent_of_", "")})`}
                      </td>
                      <td className="px-4 py-2.5 text-[10px] text-muted">
                        {c.isTaxable ? "Taxable" : "Tax-Free"}
                        {c.isStatutory ? " • Statutory" : ""}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            workspaceId && deleteComponent({ workspaceId, id: c._id })
                          }
                          className="text-muted hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
