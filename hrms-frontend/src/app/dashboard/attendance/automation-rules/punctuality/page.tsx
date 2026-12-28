"use client";

import { useEffect, useState } from "react";
import { Clock, Cpu, Save, TimerOff } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
} from "@/store/api/attendanceApiSlice";
import type { AutomationRules } from "@/types/hrms";
import { AutomationRulesHeader } from "../AutomationRulesHeader";

const DEFAULT_PUNCTUALITY: Partial<AutomationRules> = {
  trackLateEntry: true,
  lateGraceMinutes: 15,
  trackEarlyOut: true,
  earlyOutGraceMinutes: 15,
  autoMarkAbsentAfterCutoff: false,
  cutoffTime: "23:59",
  autoHalfDayOnShortHours: false,
  halfDayThresholdMinutes: 240,
};

export default function PunctualityCutoffRulesPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: settingsRes, isLoading } = useGetAttendanceSettingsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateSettings, { isLoading: saving }] = useUpdateAttendanceSettingsMutation();

  const [form, setForm] = useState(DEFAULT_PUNCTUALITY);

  useEffect(() => {
    const r = settingsRes?.data.settings?.automationRules;
    if (r) {
      setForm({
        trackLateEntry: r.trackLateEntry ?? true,
        lateGraceMinutes: r.lateGraceMinutes ?? 15,
        trackEarlyOut: r.trackEarlyOut ?? true,
        earlyOutGraceMinutes: r.earlyOutGraceMinutes ?? 15,
        autoMarkAbsentAfterCutoff: r.autoMarkAbsentAfterCutoff ?? false,
        cutoffTime: r.cutoffTime || "23:59",
        autoHalfDayOnShortHours: r.autoHalfDayOnShortHours ?? false,
        halfDayThresholdMinutes: r.halfDayThresholdMinutes ?? 240,
      });
    }
  }, [settingsRes]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      await updateSettings({
        workspaceId,
        body: { automationRules: form },
      }).unwrap();
      toast.success("Punctuality & cutoff rules saved");
    } catch {
      toast.error("Failed to update punctuality & cutoff rules");
    }
  };

  const activeCount = [
    form.trackLateEntry,
    form.trackEarlyOut,
    form.autoMarkAbsentAfterCutoff,
    form.autoHalfDayOnShortHours,
  ].filter(Boolean).length;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <AutomationRulesHeader
        title="Punctuality & Cutoff Rules"
        description="Configure late entry grace, early check-out tracking, short-hours half-day rules, and end-of-day absent cutoff."
        actions={
          <button
            type="submit"
            disabled={saving || isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Punctuality Rules"}</span>
          </button>
        }
      />

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Active Punctuality Engines</span>
            <Cpu className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{activeCount} / 4</p>
          <p className="mt-1 text-[11px] text-muted">Enabled punctuality & cutoff rules</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Late / Early Grace</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {form.lateGraceMinutes}m / {form.earlyOutGraceMinutes}m
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {form.trackLateEntry ? "Late tracking active" : "Late tracking disabled"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Daily Absent Cutoff</span>
            <TimerOff className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {form.autoMarkAbsentAfterCutoff ? form.cutoffTime || "23:59" : "Disabled"}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {form.autoMarkAbsentAfterCutoff
              ? "Auto-marks unpunched employees absent"
              : "Manual absent marking only"}
          </p>
        </div>
      </div>

      {/* Form Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">
            Late Entry & Early Check-Out
          </h2>

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-foreground">Track Late Entry</div>
              <div className="text-[11px] text-muted">
                Flag check-ins past shift start + grace minutes
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form.trackLateEntry)}
              onChange={(e) => setForm((r) => ({ ...r, trackLateEntry: e.target.checked }))}
              className="h-4 w-4 rounded border-border"
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Late Grace Period (Minutes)
            </label>
            <input
              type="number"
              min={0}
              value={form.lateGraceMinutes ?? 15}
              onChange={(e) =>
                setForm((r) => ({ ...r, lateGraceMinutes: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-foreground">Track Early Out</div>
              <div className="text-[11px] text-muted">
                Flag check-outs before shift end minus grace minutes
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form.trackEarlyOut)}
              onChange={(e) => setForm((r) => ({ ...r, trackEarlyOut: e.target.checked }))}
              className="h-4 w-4 rounded border-border"
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Early Out Grace (Minutes)
            </label>
            <input
              type="number"
              min={0}
              value={form.earlyOutGraceMinutes ?? 15}
              onChange={(e) =>
                setForm((r) => ({ ...r, earlyOutGraceMinutes: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">
            Cutoff & Short-Hours Rules
          </h2>

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-foreground">
                Auto-Mark Absent After Cutoff
              </div>
              <div className="text-[11px] text-muted">
                Automatically mark unpunched active employees absent after cutoff time
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form.autoMarkAbsentAfterCutoff)}
              onChange={(e) =>
                setForm((r) => ({ ...r, autoMarkAbsentAfterCutoff: e.target.checked }))
              }
              className="h-4 w-4 rounded border-border"
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Daily Cutoff Time ({workspace?.timezone || "Workspace Timezone"})
            </label>
            <input
              type="time"
              value={form.cutoffTime || "23:59"}
              onChange={(e) => setForm((r) => ({ ...r, cutoffTime: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-foreground">
                Auto Half-Day on Short Hours
              </div>
              <div className="text-[11px] text-muted">
                Convert full-day status to half-day if net work is below threshold
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form.autoHalfDayOnShortHours)}
              onChange={(e) =>
                setForm((r) => ({ ...r, autoHalfDayOnShortHours: e.target.checked }))
              }
              className="h-4 w-4 rounded border-border"
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Minimum Work Minutes for Full Day
            </label>
            <input
              type="number"
              min={0}
              value={form.halfDayThresholdMinutes ?? 240}
              onChange={(e) =>
                setForm((r) => ({ ...r, halfDayThresholdMinutes: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
        </div>
      </div>
    </form>
  );
}
