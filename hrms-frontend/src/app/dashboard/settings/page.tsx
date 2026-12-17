"use client";

import { useEffect, useState } from "react";
import { Save, Settings, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { useUpdateWorkspaceMutation } from "@/store/api/workspaceApiSlice";

export default function SettingsPage() {
  const { workspace, workspaceId, isLoading } = useActiveWorkspace();
  const [updateWorkspace, { isLoading: saving }] = useUpdateWorkspaceMutation();

  const [form, setForm] = useState({
    name: "",
    location: "",
    currency: "INR",
    timezone: "Asia/Kolkata",
    defaultShiftStart: "09:30",
    defaultShiftEnd: "18:30",
    graceMinutes: 15,
    payrollCycleDay: 1,
  });

  useEffect(() => {
    if (workspace) {
      setForm({
        name: workspace.name || "",
        location: workspace.location || "",
        currency: workspace.currency || "INR",
        timezone: workspace.timezone || "Asia/Kolkata",
        defaultShiftStart: workspace.settings?.defaultShiftStart || "09:30",
        defaultShiftEnd: workspace.settings?.defaultShiftEnd || "18:30",
        graceMinutes: workspace.settings?.graceMinutes ?? 15,
        payrollCycleDay: workspace.settings?.payrollCycleDay ?? 1,
      });
    }
  }, [workspace]);

  if (!isLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      await updateWorkspace({
        workspaceId,
        body: {
          name: form.name,
          location: form.location,
          currency: form.currency,
          timezone: form.timezone,
          settings: {
            ...(workspace?.settings || {
              workingDays: [1, 2, 3, 4, 5, 6],
              halfDayMinutes: 240,
              fullDayMinutes: 480,
            }),
            defaultShiftStart: form.defaultShiftStart,
            defaultShiftEnd: form.defaultShiftEnd,
            graceMinutes: Number(form.graceMinutes),
            payrollCycleDay: Number(form.payrollCycleDay),
          },
        },
      }).unwrap();
      toast.success("Workspace settings updated");
    } catch {
      toast.error("Failed to save settings");
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-foreground">
              Workspace Settings {workspace ? `— ${workspace.name}` : ""}
            </h1>
            <p className="text-xs text-muted">
              Configure default shift hours, attendance grace rules, and payroll cycle for this
              workspace.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Workspace Name
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Currency</label>
            <input
              type="text"
              value={form.currency}
              onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Timezone</label>
            <input
              type="text"
              value={form.timezone}
              onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Default Shift Start
            </label>
            <input
              type="time"
              value={form.defaultShiftStart}
              onChange={(e) => setForm((f) => ({ ...f, defaultShiftStart: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Default Shift End
            </label>
            <input
              type="time"
              value={form.defaultShiftEnd}
              onChange={(e) => setForm((f) => ({ ...f, defaultShiftEnd: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Grace Period (Minutes)
            </label>
            <input
              type="number"
              min={0}
              value={form.graceMinutes}
              onChange={(e) => setForm((f) => ({ ...f, graceMinutes: Number(e.target.value) }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Payroll Cycle Day (1–28)
            </label>
            <input
              type="number"
              min={1}
              max={28}
              value={form.payrollCycleDay}
              onChange={(e) =>
                setForm((f) => ({ ...f, payrollCycleDay: Number(e.target.value) }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Saving..." : "Save Settings"}</span>
            </button>
          </div>
        </form>

        <div className="mt-6 rounded-xl border border-border bg-background p-4 flex items-center gap-3 text-xs text-muted">
          <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
          <span>Access restricted to users with HRMS portal access and the admin role.</span>
        </div>
      </div>
    </div>
  );
}
