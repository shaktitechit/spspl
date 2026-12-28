"use client";

import React, { useState } from "react";
import { Edit2, Plus, Receipt, Trash2, X } from "lucide-react";
import {
  useCreateExpenseTemplateMutation,
  useDeleteExpenseTemplateMutation,
  useGetExpenseTemplatesQuery,
  useUpdateExpenseTemplateMutation,
} from "@/store/api/workPlannerApiSlice";
import type {
  ExpenseCustomFieldInputType,
  ExpenseMileageInputType,
  ExpenseRuleInputType,
  ExpenseTemplate,
  ExpenseTemplateCustomField,
  ExpenseTemplateRule,
} from "@/utils/userWorkPlannerSettings";
import { WORK_PLAN_EXPENSE_CATEGORIES, WORK_PLAN_EXPENSE_PAYMENT_MODES } from "@/types/workPlanner";
import { toast } from "sonner";

const EXPENSE_TYPES = ["Reimbursement", "Allowance", "Mileage", "Per Diem", "Other"];
const INPUT_MODES: Array<{ value: ExpenseRuleInputType; label: string }> = [
  { value: "amount", label: "Amount (₹)" },
  { value: "mileage", label: "Mileage (KM × Rate)" },
  { value: "per_day", label: "Per Day (Days × Rate)" },
  { value: "quantity", label: "Quantity (Qty × Rate)" },
];
const CUSTOM_FIELD_TYPES: Array<{ value: ExpenseCustomFieldInputType; label: string }> = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "Yes / No" },
  { value: "select", label: "Select (Dropdown)" },
  { value: "date", label: "Date" },
];

const SUB_CATEGORIES_BY_TYPE: Record<string, string[]> = {
  Travel: ["Cab", "Private Bike", "Private Car", "Train", "Bus", "Flight", "Auto", "Other"],
  Accommodation: ["Hotel", "Lodge", "Guest House", "Other"],
  Food: ["Breakfast", "Lunch", "Dinner", "Team Meal", "Snacks", "Other"],
  Communication: ["Mobile Recharge", "Internet", "Courier", "Other"],
  "Client Entertainment": ["Client Lunch/Dinner", "Gift", "Meeting Refreshments", "Other"],
  Marketing: ["Brochures / Print", "Event / Stall", "Samples", "Other"],
  Office: ["Stationery", "Printing", "Supplies", "Other"],
  Miscellaneous: ["Parking / Toll", "Tips", "Other"],
};

const isMileageRule = (r: Partial<ExpenseTemplateRule>) =>
  r.input_type === "mileage" ||
  (r.category === "Travel" &&
    ["Private Bike", "Private Car"].includes(String(r.sub_category || "")));

const EMPTY_RULE: ExpenseTemplateRule = {
  label: "",
  expense_type: "Reimbursement",
  category: "Travel",
  sub_category: "Cab",
  sub_categories: ["Cab"],
  input_type: "amount",
  example: "",
  custom_fields: [],
  max_amount: 0,
  rate_per_km: 0,
  default_payment_mode: "",
  receipt_required: false,
  notes: "",
};

const EMPTY_CUSTOM_FIELD: ExpenseTemplateCustomField = {
  label: "",
  input_type: "text",
  options: [],
  example: "",
  required: false,
};

export function UserExpenseTemplatePanel({
  selectedTemplateId,
  onSelectTemplateId,
  effectiveExpenseRules = [],
  readOnly = false,
}: {
  selectedTemplateId: string;
  onSelectTemplateId: (id: string) => void;
  effectiveExpenseRules?: ExpenseTemplateRule[];
  readOnly?: boolean;
}) {
  const { data: templates = [], isLoading } = useGetExpenseTemplatesQuery();
  const [createTemplate, { isLoading: creating }] = useCreateExpenseTemplateMutation();
  const [updateTemplate, { isLoading: updating }] = useUpdateExpenseTemplateMutation();
  const [deleteTemplate] = useDeleteExpenseTemplateMutation();

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplDefault, setTplDefault] = useState(false);

  const [dailyLimit, setDailyLimit] = useState(600);
  const [bikeRate, setBikeRate] = useState(3.5);
  const [carRate, setCarRate] = useState(6.0);
  const [receiptThreshold, setReceiptThreshold] = useState(200);
  const [submissionWindowDays, setSubmissionWindowDays] = useState(3);
  const [twoLevelApproval, setTwoLevelApproval] = useState(false);

  const [rules, setRules] = useState<ExpenseTemplateRule[]>([{ ...EMPTY_RULE }]);

  const templateList = templates as ExpenseTemplate[];
  const activeTemplate = templateList.find((t) => String(t._id) === String(selectedTemplateId));
  const previewRules = activeTemplate?.rules || effectiveExpenseRules;

  function openNewBuilder() {
    setEditingTemplateId(null);
    setTplName("");
    setTplDesc("");
    setTplDefault(false);
    setDailyLimit(600);
    setBikeRate(3.5);
    setCarRate(6.0);
    setReceiptThreshold(200);
    setSubmissionWindowDays(3);
    setTwoLevelApproval(false);
    setRules([{ ...EMPTY_RULE }]);
    setBuilderOpen(true);
  }

  function openEditBuilder(t: ExpenseTemplate) {
    setEditingTemplateId(String(t._id));
    setTplName(t.name);
    setTplDesc(t.description || "");
    setTplDefault(Boolean(t.is_default));
    setDailyLimit(Number(t.daily_outstation_limit ?? 600));
    setBikeRate(Number(t.fuel_rate_two_wheeler_per_km ?? 3.5));
    setCarRate(Number(t.fuel_rate_four_wheeler_per_km ?? 6.0));
    setReceiptThreshold(Number(t.receipt_required_threshold_amount ?? 200));
    setSubmissionWindowDays(Number(t.expense_submission_window_days ?? 3));
    setTwoLevelApproval(Boolean(t.two_level_approval_required));
    setRules(
      t.rules.length > 0
        ? t.rules.map((r) => ({
            ...r,
            expense_type: r.expense_type || "Reimbursement",
            input_type: r.input_type || "amount",
            sub_categories: Array.isArray(r.sub_categories)
              ? r.sub_categories
              : r.sub_category
                ? [r.sub_category]
                : [],
            custom_fields: Array.isArray(r.custom_fields)
              ? r.custom_fields.map((cf) => ({ ...cf, options: cf.options || [] }))
              : [],
          }))
        : [{ ...EMPTY_RULE }]
    );
    setBuilderOpen(true);
  }

  async function handleSaveTemplate() {
    if (!tplName.trim()) {
      toast.error("Template name is required");
      return;
    }
    const cleanRules = rules
      .filter((r) => r.label.trim())
      .map((r, idx) => {
        const subCats = Array.isArray(r.sub_categories) && r.sub_categories.length > 0
          ? r.sub_categories.map((s) => s.trim()).filter(Boolean)
          : String(r.sub_category || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
        return {
          ...r,
          label: r.label.trim(),
          expense_type: r.expense_type?.trim() || "Reimbursement",
          category: r.category.trim() || "Travel",
          sub_category: subCats[0] || r.sub_category?.trim() || "",
          sub_categories: subCats,
          input_type: r.input_type || "amount",
          example: r.example?.trim() || "",
          custom_fields: (r.custom_fields || [])
            .filter((cf) => cf.label.trim())
            .map((cf) => ({
              ...cf,
              label: cf.label.trim(),
              example: cf.example?.trim() || "",
              options: (cf.options || []).map((o) => o.trim()).filter(Boolean),
            })),
          max_amount: Math.max(0, Number(r.max_amount) || 0),
          rate_per_km: isMileageRule(r) ? Math.max(0, Number(r.rate_per_km) || 0) : 0,
          notes: r.notes?.trim() || "",
          order: idx,
        };
      });
    if (cleanRules.length === 0) {
      toast.error("Add at least one expense rule");
      return;
    }

    try {
      const payload = {
        name: tplName.trim(),
        description: tplDesc.trim(),
        is_default: tplDefault,
        daily_outstation_limit: Math.max(0, Number(dailyLimit) || 0),
        fuel_rate_two_wheeler_per_km: Math.max(0, Number(bikeRate) || 0),
        fuel_rate_four_wheeler_per_km: Math.max(0, Number(carRate) || 0),
        receipt_required_threshold_amount: Math.max(0, Number(receiptThreshold) || 0),
        expense_submission_window_days: Math.max(0, Number(submissionWindowDays) || 0),
        two_level_approval_required: twoLevelApproval,
        rules: cleanRules,
      };
      if (editingTemplateId) {
        await updateTemplate({ templateId: editingTemplateId, body: payload }).unwrap();
        toast.success("Expense template updated");
      } else {
        const created = await createTemplate(payload).unwrap();
        if (created?._id) onSelectTemplateId(String(created._id));
        toast.success("Expense template created");
      }
      setBuilderOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save expense template");
    }
  }

  async function handleDeleteTemplate(t: ExpenseTemplate) {
    try {
      await deleteTemplate(String(t._id)).unwrap();
      if (String(selectedTemplateId) === String(t._id)) onSelectTemplateId("");
      toast.success("Expense template deleted");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete template");
    }
  }

  return (
    <div className="rounded-3xl border border-border bg-card p-6 shadow-2xs space-y-5 animate-in fade-in duration-150">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Expense Templates &amp; Allowance Limits</h2>
            <p className="text-xs text-muted">
              Configure expense types, categories, sub-categories, input modes, custom fields, examples &amp; limits.
            </p>
          </div>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={openNewBuilder}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:bg-primary-hover cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Expense Template</span>
          </button>
        )}
      </div>

      {/* Assign template selector */}
      <div className="space-y-2">
        <label className="text-xs font-bold text-foreground">Assigned Expense Template</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            disabled={readOnly || isLoading}
            value={selectedTemplateId}
            onChange={(e) => onSelectTemplateId(e.target.value)}
            className="flex-1 rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-xs text-foreground outline-none focus:border-primary disabled:opacity-60"
          >
            <option value="">No Custom Template (Portal Policy Defaults)</option>
            {templateList.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name} ({t.rules?.length || 0} rules){t.is_default ? " — Default" : ""}
              </option>
            ))}
          </select>
          {!readOnly && activeTemplate && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openEditBuilder(activeTemplate)}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTemplate(activeTemplate)}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Template Allowance Limits Summary */}
      {activeTemplate && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-2xl border border-border bg-surface-muted/40 p-3.5 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase text-muted">Daily Outstation Limit</span>
            <p className="font-bold text-foreground">₹{activeTemplate.daily_outstation_limit ?? 600}</p>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-muted">2W / 4W Fuel Rate</span>
            <p className="font-bold text-foreground">
              ₹{activeTemplate.fuel_rate_two_wheeler_per_km ?? 3.5}/km • ₹{activeTemplate.fuel_rate_four_wheeler_per_km ?? 6}/km
            </p>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-muted">Receipt Threshold &amp; Window</span>
            <p className="font-bold text-foreground">
              &gt; ₹{activeTemplate.receipt_required_threshold_amount ?? 200} • {activeTemplate.expense_submission_window_days ?? 3}d
              {activeTemplate.two_level_approval_required ? " • 2-Level Approval" : ""}
            </p>
          </div>
        </div>
      )}

      {/* Effective rules preview */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-muted uppercase tracking-wider">
          Template Expense Schema &amp; Rules ({previewRules.length})
        </div>
        {previewRules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">
            No expense template rules assigned. Portal policy defaults apply.
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
            {previewRules.map((r, idx) => (
              <div key={r._id || idx} className="bg-card px-4 py-2.5 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-foreground">{idx + 1}. {r.label}</span>
                    <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                      {r.expense_type || "Reimbursement"}
                    </span>
                    <span className="ml-2 text-[11px] text-muted">
                      {r.category}
                      {(r.sub_categories?.length ? r.sub_categories.join(", ") : r.sub_category)
                        ? ` / ${r.sub_categories?.length ? r.sub_categories.join(", ") : r.sub_category}`
                        : ""}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded bg-surface-muted px-2 py-0.5 text-muted">
                      Input: {r.input_type || "amount"}
                    </span>
                    <span className="rounded bg-surface-muted px-2 py-0.5 font-semibold text-foreground">
                      {Number(r.max_amount) > 0 ? `Max ₹${r.max_amount}` : "No Cap"}
                    </span>
                    {isMileageRule(r) && Number(r.rate_per_km) > 0 && (
                      <span className="rounded bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-600 dark:text-sky-400">
                        ₹{r.rate_per_km}/km
                      </span>
                    )}
                    {(r.input_type === "per_day" || r.input_type === "quantity") && Number(r.unit_rate) > 0 && (
                      <span className="rounded bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-600 dark:text-sky-400">
                        ₹{r.unit_rate}/{r.input_type === "per_day" ? "day" : "unit"}
                      </span>
                    )}
                    {r.receipt_required && (
                      <span className="rounded bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-600 dark:text-amber-400">
                        Receipt Required
                      </span>
                    )}
                  </div>
                </div>
                {r.example ? (
                  <div className="text-[11px] text-muted">Example: {r.example}</div>
                ) : null}
                {Array.isArray(r.custom_fields) && r.custom_fields.length > 0 ? (
                  <div className="text-[11px] text-muted">
                    Custom Inputs: {r.custom_fields.map((cf) => `${cf.label} (${cf.input_type})`).join(", ")}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Template Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-sm font-bold text-foreground">
                {editingTemplateId ? "Edit Expense Template" : "Create Expense Template"}
              </h3>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="rounded-lg p-1 text-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-foreground">Template Name *</label>
                  <input
                    type="text"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g. Field Executive Standard"
                    className="w-full rounded-lg border border-border bg-surface-muted px-3 py-2 text-foreground outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-foreground">Description</label>
                  <input
                    type="text"
                    value={tplDesc}
                    onChange={(e) => setTplDesc(e.target.value)}
                    placeholder="Optional description..."
                    className="w-full rounded-lg border border-border bg-surface-muted px-3 py-2 text-foreground outline-none focus:border-primary"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplDefault}
                  onChange={(e) => setTplDefault(e.target.checked)}
                />
                <span>Set as Default Expense Template for all users without a custom assignment</span>
              </label>

              {/* Template-Level Expense & Allowance Limits */}
              <div className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-3">
                <div className="font-bold text-foreground uppercase tracking-wider text-[11px]">
                  Expense &amp; Allowance Limits
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Daily Outstation Limit (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={dailyLimit}
                      onChange={(e) => setDailyLimit(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">2-Wheeler Fuel (₹/km)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={bikeRate}
                      onChange={(e) => setBikeRate(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">4-Wheeler Fuel (₹/km)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={carRate}
                      onChange={(e) => setCarRate(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Receipt Threshold (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={receiptThreshold}
                      onChange={(e) => setReceiptThreshold(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">Submission Window (Days)</label>
                    <input
                      type="number"
                      min={0}
                      value={submissionWindowDays}
                      onChange={(e) => setSubmissionWindowDays(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={twoLevelApproval}
                      onChange={(e) => setTwoLevelApproval(e.target.checked)}
                    />
                    <span>Two-Level Approval Required</span>
                  </label>
                </div>
              </div>

              {/* Type-Dependent Expense Rules */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground uppercase tracking-wider">Expense Types, Categories, Inputs &amp; Rules</span>
                  <button
                    type="button"
                    onClick={() => setRules((prev) => [...prev, { ...EMPTY_RULE }])}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary hover:bg-primary/20 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Expense Rule</span>
                  </button>
                </div>

                {rules.map((r, idx) => {
                  const subOptions = SUB_CATEGORIES_BY_TYPE[r.category] || ["Other"];
                  const showMileageRate = isMileageRule(r);
                  const customFields = r.custom_fields || [];
                  return (
                    <div key={idx} className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-muted">Rule #{idx + 1}</span>
                        {rules.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-500 hover:underline font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">Rule Label *</label>
                          <input
                            type="text"
                            value={r.label}
                            onChange={(e) =>
                              setRules((prev) => prev.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it)))
                            }
                            placeholder="e.g. Daily Food Allowance"
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">Expense Type</label>
                          <select
                            value={r.expense_type || "Reimbursement"}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, expense_type: e.target.value } : it))
                              )
                            }
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          >
                            {EXPENSE_TYPES.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">Category</label>
                          <input
                            list={`exp-cat-list-${idx}`}
                            value={r.category}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              const nextSubs = SUB_CATEGORIES_BY_TYPE[nextCat] || [];
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        category: nextCat,
                                        sub_category: nextSubs[0] || it.sub_category || "",
                                        sub_categories: nextSubs.length ? [nextSubs[0]] : it.sub_categories || [],
                                      }
                                    : it
                                )
                              );
                            }}
                            placeholder="Travel, Food, or Custom..."
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          />
                          <datalist id={`exp-cat-list-${idx}`}>
                            {WORK_PLAN_EXPENSE_CATEGORIES.map((c) => (
                              <option key={c} value={c} />
                            ))}
                          </datalist>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">Input Mode</label>
                          <select
                            value={r.input_type || "amount"}
                            onChange={(e) => {
                              const nextMode = e.target.value as ExpenseRuleInputType;
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        input_type: nextMode,
                                        rate_per_km:
                                          nextMode === "mileage" && !it.rate_per_km
                                            ? it.sub_category === "Private Car"
                                              ? carRate
                                              : bikeRate
                                            : it.rate_per_km,
                                      }
                                    : it
                                )
                              );
                            }}
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          >
                            {INPUT_MODES.map((m) => (
                              <option key={m.value} value={m.value}>{m.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">
                            Sub-Categories (comma-separated, e.g. {subOptions.slice(0, 3).join(", ")})
                          </label>
                          <input
                            type="text"
                            value={
                              Array.isArray(r.sub_categories) && r.sub_categories.length > 0
                                ? r.sub_categories.join(", ")
                                : r.sub_category || ""
                            }
                            onChange={(e) => {
                              const list = e.target.value
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean);
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        sub_category: list[0] || "",
                                        sub_categories: list,
                                      }
                                    : it
                                )
                              );
                            }}
                            placeholder={subOptions.join(", ")}
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">Example / Hint for Executive</label>
                          <input
                            type="text"
                            value={r.example || ""}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, example: e.target.value } : it))
                              )
                            }
                            placeholder="e.g. Lunch with client ₹250, upload GST receipt"
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">Max Amount (₹, 0 = No Cap)</label>
                          <input
                            type="number"
                            min={0}
                            value={r.max_amount ?? 0}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, max_amount: Number(e.target.value) || 0 } : it))
                              )
                            }
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          />
                        </div>
                        {showMileageRate && (
                          <>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-muted">Rate per km (₹)</label>
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                value={r.rate_per_km ?? 0}
                                onChange={(e) =>
                                  setRules((prev) =>
                                    prev.map((it, i) => (i === idx ? { ...it, rate_per_km: Number(e.target.value) || 0 } : it))
                                  )
                                }
                                className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-muted">Mileage Input Type</label>
                              <select
                                value={r.mileage_input_type || "meter_reading"}
                                onChange={(e) =>
                                  setRules((prev) =>
                                    prev.map((it, i) =>
                                      i === idx
                                        ? { ...it, mileage_input_type: e.target.value as ExpenseMileageInputType }
                                        : it
                                    )
                                  )
                                }
                                className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                              >
                                <option value="meter_reading">Meter Reading (Start &amp; Closing KM)</option>
                                <option value="direct_km">Direct KM</option>
                                <option value="both">Both (User Choice)</option>
                              </select>
                            </div>
                          </>
                        )}
                        {(r.input_type === "per_day" || r.input_type === "quantity") && (
                          <>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-muted">
                                {r.input_type === "per_day" ? "Rate per Day (₹)" : "Rate per Unit (₹)"}
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="1"
                                value={r.unit_rate ?? 0}
                                onChange={(e) =>
                                  setRules((prev) =>
                                    prev.map((it, i) => (i === idx ? { ...it, unit_rate: Number(e.target.value) || 0 } : it))
                                  )
                                }
                                className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                              />
                            </div>
                            <label className="inline-flex items-center gap-1.5 font-semibold text-foreground cursor-pointer pt-5">
                              <input
                                type="checkbox"
                                checked={r.auto_calculate !== false}
                                onChange={(e) =>
                                  setRules((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, auto_calculate: e.target.checked } : it
                                    )
                                  )
                                }
                              />
                              <span>Auto-Calculate Amount</span>
                            </label>
                          </>
                        )}
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-muted">Default Payment Mode</label>
                          <select
                            value={r.default_payment_mode || ""}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, default_payment_mode: e.target.value as any } : it
                                )
                              )
                            }
                            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                          >
                            <option value="">Any</option>
                            {WORK_PLAN_EXPENSE_PAYMENT_MODES.map((m) => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Custom Inputs Sub-Builder */}
                      <div className="rounded-lg border border-border bg-card p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-foreground">
                            Custom Form Inputs ({customFields.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, custom_fields: [...(it.custom_fields || []), { ...EMPTY_CUSTOM_FIELD }] }
                                    : it
                                )
                              )
                            }
                            className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                          >
                            + Add Input Field
                          </button>
                        </div>
                        {customFields.map((cf, cfIdx) => (
                          <div key={cfIdx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center border-t border-border/50 pt-2">
                            <input
                              type="text"
                              value={cf.label}
                              onChange={(e) =>
                                setRules((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          custom_fields: (it.custom_fields || []).map((f, fi) =>
                                            fi === cfIdx ? { ...f, label: e.target.value } : f
                                          ),
                                        }
                                      : it
                                  )
                                )
                              }
                              placeholder="Input Label (e.g. Route)"
                              className="rounded border border-border bg-surface-muted px-2 py-1 text-[11px] text-foreground"
                            />
                            <select
                              value={cf.input_type}
                              onChange={(e) =>
                                setRules((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          custom_fields: (it.custom_fields || []).map((f, fi) =>
                                            fi === cfIdx
                                              ? { ...f, input_type: e.target.value as ExpenseCustomFieldInputType }
                                              : f
                                          ),
                                        }
                                      : it
                                  )
                                )
                              }
                              className="rounded border border-border bg-surface-muted px-2 py-1 text-[11px] text-foreground"
                            >
                              {CUSTOM_FIELD_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={cf.example || ""}
                              onChange={(e) =>
                                setRules((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          custom_fields: (it.custom_fields || []).map((f, fi) =>
                                            fi === cfIdx ? { ...f, example: e.target.value } : f
                                          ),
                                        }
                                      : it
                                  )
                                )
                              }
                              placeholder={
                                cf.input_type === "select"
                                  ? "Options: A, B, C"
                                  : "Example (e.g. Indore -> Bhopal)"
                              }
                              className="rounded border border-border bg-surface-muted px-2 py-1 text-[11px] text-foreground"
                            />
                            {cf.input_type === "select" ? (
                              <input
                                type="text"
                                value={(cf.options || []).join(", ")}
                                onChange={(e) =>
                                  setRules((prev) =>
                                    prev.map((it, i) =>
                                      i === idx
                                        ? {
                                            ...it,
                                            custom_fields: (it.custom_fields || []).map((f, fi) =>
                                              fi === cfIdx
                                                ? {
                                                    ...f,
                                                    options: e.target.value
                                                      .split(",")
                                                      .map((o) => o.trim())
                                                      .filter(Boolean),
                                                  }
                                                : f
                                            ),
                                          }
                                        : it
                                    )
                                  )
                                }
                                placeholder="Options: Opt1, Opt2"
                                className="rounded border border-border bg-surface-muted px-2 py-1 text-[11px] text-foreground"
                              />
                            ) : (
                              <label className="inline-flex items-center gap-1 text-[11px] text-foreground cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={cf.required}
                                  onChange={(e) =>
                                    setRules((prev) =>
                                      prev.map((it, i) =>
                                        i === idx
                                          ? {
                                              ...it,
                                              custom_fields: (it.custom_fields || []).map((f, fi) =>
                                                fi === cfIdx ? { ...f, required: e.target.checked } : f
                                              ),
                                            }
                                          : it
                                      )
                                    )
                                  }
                                />
                                <span>Required</span>
                              </label>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setRules((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          custom_fields: (it.custom_fields || []).filter((_, fi) => fi !== cfIdx),
                                        }
                                      : it
                                  )
                                )
                              }
                              className="text-right text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-1.5 font-semibold text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(r.receipt_required)}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, receipt_required: e.target.checked } : it))
                              )
                            }
                          />
                          <span>Receipt / Bill Mandatory</span>
                        </label>
                        <input
                          type="text"
                          value={r.notes || ""}
                          onChange={(e) =>
                            setRules((prev) => prev.map((it, i) => (i === idx ? { ...it, notes: e.target.value } : it)))
                          }
                          placeholder="Policy note (optional)..."
                          className="flex-1 min-w-[200px] rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5 bg-surface-muted/40">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating || updating}
                onClick={() => void handleSaveTemplate()}
                className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
              >
                {creating || updating ? "Saving..." : editingTemplateId ? "Update Template" : "Create Template"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
