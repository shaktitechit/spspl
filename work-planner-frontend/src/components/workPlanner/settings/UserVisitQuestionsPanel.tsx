"use client";

import React, { useState } from "react";
import { Check, ClipboardList, Edit2, Plus, Trash2, X } from "lucide-react";
import {
  useCreateVisitQuestionTemplateMutation,
  useDeleteVisitQuestionTemplateMutation,
  useGetVisitQuestionTemplatesQuery,
  useUpdateVisitQuestionTemplateMutation,
} from "@/store/api/workPlannerApiSlice";
import type {
  VisitQuestionInputType,
  VisitQuestionItem,
  VisitQuestionTemplate,
} from "@/utils/userWorkPlannerSettings";
import { toast } from "sonner";

const INPUT_TYPE_OPTIONS: Array<{ value: VisitQuestionInputType; label: string }> = [
  { value: "boolean", label: "Yes / No" },
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "select", label: "Select (Dropdown)" },
  { value: "date", label: "Date" },
];

export function UserVisitQuestionsPanel({
  selectedTemplateId,
  onSelectTemplateId,
  effectiveVisitQuestions = [],
  readOnly = false,
}: {
  selectedTemplateId: string;
  onSelectTemplateId: (id: string) => void;
  effectiveVisitQuestions?: VisitQuestionItem[];
  readOnly?: boolean;
}) {
  const { data: templates = [], isLoading } = useGetVisitQuestionTemplatesQuery();
  const [createTemplate, { isLoading: creating }] = useCreateVisitQuestionTemplateMutation();
  const [updateTemplate, { isLoading: updating }] = useUpdateVisitQuestionTemplateMutation();
  const [deleteTemplate] = useDeleteVisitQuestionTemplateMutation();

  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplDefault, setTplDefault] = useState(false);
  const [questions, setQuestions] = useState<VisitQuestionItem[]>([
    { label: "", input_type: "boolean", options: [], expected_answer: "Yes", required: true },
  ]);

  const activeTemplate: VisitQuestionTemplate | undefined = (templates as VisitQuestionTemplate[]).find(
    (t) => String(t._id) === String(selectedTemplateId)
  );
  const previewQuestions = activeTemplate?.questions || effectiveVisitQuestions;

  function openNewBuilder() {
    setEditingTemplateId(null);
    setTplName("");
    setTplDesc("");
    setTplDefault(false);
    setQuestions([
      { label: "", input_type: "boolean", options: [], expected_answer: "Yes", required: true },
    ]);
    setBuilderOpen(true);
  }

  function openEditBuilder(t: VisitQuestionTemplate) {
    setEditingTemplateId(String(t._id));
    setTplName(t.name);
    setTplDesc(t.description || "");
    setTplDefault(Boolean(t.is_default));
    setQuestions(
      t.questions.length > 0
        ? t.questions.map((q) => ({ ...q, options: q.options || [] }))
        : [{ label: "", input_type: "boolean", options: [], expected_answer: "Yes", required: true }]
    );
    setBuilderOpen(true);
  }

  async function handleSaveTemplate() {
    if (!tplName.trim()) {
      toast.error("Template name is required");
      return;
    }
    const cleanQuestions = questions
      .filter((q) => q.label.trim())
      .map((q, idx) => ({
        ...q,
        label: q.label.trim(),
        expected_answer: q.expected_answer?.trim() || "",
        order: idx,
      }));
    if (cleanQuestions.length === 0) {
      toast.error("Add at least one question");
      return;
    }
    try {
      const payload = {
        name: tplName.trim(),
        description: tplDesc.trim(),
        is_default: tplDefault,
        questions: cleanQuestions,
      };
      if (editingTemplateId) {
        await updateTemplate({ templateId: editingTemplateId, body: payload }).unwrap();
        toast.success("Visit question template updated");
      } else {
        const created: any = await createTemplate(payload).unwrap();
        if (created?._id) onSelectTemplateId(String(created._id));
        toast.success("Visit question template created and assigned");
      }
      setBuilderOpen(false);
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to save template");
    }
  }

  return (
    <div className="space-y-5">
      {/* Assigned Template Card */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ClipboardList className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-foreground">
                Complete Visit Questions Template
              </h3>
              <p className="text-xs text-muted">
                Assign a reusable Complete Visit question template to this user. Click Save User Settings to persist assignment.
              </p>
            </div>
          </div>

          {!readOnly && (
            <button
              type="button"
              onClick={openNewBuilder}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Template</span>
            </button>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2 items-end">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-foreground">
              Assigned Template
            </label>
            <select
              disabled={readOnly || isLoading}
              value={selectedTemplateId}
              onChange={(e) => onSelectTemplateId(e.target.value)}
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
            >
              <option value="">Default Standard Checklist (6 Yes/No Questions)</option>
              {(templates as VisitQuestionTemplate[]).map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} ({t.questions?.length || 0} questions){t.is_default ? " — Default" : ""}
                </option>
              ))}
            </select>
          </div>

          {!readOnly && activeTemplate && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditBuilder(activeTemplate)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-foreground hover:bg-card cursor-pointer"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Edit Assigned Template</span>
              </button>
            </div>
          )}
        </div>

        {/* All Saved Templates List (Assign / Edit / Delete any template) */}
        {(templates as VisitQuestionTemplate[]).length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-xs font-bold text-foreground">
              Saved Templates ({(templates as VisitQuestionTemplate[]).length})
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(templates as VisitQuestionTemplate[]).map((t) => {
                const isAssigned = String(t._id) === String(selectedTemplateId);
                return (
                  <div
                    key={t._id}
                    className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
                      isAssigned
                        ? "border-primary bg-primary/5"
                        : "border-border bg-surface-muted/30"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-foreground truncate">
                        {t.name}
                        {t.is_default ? " (Default)" : ""}
                      </div>
                      <div className="text-[11px] text-muted truncate">
                        {t.questions?.length || 0} question(s)
                        {t.description ? ` • ${t.description}` : ""}
                      </div>
                    </div>
                    {!readOnly && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSelectTemplateId(String(t._id))}
                          className={`rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer ${
                            isAssigned
                              ? "bg-primary text-primary-foreground"
                              : "border border-border bg-card text-foreground hover:bg-surface-muted"
                          }`}
                        >
                          {isAssigned ? "Assigned" : "Assign"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBuilder(t)}
                          className="rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTemplate(t._id).unwrap();
                            if (isAssigned) onSelectTemplateId("");
                            toast.success("Template deleted");
                          }}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-600 cursor-pointer"
                        >
                          Del
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Preview Questions */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-foreground">
              Template Questions Preview ({previewQuestions.length})
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  if (activeTemplate) {
                    openEditBuilder(activeTemplate);
                  } else {
                    setEditingTemplateId(null);
                    setTplName("Standard Visit Checklist");
                    setTplDesc("Customized visit completion questions");
                    setTplDefault(true);
                    setQuestions(
                      previewQuestions.map((q, idx) => ({
                        ...q,
                        _id: undefined,
                        options: q.options || [],
                        order: idx,
                      }))
                    );
                    setBuilderOpen(true);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/20 cursor-pointer"
              >
                <Edit2 className="h-3 w-3" />
                <span>{activeTemplate ? "Edit Questions" : "Edit / Customize Questions"}</span>
              </button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {previewQuestions.map((q, idx) => (
              <div
                key={q._id || idx}
                className="rounded-xl border border-border bg-surface-muted/40 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-foreground">
                    {idx + 1}. {q.label}
                  </span>
                  {q.required && (
                    <span className="rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                      Required
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 font-semibold text-primary">
                    Type: {INPUT_TYPE_OPTIONS.find((o) => o.value === q.input_type)?.label || q.input_type}
                  </span>
                  {q.expected_answer ? (
                    <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-600">
                      Expected: {q.expected_answer}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Template Builder Modal */}
      {builderOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => setBuilderOpen(false)}
        >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-primary/30 bg-card p-5 shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-black text-foreground">
              {editingTemplateId ? "Edit Visit Question Template" : "Create Visit Question Template"}
            </h3>
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div>
              <label className="mb-1 block font-bold text-foreground">Template Name *</label>
              <input
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="e.g. Hospital Visit Checklist"
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-foreground outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-foreground">Description</label>
              <input
                type="text"
                value={tplDesc}
                onChange={(e) => setTplDesc(e.target.value)}
                placeholder="Optional description..."
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={tplDefault}
              onChange={(e) => setTplDefault(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>Set as Default Template for Users Without Assignment</span>
          </label>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">Questions ({questions.length})</span>
              <button
                type="button"
                onClick={() =>
                  setQuestions((prev) => [
                    ...prev,
                    { label: "", input_type: "boolean", options: [], expected_answer: "", required: true },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Question</span>
              </button>
            </div>

            {questions.map((q, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-border bg-surface-muted/40 p-3 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-muted">Question #{idx + 1}</span>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-500 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid gap-2.5 md:grid-cols-3">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-muted">
                      Question Text *
                    </label>
                    <input
                      type="text"
                      value={q.label}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      placeholder="e.g. Sample kit handed over?"
                      className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">
                      Input Type
                    </label>
                    <select
                      value={q.input_type}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, input_type: e.target.value as VisitQuestionInputType }
                              : item
                          )
                        )
                      }
                      className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-foreground outline-none focus:border-primary"
                    >
                      {INPUT_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {q.input_type === "select" && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted">
                      Options (comma separated)
                    </label>
                    <input
                      type="text"
                      value={(q.options || []).join(", ")}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  options: e.target.value
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                }
                              : item
                          )
                        )
                      }
                      placeholder="Interested, Follow-up, Not Interested"
                      className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[200px]">
                    <label className="mb-1 block text-[11px] font-semibold text-muted">
                      Expected Answer (Hint)
                    </label>
                    <input
                      type="text"
                      value={q.expected_answer || ""}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, expected_answer: e.target.value } : item
                          )
                        )
                      }
                      placeholder={q.input_type === "boolean" ? "Yes or No" : "Expected answer..."}
                      className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 pt-4 font-semibold text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={q.required}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, required: e.target.checked } : item
                          )
                        )
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span>Required</span>
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{editingTemplateId ? "Update Template" : "Save Template"}</span>
            </button>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
