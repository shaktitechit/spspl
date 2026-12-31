"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCog,
  ChevronRight,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { getIstTodayIso } from "@/lib/date";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useCreateHolidayMutation,
  useCreateShiftMutation,
  useDeleteHolidayMutation,
  useDeleteShiftMutation,
  useGetAttendanceSettingsQuery,
  useGetHolidaysQuery,
  useGetShiftsQuery,
  useUpdateAttendanceSettingsMutation,
} from "@/store/api/attendanceApiSlice";
import { useCreateLeaveTypeMutation, useGetLeaveTypesQuery } from "@/store/api/leaveApiSlice";
import type {
  AttendanceTemplate,
  AutomationRules,
  GeofenceSettings,
  HolidayWeekOffRule,
  WeeklyOffTemplate,
} from "@/types/hrms";

type SettingKey =
  | "templates"
  | "holidayRules"
  | "shifts"
  | "automation"
  | "holidays"
  | "leaves"
  | "weeklyOff"
  | "geofence";

const WEEK_DAYS = [
  { idx: 0, label: "Sun" },
  { idx: 1, label: "Mon" },
  { idx: 2, label: "Tue" },
  { idx: 3, label: "Wed" },
  { idx: 4, label: "Thu" },
  { idx: 5, label: "Fri" },
  { idx: 6, label: "Sat" },
];

export default function AttendanceSettingsPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [search, setSearch] = useState("");
  const [activePanel, setActivePanel] = useState<SettingKey | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { data: settingsRes, isLoading } = useGetAttendanceSettingsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateSettings, { isLoading: savingSettings }] = useUpdateAttendanceSettingsMutation();

  const { data: shiftsRes } = useGetShiftsQuery(workspaceId || "", { skip: !workspaceId });
  const [createShift] = useCreateShiftMutation();
  const [deleteShift] = useDeleteShiftMutation();

  const currentYear = new Date().getFullYear();
  const { data: holidaysRes } = useGetHolidaysQuery(
    { workspaceId: workspaceId || "", year: currentYear },
    { skip: !workspaceId }
  );
  const [createHoliday] = useCreateHolidayMutation();
  const [deleteHoliday] = useDeleteHolidayMutation();

  const { data: leaveTypesRes } = useGetLeaveTypesQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [createLeaveType] = useCreateLeaveTypeMutation();

  const settings = settingsRes?.data.settings;
  const counts = settingsRes?.data.counts;

  // Local editable states for modals
  const [tplForm, setTplForm] = useState<AttendanceTemplate>({
    name: "",
    code: "",
    mode: "web",
    allowHolidayPunch: false,
    allowWeekOffPunch: false,
    requireSelfie: false,
    isDefault: false,
    isActive: true,
  });
  const [ruleForm, setRuleForm] = useState<HolidayWeekOffRule>({
    name: "",
    onHolidayWork: "overtime",
    onWeekOffWork: "comp_off",
    multiplier: 1.5,
    isDefault: false,
  });
  const [automationForm, setAutomationForm] = useState<AutomationRules | null>(null);
  const [geofenceForm, setGeofenceForm] = useState<GeofenceSettings | null>(null);
  const [weeklyOffForm, setWeeklyOffForm] = useState<WeeklyOffTemplate>({
    name: "",
    offDays: [0],
    alternateSaturdayRule: "none",
    isDefault: false,
  });
  const [shiftForm, setShiftForm] = useState({
    name: "",
    startTime: workspace?.settings?.defaultShiftStart || "09:30",
    endTime: workspace?.settings?.defaultShiftEnd || "18:30",
    graceMinutes: workspace?.settings?.graceMinutes ?? 15,
  });
  const [holidayForm, setHolidayForm] = useState({
    date: getIstTodayIso(),
    name: "",
    type: "public" as const,
  });
  const [leaveTypeForm, setLeaveTypeForm] = useState({
    name: "",
    code: "",
    annualQuota: 12,
    isPaid: true,
  });

  useEffect(() => {
    if (settings) {
      setAutomationForm(settings.automationRules);
      setGeofenceForm(settings.geofence);
    }
  }, [settings]);

  const rows = useMemo(
    () => [
      {
        key: "templates" as SettingKey,
        title: "Attendance Templates",
        subtitle: "Configure attendance modes, attendance on holidays, and more",
        badge: "New",
      },
      {
        key: "holidayRules" as SettingKey,
        title: "Attendance Rules for Holiday & Weekly Off",
        subtitle: `${counts?.holidayWeekOffRulesCount ?? 0} Template(s)`,
        badge: "New",
      },
      {
        key: "shifts" as SettingKey,
        title: "Shift Settings",
        subtitle: `${counts?.shiftsCount ?? 0} shift(s) added`,
      },
      {
        key: "automation" as SettingKey,
        title: "Automation Rules",
        subtitle: "Track Late entry, Breaks, Early out, Overtime & Early Overtime",
      },
      {
        key: "holidays" as SettingKey,
        title: "Holiday Policy",
        subtitle: `${counts?.holidaysCount ?? 0} Holiday(s) configured`,
      },
      {
        key: "leaves" as SettingKey,
        title: "Leave Policy",
        subtitle: `${counts?.leaveTypesCount ?? 0} Leave Type(s)`,
      },
      {
        key: "weeklyOff" as SettingKey,
        title: "Weekly Holidays",
        subtitle: `Configure & manage weekly off templates (${
          counts?.weeklyOffTemplatesCount ?? 0
        })`,
      },
      {
        key: "geofence" as SettingKey,
        title: "Attendance Geofence Settings",
        subtitle: settings?.geofence?.enabled
          ? `Enabled • ${settings.geofence.locationName || "Office"} (${
              settings.geofence.radiusMeters
            }m)`
          : "Disabled • Configure office coordinates & radius",
      },
    ],
    [counts, settings]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q)
    );
  }, [rows, search]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/attendance"
            className="rounded-xl border border-border bg-card p-2 text-muted hover:text-foreground transition"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-foreground">
              Settings {workspace ? `— ${workspace.name}` : ""}
            </h1>
            <p className="text-xs text-muted">
              Workspace-level attendance templates, shifts, automation, leave & geofence rules.
            </p>
          </div>
        </div>
      </div>

      {/* Search Settings */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          ref={searchRef}
          type="text"
          placeholder='Search Settings (press "/" to search)'
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-xl border border-border bg-card pl-10 pr-4 py-2.5 text-xs text-foreground shadow-xs focus:outline-none focus:border-primary"
        />
      </div>

      {/* Attendance Settings List */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-border px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CalendarCog className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-bold text-foreground">Attendance Settings</h2>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-muted">Loading settings...</div>
        ) : (
          <div className="divide-y divide-border">
            {filteredRows.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => setActivePanel(row.key)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-surface-muted/40 transition cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-foreground">{row.title}</span>
                    {row.badge && (
                      <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-extrabold text-white">
                        {row.badge}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">{row.subtitle}</div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Active Modal / Drawer */}
      {activePanel && workspaceId && settings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-foreground">
                {rows.find((r) => r.key === activePanel)?.title}
              </h3>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 1. Attendance Templates */}
            {activePanel === "templates" && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const next = [...(settings.attendanceTemplates || []), tplForm];
                    await updateSettings({
                      workspaceId,
                      body: { attendanceTemplates: next },
                    }).unwrap();
                    toast.success("Attendance template added");
                    setTplForm({
                      name: "",
                      code: "",
                      mode: "web",
                      allowHolidayPunch: false,
                      allowWeekOffPunch: false,
                      requireSelfie: false,
                      isDefault: false,
                      isActive: true,
                    });
                  }}
                  className="grid gap-3 sm:grid-cols-3 rounded-xl border border-border bg-surface-muted/30 p-4"
                >
                  <input
                    type="text"
                    required
                    placeholder="Template Name"
                    value={tplForm.name}
                    onChange={(e) => setTplForm((f) => ({ ...f, name: e.target.value }))}
                    className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Code (e.g. GEO-WEB)"
                    value={tplForm.code}
                    onChange={(e) =>
                      setTplForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                    }
                    className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <select
                    value={tplForm.mode}
                    onChange={(e) =>
                      setTplForm((f) => ({
                        ...f,
                        mode: e.target.value as AttendanceTemplate["mode"],
                      }))
                    }
                    className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  >
                    <option value="web">Web Punch</option>
                    <option value="manual">Manual Only</option>
                    <option value="geofence">Geofence</option>
                    <option value="biometric">Biometric</option>
                  </select>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={tplForm.allowHolidayPunch}
                      onChange={(e) =>
                        setTplForm((f) => ({ ...f, allowHolidayPunch: e.target.checked }))
                      }
                    />
                    Allow Holiday Punch
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={tplForm.requireSelfie}
                      onChange={(e) =>
                        setTplForm((f) => ({ ...f, requireSelfie: e.target.checked }))
                      }
                    />
                    Require Selfie
                  </label>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    Add Template
                  </button>
                </form>

                <div className="divide-y divide-border">
                  {settings.attendanceTemplates.map((t, i) => (
                    <div key={t._id || i} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <div className="font-bold text-foreground">
                          {t.name}{" "}
                          <span className="ml-1 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-mono">
                            {t.code}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted">
                          Mode: {t.mode} • Holiday Punch: {t.allowHolidayPunch ? "Yes" : "No"} •
                          Selfie: {t.requireSelfie ? "Yes" : "No"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = settings.attendanceTemplates.filter((_, idx) => idx !== i);
                          await updateSettings({
                            workspaceId,
                            body: { attendanceTemplates: next },
                          }).unwrap();
                          toast.success("Template removed");
                        }}
                        className="text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Holiday & Weekly Off Rules */}
            {activePanel === "holidayRules" && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const next = [...(settings.holidayWeekOffRules || []), ruleForm];
                    await updateSettings({
                      workspaceId,
                      body: { holidayWeekOffRules: next },
                    }).unwrap();
                    toast.success("Rule added");
                    setRuleForm({
                      name: "",
                      onHolidayWork: "overtime",
                      onWeekOffWork: "comp_off",
                      multiplier: 1.5,
                      isDefault: false,
                    });
                  }}
                  className="grid gap-3 sm:grid-cols-2 rounded-xl border border-border bg-surface-muted/30 p-4"
                >
                  <input
                    type="text"
                    required
                    placeholder="Rule Name"
                    value={ruleForm.name}
                    onChange={(e) => setRuleForm((f) => ({ ...f, name: e.target.value }))}
                    className="rounded-xl border border-border bg-background px-3 py-2 text-xs sm:col-span-2"
                  />
                  <div>
                    <label className="block text-[11px] text-muted mb-1">On Holiday Work</label>
                    <select
                      value={ruleForm.onHolidayWork}
                      onChange={(e) =>
                        setRuleForm((f) => ({
                          ...f,
                          onHolidayWork: e.target.value as HolidayWeekOffRule["onHolidayWork"],
                        }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                    >
                      <option value="overtime">Overtime</option>
                      <option value="comp_off">Comp-Off</option>
                      <option value="paid_extra">Paid Extra</option>
                      <option value="no_pay">No Extra Pay</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">On Week-Off Work</label>
                    <select
                      value={ruleForm.onWeekOffWork}
                      onChange={(e) =>
                        setRuleForm((f) => ({
                          ...f,
                          onWeekOffWork: e.target.value as HolidayWeekOffRule["onWeekOffWork"],
                        }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                    >
                      <option value="comp_off">Comp-Off</option>
                      <option value="overtime">Overtime</option>
                      <option value="paid_extra">Paid Extra</option>
                      <option value="no_pay">No Extra Pay</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="sm:col-span-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    Add Rule Template
                  </button>
                </form>

                <div className="divide-y divide-border">
                  {settings.holidayWeekOffRules.map((r, i) => (
                    <div key={r._id || i} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <div className="font-bold text-foreground">{r.name}</div>
                        <div className="text-[11px] text-muted">
                          Holiday: {r.onHolidayWork} • Week-Off: {r.onWeekOffWork} • Multiplier:{" "}
                          {r.multiplier}x
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = settings.holidayWeekOffRules.filter((_, idx) => idx !== i);
                          await updateSettings({
                            workspaceId,
                            body: { holidayWeekOffRules: next },
                          }).unwrap();
                        }}
                        className="text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Shift Settings */}
            {activePanel === "shifts" && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await createShift({ workspaceId, body: shiftForm }).unwrap();
                    toast.success("Shift added");
                    setShiftForm({ ...shiftForm, name: "" });
                  }}
                  className="grid grid-cols-5 gap-2"
                >
                  <input
                    type="text"
                    required
                    placeholder="Shift name"
                    value={shiftForm.name}
                    onChange={(e) => setShiftForm((f) => ({ ...f, name: e.target.value }))}
                    className="col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <input
                    type="time"
                    value={shiftForm.startTime}
                    onChange={(e) => setShiftForm((f) => ({ ...f, startTime: e.target.value }))}
                    className="rounded-xl border border-border bg-background px-2 py-2 text-xs"
                  />
                  <input
                    type="time"
                    value={shiftForm.endTime}
                    onChange={(e) => setShiftForm((f) => ({ ...f, endTime: e.target.value }))}
                    className="rounded-xl border border-border bg-background px-2 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>

                <div className="divide-y divide-border">
                  {(shiftsRes?.data ?? []).map((s) => (
                    <div key={s._id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <span className="font-bold text-foreground">{s.name}</span>{" "}
                        <span className="text-muted">
                          ({s.startTime} – {s.endTime}, Grace: {s.graceMinutes}m)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteShift({ workspaceId, shiftId: s._id })}
                        className="text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Automation Rules */}
            {activePanel === "automation" && automationForm && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await updateSettings({
                    workspaceId,
                    body: { automationRules: automationForm },
                  }).unwrap();
                  toast.success("Automation rules saved");
                  setActivePanel(null);
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { key: "trackLateEntry", label: "Track Late Entry" },
                    { key: "trackEarlyOut", label: "Track Early Out" },
                    { key: "trackBreaks", label: "Track Breaks" },
                    { key: "trackOvertime", label: "Track Overtime" },
                    { key: "trackEarlyOvertime", label: "Track Early Overtime" },
                    { key: "autoMarkAbsentAfterCutoff", label: "Auto-mark Absent After Cutoff" },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between rounded-xl border border-border p-3 cursor-pointer"
                    >
                      <span className="font-semibold text-foreground">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(automationForm[item.key as keyof AutomationRules])}
                        onChange={(e) =>
                          setAutomationForm((f) =>
                            f ? { ...f, [item.key]: e.target.checked } : f
                          )
                        }
                      />
                    </label>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] text-muted mb-1">
                      Late Grace (Minutes)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={automationForm.lateGraceMinutes}
                      onChange={(e) =>
                        setAutomationForm((f) =>
                          f ? { ...f, lateGraceMinutes: Number(e.target.value) } : f
                        )
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">
                      Early Out Grace (Minutes)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={automationForm.earlyOutGraceMinutes}
                      onChange={(e) =>
                        setAutomationForm((f) =>
                          f ? { ...f, earlyOutGraceMinutes: Number(e.target.value) } : f
                        )
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">
                      OT Threshold (Minutes)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={automationForm.overtimeThresholdMinutes}
                      onChange={(e) =>
                        setAutomationForm((f) =>
                          f ? { ...f, overtimeThresholdMinutes: Number(e.target.value) } : f
                        )
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground cursor-pointer"
                  >
                    Save Automation Rules
                  </button>
                </div>
              </form>
            )}

            {/* 5. Holiday Policy */}
            {activePanel === "holidays" && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await createHoliday({ workspaceId, body: holidayForm }).unwrap();
                    toast.success("Holiday added");
                    setHolidayForm({ ...holidayForm, name: "" });
                  }}
                  className="grid grid-cols-4 gap-2"
                >
                  <input
                    type="date"
                    required
                    value={holidayForm.date}
                    onChange={(e) => setHolidayForm((f) => ({ ...f, date: e.target.value }))}
                    className="rounded-xl border border-border bg-background px-2 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Holiday name"
                    value={holidayForm.name}
                    onChange={(e) => setHolidayForm((f) => ({ ...f, name: e.target.value }))}
                    className="col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    Add
                  </button>
                </form>

                <div className="divide-y divide-border">
                  {(holidaysRes?.data ?? []).map((h) => (
                    <div key={h._id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-primary">{h.date}</span>{" "}
                        <span className="font-bold text-foreground">{h.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteHoliday({ workspaceId, holidayId: h._id })}
                        className="text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. Leave Policy */}
            {activePanel === "leaves" && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await createLeaveType({ workspaceId, body: leaveTypeForm }).unwrap();
                    toast.success("Leave type added");
                    setLeaveTypeForm({ name: "", code: "", annualQuota: 12, isPaid: true });
                  }}
                  className="grid grid-cols-4 gap-2"
                >
                  <input
                    type="text"
                    required
                    placeholder="Name (e.g. Earned Leave)"
                    value={leaveTypeForm.name}
                    onChange={(e) => setLeaveTypeForm((f) => ({ ...f, name: e.target.value }))}
                    className="col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Code (EL)"
                    value={leaveTypeForm.code}
                    onChange={(e) =>
                      setLeaveTypeForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                    }
                    className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    Add
                  </button>
                </form>

                <div className="divide-y divide-border">
                  {(leaveTypesRes?.data ?? []).map((lt) => (
                    <div key={lt._id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <span className="font-bold text-foreground">{lt.name}</span>{" "}
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px]">
                          {lt.code}
                        </span>
                      </div>
                      <span className="text-muted">
                        Quota: {lt.annualQuota}/yr • {lt.isPaid ? "Paid" : "Unpaid"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. Weekly Holidays */}
            {activePanel === "weeklyOff" && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const next = [...(settings.weeklyOffTemplates || []), weeklyOffForm];
                    await updateSettings({
                      workspaceId,
                      body: { weeklyOffTemplates: next },
                    }).unwrap();
                    toast.success("Weekly off template added");
                    setWeeklyOffForm({
                      name: "",
                      offDays: [0],
                      alternateSaturdayRule: "none",
                      isDefault: false,
                    });
                  }}
                  className="space-y-3 rounded-xl border border-border bg-surface-muted/30 p-4"
                >
                  <input
                    type="text"
                    required
                    placeholder="Template Name (e.g. Sat & Sun Off)"
                    value={weeklyOffForm.name}
                    onChange={(e) => setWeeklyOffForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    {WEEK_DAYS.map((wd) => {
                      const active = weeklyOffForm.offDays.includes(wd.idx);
                      return (
                        <button
                          key={wd.idx}
                          type="button"
                          onClick={() =>
                            setWeeklyOffForm((f) => ({
                              ...f,
                              offDays: active
                                ? f.offDays.filter((x) => x !== wd.idx)
                                : [...f.offDays, wd.idx],
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                            active
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border bg-background text-muted"
                          }`}
                        >
                          {wd.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    Add Weekly Off Template
                  </button>
                </form>

                <div className="divide-y divide-border">
                  {settings.weeklyOffTemplates.map((t, i) => (
                    <div key={t._id || i} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <div className="font-bold text-foreground">{t.name}</div>
                        <div className="text-[11px] text-muted">
                          Off days:{" "}
                          {t.offDays
                            .map((d) => WEEK_DAYS.find((w) => w.idx === d)?.label || d)
                            .join(", ")}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = settings.weeklyOffTemplates.filter((_, idx) => idx !== i);
                          await updateSettings({
                            workspaceId,
                            body: { weeklyOffTemplates: next },
                          }).unwrap();
                        }}
                        className="text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 8. Geofence Settings */}
            {activePanel === "geofence" && geofenceForm && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await updateSettings({
                    workspaceId,
                    body: { geofence: geofenceForm },
                  }).unwrap();
                  toast.success("Geofence settings saved");
                  setActivePanel(null);
                }}
                className="space-y-4 text-xs"
              >
                <label className="flex items-center justify-between rounded-xl border border-border p-3 cursor-pointer">
                  <span className="font-semibold text-foreground">Enable Attendance Geofencing</span>
                  <input
                    type="checkbox"
                    checked={geofenceForm.enabled}
                    onChange={(e) =>
                      setGeofenceForm((f) => (f ? { ...f, enabled: e.target.checked } : f))
                    }
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-muted mb-1">Location Name</label>
                    <input
                      type="text"
                      placeholder="Head Office"
                      value={geofenceForm.locationName}
                      onChange={(e) =>
                        setGeofenceForm((f) =>
                          f ? { ...f, locationName: e.target.value } : f
                        )
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      value={geofenceForm.latitude}
                      onChange={(e) =>
                        setGeofenceForm((f) =>
                          f ? { ...f, latitude: Number(e.target.value) } : f
                        )
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      value={geofenceForm.longitude}
                      onChange={(e) =>
                        setGeofenceForm((f) =>
                          f ? { ...f, longitude: Number(e.target.value) } : f
                        )
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">Radius (Meters)</label>
                    <input
                      type="number"
                      min={10}
                      value={geofenceForm.radiusMeters}
                      onChange={(e) =>
                        setGeofenceForm((f) =>
                          f ? { ...f, radiusMeters: Number(e.target.value) } : f
                        )
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground cursor-pointer"
                  >
                    Save Geofence Settings
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
