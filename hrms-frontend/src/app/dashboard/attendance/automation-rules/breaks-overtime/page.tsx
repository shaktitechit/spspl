"use client";

import { useEffect, useState } from "react";
import { Coffee, Save, ShieldAlert, Zap } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
} from "@/store/api/attendanceApiSlice";
import { AutomationRulesHeader } from "../AutomationRulesHeader";

export default function BreaksOvertimeFineRulesPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: settingsRes, isLoading } = useGetAttendanceSettingsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateSettings, { isLoading: saving }] = useUpdateAttendanceSettingsMutation();

  const [breakOt, setBreakOt] = useState({
    trackBreaks: false,
    maxBreakMinutes: 60,
    trackOvertime: true,
    overtimeThresholdMinutes: 30,
    trackEarlyOvertime: false,
  });
  const [fineRules, setFineRules] = useState({ perMinuteRate: 0, fixedLateFine: 0 });
  const [overtimeRules, setOvertimeRules] = useState({ perMinuteRate: 0, multiplier: 1.5 });

  useEffect(() => {
    const s = settingsRes?.data.settings;
    if (s) {
      if (s.automationRules) {
        setBreakOt({
          trackBreaks: s.automationRules.trackBreaks ?? false,
          maxBreakMinutes: s.automationRules.maxBreakMinutes ?? 60,
          trackOvertime: s.automationRules.trackOvertime ?? true,
          overtimeThresholdMinutes: s.automationRules.overtimeThresholdMinutes ?? 30,
          trackEarlyOvertime: s.automationRules.trackEarlyOvertime ?? false,
        });
      }
      if (s.fineRules) setFineRules(s.fineRules);
      if (s.overtimeRules) setOvertimeRules(s.overtimeRules);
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
        body: {
          automationRules: breakOt,
          fineRules,
          overtimeRules,
        },
      }).unwrap();
      toast.success("Breaks, overtime & fine rates saved");
    } catch {
      toast.error("Failed to update breaks, overtime & fine rates");
    }
  };

  const currency = workspace?.currency || "INR";

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <AutomationRulesHeader
        title="Breaks, Overtime & Fine Rates"
        description="Configure daily break allowances, overtime thresholds, OT multipliers, and late fine calculations."
        actions={
          <button
            type="submit"
            disabled={saving || isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Rates"}</span>
          </button>
        }
      />

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Break Allowance</span>
            <Coffee className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{breakOt.maxBreakMinutes} min</p>
          <p className="mt-1 text-[11px] text-muted">
            {breakOt.trackBreaks ? "Break limit enforced" : "Break tracking disabled"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Overtime Threshold</span>
            <Zap className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {breakOt.overtimeThresholdMinutes} min
          </p>
          <p className="mt-1 text-[11px] text-muted">Multiplier: {overtimeRules.multiplier}x</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Late Fine ({currency})</span>
            <ShieldAlert className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {fineRules.fixedLateFine} + {fineRules.perMinuteRate}/min
          </p>
          <p className="mt-1 text-[11px] text-muted">Fixed fine + per-minute penalty</p>
        </div>
      </div>

      {/* Rule Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">
            Break Duration Rules
          </h2>

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-foreground">Track Break Duration</div>
              <div className="text-[11px] text-muted">
                Enforce maximum daily break allowance and deduct excess
              </div>
            </div>
            <input
              type="checkbox"
              checked={breakOt.trackBreaks}
              onChange={(e) => setBreakOt((r) => ({ ...r, trackBreaks: e.target.checked }))}
              className="h-4 w-4 rounded border-border"
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Max Break Minutes / Day
            </label>
            <input
              type="number"
              min={0}
              value={breakOt.maxBreakMinutes}
              onChange={(e) =>
                setBreakOt((r) => ({ ...r, maxBreakMinutes: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <ShieldAlert className="h-3.5 w-3.5 text-primary" />
              <span>Late Fine Rates ({currency})</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  Per Minute Rate
                </label>
                <input
                  type="number"
                  min={0}
                  value={fineRules.perMinuteRate}
                  onChange={(e) =>
                    setFineRules((f) => ({ ...f, perMinuteRate: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  Fixed Late Fine
                </label>
                <input
                  type="number"
                  min={0}
                  value={fineRules.fixedLateFine}
                  onChange={(e) =>
                    setFineRules((f) => ({ ...f, fixedLateFine: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-3">
            Overtime Calculation & Rates
          </h2>

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-foreground">Track Overtime</div>
              <div className="text-[11px] text-muted">
                Credit overtime when work exceeds shift + threshold
              </div>
            </div>
            <input
              type="checkbox"
              checked={breakOt.trackOvertime}
              onChange={(e) => setBreakOt((r) => ({ ...r, trackOvertime: e.target.checked }))}
              className="h-4 w-4 rounded border-border"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-foreground">Track Early Overtime</div>
              <div className="text-[11px] text-muted">
                Include early check-in minutes before shift start in overtime
              </div>
            </div>
            <input
              type="checkbox"
              checked={breakOt.trackEarlyOvertime}
              onChange={(e) =>
                setBreakOt((r) => ({ ...r, trackEarlyOvertime: e.target.checked }))
              }
              className="h-4 w-4 rounded border-border"
            />
          </label>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                OT Threshold (Min)
              </label>
              <input
                type="number"
                min={0}
                value={breakOt.overtimeThresholdMinutes}
                onChange={(e) =>
                  setBreakOt((r) => ({
                    ...r,
                    overtimeThresholdMinutes: Number(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                OT Multiplier
              </label>
              <input
                type="number"
                step="0.1"
                min={1}
                value={overtimeRules.multiplier}
                onChange={(e) =>
                  setOvertimeRules((o) => ({ ...o, multiplier: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Per Min Rate ({currency})
              </label>
              <input
                type="number"
                min={0}
                value={overtimeRules.perMinuteRate}
                onChange={(e) =>
                  setOvertimeRules((o) => ({ ...o, perMinuteRate: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
