"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calculator, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useCreateSalaryTemplateMutation,
  useDeleteSalaryTemplateMutation,
  useGetSalaryComponentsQuery,
  useGetSalaryTemplatesQuery,
} from "@/store/api/salaryApiSlice";
import type { SalaryTemplateItem } from "@/types/hrms";

export default function SalaryTemplateBuilderPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: compRes } = useGetSalaryComponentsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const { data: tplRes, isLoading } = useGetSalaryTemplatesQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [createTemplate, { isLoading: creating }] = useCreateSalaryTemplateMutation();
  const [deleteTemplate] = useDeleteSalaryTemplateMutation();

  const [sampleGross, setSampleGross] = useState(50000);
  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
    ctcBasis: "monthly" as "monthly" | "annual",
    isDefault: false,
  });
  const [items, setItems] = useState<SalaryTemplateItem[]>([]);

  const components = compRes?.data ?? [];
  const templates = tplRes?.data ?? [];

  const preview = useMemo(() => {
    let basic = 0;
    const rows = items.map((item) => {
      const comp = components.find((c) => c._id === item.componentId);
      let amount = 0;
      if (item.calculationType === "fixed") amount = item.value;
      else if (item.calculationType === "percent_of_gross")
        amount = Math.round((sampleGross * item.value) / 100);
      else if (item.calculationType === "percent_of_basic")
        amount = Math.round((basic * item.value) / 100);

      if (comp?.category === "basic") basic = amount;
      return {
        name: comp?.name || "Component",
        type: comp?.type || "earning",
        amount,
      };
    });
    const earnings = rows.filter((r) => r.type !== "deduction").reduce((s, r) => s + r.amount, 0);
    const deductions = rows.filter((r) => r.type === "deduction").reduce((s, r) => s + r.amount, 0);
    return { rows, earnings, deductions, net: earnings - deductions };
  }, [items, components, sampleGross]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const addComponentToTemplate = (componentId: string) => {
    if (!componentId || items.some((i) => i.componentId === componentId)) return;
    const comp = components.find((c) => c._id === componentId);
    if (!comp) return;
    setItems((prev) => [
      ...prev,
      {
        componentId: comp._id,
        calculationType: comp.calculationType,
        value: comp.defaultValue,
      },
    ]);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !form.name.trim() || !form.code.trim()) return;
    try {
      await createTemplate({
        workspaceId,
        body: { ...form, items },
      }).unwrap();
      toast.success(`Salary template "${form.name}" created`);
      setForm({ name: "", code: "", description: "", ctcBasis: "monthly", isDefault: false });
      setItems([]);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to save template";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/payroll"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
        >
          <ArrowLeft className="h-3 w-3" />
          <span>Payroll</span>
        </Link>
        <h1 className="text-lg font-bold text-foreground">Salary Template Builder</h1>
        <p className="text-xs text-muted">
          Assemble reusable salary structures from Salary Components and preview monthly CTC
          breakdowns.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Builder Form */}
        <form
          onSubmit={handleSaveTemplate}
          className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2"
        >
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Build New Salary Template</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Template Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Standard Full-Time"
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
                placeholder="STD-FT"
                value={form.code}
                onChange={(e) =>
                  setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Add Component
              </label>
              <select
                value=""
                onChange={(e) => addComponentToTemplate(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="">+ Pick component...</option>
                {components.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted">
                Pick components above to compose this salary template.
              </div>
            ) : (
              items.map((item, idx) => {
                const comp = components.find((c) => c._id === item.componentId);
                return (
                  <div
                    key={String(item.componentId)}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 p-3 text-xs"
                  >
                    <div className="font-bold text-foreground min-w-[140px]">
                      {comp?.name || "Component"}
                    </div>
                    <select
                      value={item.calculationType}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = {
                          ...item,
                          calculationType: e.target.value as SalaryTemplateItem["calculationType"],
                        };
                        setItems(next);
                      }}
                      className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    >
                      <option value="fixed">Fixed</option>
                      <option value="percent_of_basic">% of Basic</option>
                      <option value="percent_of_gross">% of Gross</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={item.value}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, value: Number(e.target.value) };
                        setItems(next);
                      }}
                      className="w-24 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-muted hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
              />
              <span>Set as default template</span>
            </label>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creating ? "Saving..." : "Save Template"}</span>
            </button>
          </div>
        </form>

        {/* Live CTC Simulator */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Calculator className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Live CTC Simulator</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Sample Monthly Gross ({workspace?.currency || "INR"})
            </label>
            <input
              type="number"
              min={0}
              value={sampleGross}
              onChange={(e) => setSampleGross(Number(e.target.value))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="space-y-2 text-xs">
            {preview.rows.map((r, i) => (
              <div key={i} className="flex justify-between">
                <span className="text-muted">{r.name}</span>
                <span
                  className={`font-semibold ${
                    r.type === "deduction" ? "text-rose-500" : "text-foreground"
                  }`}
                >
                  {r.type === "deduction" ? "-" : "+"} {r.amount.toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-3 space-y-1 text-xs">
            <div className="flex justify-between text-muted">
              <span>Total Earnings</span>
              <span>{preview.earnings.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Total Deductions</span>
              <span>{preview.deductions.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-primary pt-1">
              <span>Net Pay</span>
              <span>
                {workspace?.currency || "INR"} {preview.net.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Templates */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-foreground">
          Saved Salary Templates ({templates.length})
        </h2>
        {isLoading ? (
          <div className="text-xs text-muted">Loading templates...</div>
        ) : templates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
            No salary templates saved yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((tpl) => (
              <div
                key={tpl._id}
                className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-2"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-foreground">{tpl.name}</div>
                    <div className="text-[10px] font-bold text-primary">{tpl.code}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      workspaceId && deleteTemplate({ workspaceId, id: tpl._id })
                    }
                    className="text-muted hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="text-[11px] text-muted">
                  {tpl.items.length} component(s) • {tpl.ctcBasis}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
