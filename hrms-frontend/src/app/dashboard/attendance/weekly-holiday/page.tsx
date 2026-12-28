"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
} from "@/store/api/attendanceApiSlice";
import type { WeeklyOffTemplate } from "@/types/hrms";

const WEEK_DAYS = [
  { idx: 0, label: "Sun" },
  { idx: 1, label: "Mon" },
  { idx: 2, label: "Tue" },
  { idx: 3, label: "Wed" },
  { idx: 4, label: "Thu" },
  { idx: 5, label: "Fri" },
  { idx: 6, label: "Sat" },
];

export default function WeeklyHolidayPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: settingsRes, isLoading } = useGetAttendanceSettingsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateSettings, { isLoading: saving }] = useUpdateAttendanceSettingsMutation();

  const [form, setForm] = useState<WeeklyOffTemplate>({
    name: "",
    offDays: [0],
    alternateSaturdayRule: "none",
    isDefault: false,
  });

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const templates = settingsRes?.data.settings.weeklyOffTemplates ?? [];

  const toggleDay = (day: number) => {
    setForm((prev) => {
      const exists = prev.offDays.includes(day);
      const next = exists
        ? prev.offDays.filter((d) => d !== day)
        : [...prev.offDays, day].sort((a, b) => a - b);
      return { ...prev, offDays: next };
    });
  };

  const handleAddTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !form.name.trim()) return;
    try {
      const updated = form.isDefault
        ? templates.map((t) => ({ ...t, isDefault: false }))
        : templates;
      await updateSettings({
        workspaceId,
        body: { weeklyOffTemplates: [...updated, form] },
      }).unwrap();
      toast.success(`Weekly holiday template "${form.name}" added`);
      setForm({ name: "", offDays: [0], alternateSaturdayRule: "none", isDefault: false });
    } catch {
      toast.error("Failed to save weekly holiday template");
    }
  };

  const handleDeleteTemplate = async (index: number) => {
    if (!workspaceId) return;
    try {
      const next = templates.filter((_, i) => i !== index);
      await updateSettings({
        workspaceId,
        body: { weeklyOffTemplates: next },
      }).unwrap();
      toast.success("Template removed");
    } catch {
      toast.error("Failed to remove template");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/attendance"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
        >
          <ArrowLeft className="h-3 w-3" />
          <span>Attendance</span>
        </Link>
        <h1 className="text-lg font-bold text-foreground">Weekly Holiday</h1>
        <p className="text-xs text-muted">
          Configure weekly off-days and alternate Saturday patterns for {workspace?.name}.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleAddTemplate}
          className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-1"
        >
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Plus className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">New Weekly Off Template</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Template Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. 5-Day Workweek"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-2">
              Fixed Weekly Off Days
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((d) => {
                const active = form.offDays.includes(d.idx);
                return (
                  <button
                    key={d.idx}
                    type="button"
                    onClick={() => toggleDay(d.idx)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted border-border"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Alternate Saturday Rule
            </label>
            <select
              value={form.alternateSaturdayRule}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  alternateSaturdayRule: e.target.value as WeeklyOffTemplate["alternateSaturdayRule"],
                }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            >
              <option value="none">None (Follow fixed days)</option>
              <option value="2nd_4th">2nd & 4th Saturday Off</option>
              <option value="odd">Odd Saturdays Off (1st, 3rd, 5th)</option>
              <option value="even">Even Saturdays Off</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
            />
            <span>Set as default weekly holiday policy</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {saving ? "Saving..." : "Save Template"}
          </button>
        </form>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">
              Weekly Holiday Templates ({templates.length})
            </h2>
          </div>

          {isLoading ? (
            <div className="text-xs text-muted">Loading templates...</div>
          ) : templates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
              No weekly holiday templates configured.
            </div>
          ) : (
            <div className="space-y-3">
              {templates.map((tpl, idx) => (
                <div
                  key={tpl._id || idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/40 p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-foreground">{tpl.name}</span>
                      {tpl.isDefault && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEK_DAYS.map((d) => {
                        const isOff = tpl.offDays.includes(d.idx);
                        return (
                          <span
                            key={d.idx}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              isOff
                                ? "bg-amber-500/15 text-amber-500"
                                : "bg-background text-muted border border-border"
                            }`}
                          >
                            {d.label}
                          </span>
                        );
                      })}
                    </div>
                    <div className="text-[11px] text-muted">
                      Alternate Saturday:{" "}
                      <strong className="text-foreground">{tpl.alternateSaturdayRule}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(idx)}
                    className="self-start text-muted hover:text-rose-500 cursor-pointer"
                    title="Delete template"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
