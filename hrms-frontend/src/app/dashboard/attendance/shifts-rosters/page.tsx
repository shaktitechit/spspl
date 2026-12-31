"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  Edit3,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { formatDateInIst, getIstTodayIso } from "@/lib/date";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { EmployeeMultiSelect } from "@/components/hrms/EmployeeMultiSelect";
import { useGetAuthDepartmentsQuery } from "@/store/api/directoryApiSlice";
import {
  useAssignRosterCellMutation,
  useBulkAssignRosterMutation,
  useCopyRosterWeekMutation,
  useCreateShiftMutation,
  useDeleteShiftMutation,
  useGetRosterGridQuery,
  useGetShiftsQuery,
  useUpdateShiftMutation,
} from "@/store/api/attendanceApiSlice";
import type {
  RosterDayType,
  Shift,
  ShiftBreak,
  ShiftRotationSlot,
  ShiftType,
} from "@/types/hrms";

const WEEK_DAYS = [
  { idx: 0, label: "Sun" },
  { idx: 1, label: "Mon" },
  { idx: 2, label: "Tue" },
  { idx: 3, label: "Wed" },
  { idx: 4, label: "Thu" },
  { idx: 5, label: "Fri" },
  { idx: 6, label: "Sat" },
];

function addDaysIso(iso: string, delta: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function toIsoDate(d: Date) {
  return formatDateInIst(d);
}

function getMonday(d: Date) {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  return copy;
}

function diffMinutes(startTime: string, endTime: string): number {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) return 0;
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  return diff;
}

function formatDuration(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${m}m`;
}

function calcBreakMinutes(b: ShiftBreak): number {
  if (b.type === "duration") return Number(b.durationMinutes || 0);
  return (b.intervals || []).reduce(
    (sum, iv) => sum + diffMinutes(iv.startTime, iv.endTime),
    0
  );
}

type ShiftFormState = {
  shiftType: ShiftType;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  bufferMinutes: number;
  targetWorkMinutes: number;
  cycleDays: number;
  slots: ShiftRotationSlot[];
  breaks: ShiftBreak[];
  graceMinutes: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  weeklyOffDays: number[];
  ruleOverrides: {
    lateGraceMinutes: string;
    earlyOutGraceMinutes: string;
    halfDayThresholdMinutes: string;
    cutoffTime: string;
    maxBreakMinutes: string;
    overtimeThresholdMinutes: string;
  };
  isDefault: boolean;
};

const EMPTY_RULE_OVERRIDES = {
  lateGraceMinutes: "",
  earlyOutGraceMinutes: "",
  halfDayThresholdMinutes: "",
  cutoffTime: "",
  maxBreakMinutes: "",
  overtimeThresholdMinutes: "",
};

const INITIAL_FORM: ShiftFormState = {
  shiftType: "fixed",
  name: "",
  code: "S",
  startTime: "09:30",
  endTime: "18:30",
  bufferMinutes: 0,
  targetWorkMinutes: 480,
  cycleDays: 7,
  slots: [{ label: "Morning", startTime: "06:00", endTime: "14:00" }],
  breaks: [],
  graceMinutes: 15,
  halfDayMinutes: 240,
  fullDayMinutes: 480,
  weeklyOffDays: [0],
  ruleOverrides: { ...EMPTY_RULE_OVERRIDES },
  isDefault: false,
};

export default function ShiftsRostersPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [tab, setTab] = useState<"shifts" | "rosters">("shifts");

  const { data: shiftsRes, isLoading: shiftsLoading } = useGetShiftsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [createShift, { isLoading: creatingShift }] = useCreateShiftMutation();
  const [updateShift, { isLoading: updatingShift }] = useUpdateShiftMutation();
  const [deleteShift] = useDeleteShiftMutation();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showMoreSettings, setShowMoreSettings] = useState(false);
  const [shiftForm, setShiftForm] = useState<ShiftFormState>(INITIAL_FORM);

  // Roster week & management state
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterDept, setRosterDept] = useState("all");
  const [selectedRosterEmpIds, setSelectedRosterEmpIds] = useState<string[]>([]);
  const [showBulkRoster, setShowBulkRoster] = useState(false);
  const [weekStart, setWeekStart] = useState(() =>
    toIsoDate(getMonday(new Date(`${getIstTodayIso()}T00:00:00+05:30`)))
  );
  const weekEnd = useMemo(() => addDaysIso(weekStart, 6), [weekStart]);

  const { data: authDeptsRes } = useGetAuthDepartmentsQuery(undefined, {
    skip: tab !== "rosters",
  });
  const authDepartments = authDeptsRes?.data ?? [];

  const { data: rosterRes, isLoading: rosterLoading } = useGetRosterGridQuery(
    {
      workspaceId: workspaceId || "",
      startDate: weekStart,
      endDate: weekEnd,
      department: rosterDept !== "all" ? rosterDept : undefined,
    },
    { skip: !workspaceId || tab !== "rosters" }
  );
  const [assignCell] = useAssignRosterCellMutation();
  const [bulkAssign, { isLoading: bulkSaving }] = useBulkAssignRosterMutation();
  const [copyWeek, { isLoading: copying }] = useCopyRosterWeekMutation();
  const [bulkRoster, setBulkRoster] = useState({
    startDate: weekStart,
    endDate: weekEnd,
    shiftId: "",
    department: "all",
    weeklyOffDays: [0] as number[],
  });

  const metrics = useMemo(() => {
    const shiftDurationMins =
      shiftForm.shiftType === "open"
        ? shiftForm.targetWorkMinutes
        : shiftForm.shiftType === "rotational"
        ? shiftForm.slots[0]
          ? diffMinutes(shiftForm.slots[0].startTime, shiftForm.slots[0].endTime)
          : 0
        : diffMinutes(shiftForm.startTime, shiftForm.endTime);

    const totalBreakMins = shiftForm.breaks.reduce((sum, b) => sum + calcBreakMinutes(b), 0);
    const unpaidBreakMins = shiftForm.breaks
      .filter((b) => b.payType === "unpaid")
      .reduce((sum, b) => sum + calcBreakMinutes(b), 0);

    const netPayableMins = Math.max(0, shiftDurationMins - unpaidBreakMins);
    return { shiftDurationMins, totalBreakMins, netPayableMins };
  }, [shiftForm]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const shifts = shiftsRes?.data ?? [];
  const defaultShift = shifts.find((s) => s.isDefault);
  const rosterDates = rosterRes?.data.dates ?? [];
  const rosterRows = useMemo(() => {
    const rows = rosterRes?.data.rows ?? [];
    if (!rosterSearch.trim()) return rows;
    const q = rosterSearch.toLowerCase();
    return rows.filter(
      (r) =>
        `${r.employee.firstName} ${r.employee.lastName || ""}`.toLowerCase().includes(q) ||
        r.employee.employeeCode.toLowerCase().includes(q)
    );
  }, [rosterRes, rosterSearch]);

  const resetForm = () => {
    setEditingId(null);
    setShiftForm(INITIAL_FORM);
  };

  const startEditShift = (s: Shift) => {
    setEditingId(s._id);
    setShiftForm({
      shiftType: s.shiftType || "fixed",
      name: s.name,
      code: s.code || "S",
      startTime: s.startTime || "09:30",
      endTime: s.endTime || "18:30",
      bufferMinutes: s.bufferMinutes ?? 0,
      targetWorkMinutes: s.targetWorkMinutes ?? 480,
      cycleDays: s.rotationConfig?.cycleDays ?? 7,
      slots: s.rotationConfig?.slots?.length
        ? s.rotationConfig.slots
        : [{ label: "Morning", startTime: "06:00", endTime: "14:00" }],
      breaks: s.breaks ?? [],
      graceMinutes: s.graceMinutes ?? 15,
      halfDayMinutes: s.halfDayMinutes ?? 240,
      fullDayMinutes: s.fullDayMinutes ?? 480,
      weeklyOffDays: s.weeklyOffDays ?? [0],
      ruleOverrides: {
        lateGraceMinutes:
          s.ruleOverrides?.lateGraceMinutes != null
            ? String(s.ruleOverrides.lateGraceMinutes)
            : "",
        earlyOutGraceMinutes:
          s.ruleOverrides?.earlyOutGraceMinutes != null
            ? String(s.ruleOverrides.earlyOutGraceMinutes)
            : "",
        halfDayThresholdMinutes:
          s.ruleOverrides?.halfDayThresholdMinutes != null
            ? String(s.ruleOverrides.halfDayThresholdMinutes)
            : "",
        cutoffTime: s.ruleOverrides?.cutoffTime || "",
        maxBreakMinutes:
          s.ruleOverrides?.maxBreakMinutes != null
            ? String(s.ruleOverrides.maxBreakMinutes)
            : "",
        overtimeThresholdMinutes:
          s.ruleOverrides?.overtimeThresholdMinutes != null
            ? String(s.ruleOverrides.overtimeThresholdMinutes)
            : "",
      },
      isDefault: s.isDefault ?? false,
    });
  };

  const addBreak = () => {
    setShiftForm((f) => ({
      ...f,
      breaks: [
        ...f.breaks,
        {
          category: "shift_break",
          payType: "unpaid",
          type: "intervals",
          durationMinutes: 30,
          intervals: [{ startTime: "13:00", endTime: "13:30" }],
        },
      ],
    }));
  };

  const updateBreak = (idx: number, patch: Partial<ShiftBreak>) => {
    setShiftForm((f) => {
      const next = [...f.breaks];
      next[idx] = { ...next[idx], ...patch };
      return { ...f, breaks: next };
    });
  };

  const addInterval = (breakIdx: number) => {
    setShiftForm((f) => {
      const next = [...f.breaks];
      const cur = next[breakIdx];
      next[breakIdx] = {
        ...cur,
        intervals: [...(cur.intervals || []), { startTime: "16:00", endTime: "16:15" }],
      };
      return { ...f, breaks: next };
    });
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !shiftForm.name.trim()) return;

    const toNumOrNull = (val: string) =>
      val.trim() === "" ? null : Number(val);

    const body: Partial<Shift> = {
      shiftType: shiftForm.shiftType,
      name: shiftForm.name.trim(),
      code: shiftForm.code.trim().toUpperCase() || "S",
      startTime: shiftForm.startTime,
      endTime: shiftForm.endTime,
      bufferMinutes: Number(shiftForm.bufferMinutes),
      targetWorkMinutes: Number(shiftForm.targetWorkMinutes),
      rotationConfig: { cycleDays: shiftForm.cycleDays, slots: shiftForm.slots },
      breaks: shiftForm.breaks,
      graceMinutes: Number(shiftForm.graceMinutes),
      halfDayMinutes: Number(shiftForm.halfDayMinutes),
      fullDayMinutes: Number(shiftForm.fullDayMinutes),
      weeklyOffDays: shiftForm.weeklyOffDays,
      ruleOverrides: {
        lateGraceMinutes: toNumOrNull(shiftForm.ruleOverrides.lateGraceMinutes),
        earlyOutGraceMinutes: toNumOrNull(shiftForm.ruleOverrides.earlyOutGraceMinutes),
        halfDayThresholdMinutes: toNumOrNull(shiftForm.ruleOverrides.halfDayThresholdMinutes),
        cutoffTime: shiftForm.ruleOverrides.cutoffTime.trim() || null,
        maxBreakMinutes: toNumOrNull(shiftForm.ruleOverrides.maxBreakMinutes),
        overtimeThresholdMinutes: toNumOrNull(shiftForm.ruleOverrides.overtimeThresholdMinutes),
      },
      isDefault: shiftForm.isDefault,
    };

    try {
      if (editingId) {
        await updateShift({ workspaceId, shiftId: editingId, body }).unwrap();
        toast.success(`Shift "${shiftForm.name}" updated`);
      } else {
        await createShift({ workspaceId, body }).unwrap();
        toast.success(`Shift "${shiftForm.name}" created`);
      }
      resetForm();
    } catch {
      toast.error(editingId ? "Failed to update shift" : "Failed to create shift");
    }
  };

  const handleBulkAssignWeek = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetShiftId = bulkRoster.shiftId || defaultShift?._id || shifts[0]?._id;
    if (!workspaceId || !targetShiftId) {
      toast.error("Create or select a shift first");
      return;
    }
    try {
      const res = await bulkAssign({
        workspaceId,
        body: {
          employeeIds: selectedRosterEmpIds.length > 0 ? selectedRosterEmpIds : undefined,
          startDate: bulkRoster.startDate,
          endDate: bulkRoster.endDate,
          shiftId: targetShiftId,
          weeklyOffDays: bulkRoster.weeklyOffDays,
        },
      }).unwrap();
      toast.success(
        `Roster applied for ${res.data.employeesCount} staff across ${res.data.daysCount} day(s)`
      );
      setShowBulkRoster(false);
    } catch {
      toast.error("Failed to bulk assign roster");
    }
  };

  const handleCopyPreviousWeek = async () => {
    if (!workspaceId) return;
    const prev = new Date(weekStart);
    prev.setDate(prev.getDate() - 7);
    try {
      const res = await copyWeek({
        workspaceId,
        body: { sourceStartDate: toIsoDate(prev), targetStartDate: weekStart },
      }).unwrap();
      toast.success(`Copied ${res.data.copiedEntries} roster entries from previous week`);
    } catch {
      toast.error("Failed to copy previous week");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Attendance</span>
          </Link>
          <h1 className="text-lg font-bold text-foreground">Shifts & Rosters</h1>
          <p className="text-xs text-muted">
            Configure Fixed, Rotational, and Open shifts with breaks, buffer minutes, and weekly
            rosters.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setTab("shifts")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              tab === "shifts"
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:text-foreground"
            }`}
          >
            Shifts ({shifts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("rosters")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              tab === "rosters"
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:text-foreground"
            }`}
          >
            Weekly Roster
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Shifts</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{shifts.length}</p>
          <p className="mt-1 text-[11px] text-muted">
            Fixed, rotational & open shift templates
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Default Shift</span>
            <CalendarRange className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 truncate text-base font-bold text-foreground">
            {defaultShift ? defaultShift.name : "Not set"}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {defaultShift ? `${defaultShift.startTime} – ${defaultShift.endTime}` : "—"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Roster Week</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-base font-bold text-foreground">
            {weekStart} → {weekEnd}
          </p>
          <p className="mt-1 text-[11px] text-muted">7-day planning window</p>
        </div>
      </div>

      {tab === "shifts" ? (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Shift Configuration Form */}
          <form
            onSubmit={handleSaveShift}
            className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5 lg:col-span-3"
          >
            <div className="flex items-start justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {editingId ? "Edit Shift Configuration" : "Shift Configuration"}
                </h2>
                <p className="text-[11px] text-muted">
                  Configure your shift here. Set names, start and end times, buffer minutes and
                  more.
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </button>
              )}
            </div>

            {/* Shift Type */}
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                Shift Type <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["fixed", "Fixed Shift"],
                    ["rotational", "Rotational Shift"],
                    ["open", "Open Shift"],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setShiftForm((f) => ({ ...f, shiftType: val }))}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      shiftForm.shiftType === val
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border bg-background text-muted hover:text-foreground"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Name & Shift Code */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Shift Name"
                  value={shiftForm.name}
                  onChange={(e) => setShiftForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Shift Code
                </label>
                <input
                  type="text"
                  placeholder="S"
                  value={shiftForm.code}
                  onChange={(e) =>
                    setShiftForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground uppercase"
                />
              </div>
            </div>

            {/* Shift Time by Shift Type */}
            {shiftForm.shiftType === "fixed" && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-foreground">Shift Time</div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      Start Time <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={shiftForm.startTime}
                      onChange={(e) =>
                        setShiftForm((f) => ({ ...f, startTime: e.target.value }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">
                      End Time <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={shiftForm.endTime}
                      onChange={(e) =>
                        setShiftForm((f) => ({ ...f, endTime: e.target.value }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                </div>
              </div>
            )}

            {shiftForm.shiftType === "rotational" && (
              <div className="space-y-3 rounded-xl border border-border bg-surface-muted/30 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground">
                    Rotation Slots (Cycle: {shiftForm.cycleDays} days)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setShiftForm((f) => ({
                        ...f,
                        slots: [
                          ...f.slots,
                          { label: `Slot ${f.slots.length + 1}`, startTime: "14:00", endTime: "22:00" },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Slot</span>
                  </button>
                </div>
                {shiftForm.slots.map((slot, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Slot label"
                      value={slot.label}
                      onChange={(e) => {
                        const next = [...shiftForm.slots];
                        next[idx] = { ...slot, label: e.target.value };
                        setShiftForm((f) => ({ ...f, slots: next }));
                      }}
                      className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="time"
                      value={slot.startTime}
                      onChange={(e) => {
                        const next = [...shiftForm.slots];
                        next[idx] = { ...slot, startTime: e.target.value };
                        setShiftForm((f) => ({ ...f, slots: next }));
                      }}
                      className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        value={slot.endTime}
                        onChange={(e) => {
                          const next = [...shiftForm.slots];
                          next[idx] = { ...slot, endTime: e.target.value };
                          setShiftForm((f) => ({ ...f, slots: next }));
                        }}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                      {shiftForm.slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setShiftForm((f) => ({
                              ...f,
                              slots: f.slots.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-muted hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {shiftForm.shiftType === "open" && (
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Target Daily Work Minutes
                </label>
                <input
                  type="number"
                  min={30}
                  value={shiftForm.targetWorkMinutes}
                  onChange={(e) =>
                    setShiftForm((f) => ({ ...f, targetWorkMinutes: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            )}

            {/* Live Summary Strip */}
            <div className="rounded-xl border border-border bg-surface-muted/50 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-muted">
                <span>Buffer: {shiftForm.bufferMinutes}m</span>
                <span>Break: {metrics.totalBreakMins}m</span>
                <span>Shift: {formatDuration(metrics.shiftDurationMins)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs">
                <span className="text-muted">
                  Max Break Minutes:{" "}
                  <strong className="text-foreground">{metrics.totalBreakMins} Mins</strong>
                </span>
                <span className="text-muted">
                  Net Payable Hours:{" "}
                  <strong className="text-primary">
                    {formatDuration(metrics.netPayableMins)}
                  </strong>
                </span>
              </div>
            </div>

            {/* Buffer Minutes */}
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Buffer minutes
              </label>
              <input
                type="number"
                min={0}
                value={shiftForm.bufferMinutes}
                onChange={(e) =>
                  setShiftForm((f) => ({ ...f, bufferMinutes: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>

            {/* More Settings */}
            <div className="rounded-xl border border-border">
              <button
                type="button"
                onClick={() => setShowMoreSettings((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-bold text-foreground cursor-pointer"
              >
                <span>More Settings</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    showMoreSettings ? "rotate-180" : ""
                  }`}
                />
              </button>
              {showMoreSettings && (
                <div className="border-t border-border p-4 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Grace (m)</label>
                      <input
                        type="number"
                        min={0}
                        value={shiftForm.graceMinutes}
                        onChange={(e) =>
                          setShiftForm((f) => ({ ...f, graceMinutes: Number(e.target.value) }))
                        }
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Half (m)</label>
                      <input
                        type="number"
                        min={0}
                        value={shiftForm.halfDayMinutes}
                        onChange={(e) =>
                          setShiftForm((f) => ({
                            ...f,
                            halfDayMinutes: Number(e.target.value),
                          }))
                        }
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Full (m)</label>
                      <input
                        type="number"
                        min={0}
                        value={shiftForm.fullDayMinutes}
                        onChange={(e) =>
                          setShiftForm((f) => ({
                            ...f,
                            fullDayMinutes: Number(e.target.value),
                          }))
                        }
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shiftForm.isDefault}
                      onChange={(e) =>
                        setShiftForm((f) => ({ ...f, isDefault: e.target.checked }))
                      }
                    />
                    <span>Set as workspace default shift</span>
                  </label>

                  <div className="border-t border-border pt-3 space-y-2.5">
                    <div>
                      <div className="text-[11px] font-bold text-foreground">
                        Punctuality, Cutoff & Break Overrides (Optional)
                      </div>
                      <div className="text-[10px] text-muted">
                        Leave blank to inherit from Workspace Automation Rules. Shift values take
                        priority when set.
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-1">
                          Late Grace (min)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Workspace default"
                          value={shiftForm.ruleOverrides.lateGraceMinutes}
                          onChange={(e) =>
                            setShiftForm((f) => ({
                              ...f,
                              ruleOverrides: {
                                ...f.ruleOverrides,
                                lateGraceMinutes: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-1">
                          Early Out Grace (min)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Workspace default"
                          value={shiftForm.ruleOverrides.earlyOutGraceMinutes}
                          onChange={(e) =>
                            setShiftForm((f) => ({
                              ...f,
                              ruleOverrides: {
                                ...f.ruleOverrides,
                                earlyOutGraceMinutes: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-1">
                          Half-Day Threshold (min)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Workspace default"
                          value={shiftForm.ruleOverrides.halfDayThresholdMinutes}
                          onChange={(e) =>
                            setShiftForm((f) => ({
                              ...f,
                              ruleOverrides: {
                                ...f.ruleOverrides,
                                halfDayThresholdMinutes: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-1">
                          Cutoff Time (HH:mm)
                        </label>
                        <input
                          type="time"
                          value={shiftForm.ruleOverrides.cutoffTime}
                          onChange={(e) =>
                            setShiftForm((f) => ({
                              ...f,
                              ruleOverrides: {
                                ...f.ruleOverrides,
                                cutoffTime: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-1">
                          Max Break (min)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Workspace default"
                          value={shiftForm.ruleOverrides.maxBreakMinutes}
                          onChange={(e) =>
                            setShiftForm((f) => ({
                              ...f,
                              ruleOverrides: {
                                ...f.ruleOverrides,
                                maxBreakMinutes: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-1">
                          OT Threshold (min)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Workspace default"
                          value={shiftForm.ruleOverrides.overtimeThresholdMinutes}
                          onChange={(e) =>
                            setShiftForm((f) => ({
                              ...f,
                              ruleOverrides: {
                                ...f.ruleOverrides,
                                overtimeThresholdMinutes: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Breaks Section */}
            <div className="space-y-3 rounded-xl border border-border p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coffee className="h-4 w-4 text-primary" />
                  <span className="text-xs font-bold text-foreground">Breaks</span>
                </div>
                <div className="flex items-center gap-3">
                  {shiftForm.breaks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShiftForm((f) => ({ ...f, breaks: [] }))}
                      className="text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addBreak}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Break</span>
                  </button>
                </div>
              </div>

              {shiftForm.breaks.length === 0 ? (
                <p className="text-[11px] text-muted">
                  No breaks configured. Click &ldquo;Add Break&rdquo; to define unpaid or paid
                  shift breaks.
                </p>
              ) : (
                <div className="space-y-3">
                  {shiftForm.breaks.map((brk, bIdx) => (
                    <div
                      key={bIdx}
                      className="rounded-xl border border-border bg-surface-muted/30 p-3 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-muted">
                          Break #{bIdx + 1} ({calcBreakMinutes(brk)} Mins)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setShiftForm((f) => ({
                              ...f,
                              breaks: f.breaks.filter((_, i) => i !== bIdx),
                            }))
                          }
                          className="text-muted hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <div>
                          <label className="block text-[10px] font-semibold text-muted mb-1">
                            Category *
                          </label>
                          <select
                            value={brk.category}
                            onChange={(e) =>
                              updateBreak(bIdx, {
                                category: e.target.value as ShiftBreak["category"],
                              })
                            }
                            className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                          >
                            <option value="shift_break">Shift Break</option>
                            <option value="lunch">Lunch</option>
                            <option value="tea">Tea</option>
                            <option value="personal">Personal</option>
                            <option value="other">Other</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-muted mb-1">
                            Pay Type *
                          </label>
                          <select
                            value={brk.payType}
                            onChange={(e) =>
                              updateBreak(bIdx, {
                                payType: e.target.value as ShiftBreak["payType"],
                              })
                            }
                            className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                          >
                            <option value="unpaid">Unpaid</option>
                            <option value="paid">Paid</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-muted mb-1">
                            Type *
                          </label>
                          <select
                            value={brk.type}
                            onChange={(e) =>
                              updateBreak(bIdx, {
                                type: e.target.value as ShiftBreak["type"],
                              })
                            }
                            className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                          >
                            <option value="intervals">Intervals</option>
                            <option value="duration">Duration</option>
                          </select>
                        </div>
                      </div>

                      {brk.type === "intervals" ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-muted">
                              Intervals
                            </span>
                            <button
                              type="button"
                              onClick={() => addInterval(bIdx)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Add Interval</span>
                            </button>
                          </div>
                          {(brk.intervals || []).map((iv, ivIdx) => (
                            <div key={ivIdx} className="flex items-center gap-2">
                              <input
                                type="time"
                                value={iv.startTime}
                                onChange={(e) => {
                                  const nextIv = [...(brk.intervals || [])];
                                  nextIv[ivIdx] = { ...iv, startTime: e.target.value };
                                  updateBreak(bIdx, { intervals: nextIv });
                                }}
                                className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
                              />
                              <span className="text-xs text-muted">to</span>
                              <input
                                type="time"
                                value={iv.endTime}
                                onChange={(e) => {
                                  const nextIv = [...(brk.intervals || [])];
                                  nextIv[ivIdx] = { ...iv, endTime: e.target.value };
                                  updateBreak(bIdx, { intervals: nextIv });
                                }}
                                className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-1">
                            Break Duration (Minutes)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={brk.durationMinutes ?? 30}
                            onChange={(e) =>
                              updateBreak(bIdx, { durationMinutes: Number(e.target.value) })
                            }
                            className="w-36 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={creatingShift || updatingShift}
              className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
            >
              {creatingShift || updatingShift
                ? "Saving..."
                : editingId
                ? "Save Shift Changes"
                : "Create Shift"}
            </button>
          </form>

          {/* Configured Shifts List */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2">
            <h2 className="text-sm font-bold text-foreground">Configured Shifts</h2>
            {shiftsLoading ? (
              <div className="text-xs text-muted">Loading shifts...</div>
            ) : shifts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
                No shifts configured yet.
              </div>
            ) : (
              <div className="space-y-3">
                {shifts.map((s) => {
                  const sBreaks = s.breaks ?? [];
                  const breakMins = sBreaks.reduce((sum, b) => sum + calcBreakMinutes(b), 0);
                  return (
                    <div
                      key={s._id}
                      className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-foreground">{s.name}</span>
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-muted">
                              {s.code || "S"}
                            </span>
                            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                              {s.shiftType || "fixed"}
                            </span>
                            {s.isDefault && (
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs font-semibold text-primary">
                            {s.shiftType === "open"
                              ? `Target: ${formatDuration(s.targetWorkMinutes ?? 480)}`
                              : `${s.startTime} – ${s.endTime}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditShift(s)}
                            className="text-muted hover:text-primary cursor-pointer"
                            title="Edit shift"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              workspaceId && deleteShift({ workspaceId, shiftId: s._id })
                            }
                            className="text-muted hover:text-rose-500 cursor-pointer"
                            title="Delete shift"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] text-muted">
                        <span>Buffer: {s.bufferMinutes ?? 0}m</span>
                        <span>•</span>
                        <span>
                          Breaks: {sBreaks.length} ({breakMins}m)
                        </span>
                        <span>•</span>
                        <span>Grace: {s.graceMinutes}m</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  placeholder="Search by name or staff ID"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  className="rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-xs text-foreground"
                />
              </div>
              <select
                value={rosterDept}
                onChange={(e) => setRosterDept(e.target.value)}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
              >
                <option value="all">All Departments</option>
                {authDepartments.map((d) => (
                  <option key={d._id} value={d.code}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2 py-1.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setWeekStart((w) => addDaysIso(w, -7))}
                  className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2">
                  {weekStart} – {weekEnd}
                </span>
                <button
                  type="button"
                  onClick={() => setWeekStart((w) => addDaysIso(w, 7))}
                  className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={copying}
                onClick={handleCopyPreviousWeek}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copying ? "Copying..." : "Copy Prev Week"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBulkRoster((b) => ({
                    ...b,
                    startDate: weekStart,
                    endDate: weekEnd,
                    shiftId: b.shiftId || defaultShift?._id || shifts[0]?._id || "",
                  }));
                  setShowBulkRoster((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>
                  Bulk Assign
                  {selectedRosterEmpIds.length > 0 ? ` (${selectedRosterEmpIds.length})` : ""}
                </span>
              </button>
            </div>
          </div>

          {showBulkRoster && (
            <form
              onSubmit={handleBulkAssignWeek}
              className="rounded-2xl border border-primary/30 bg-card p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">
                  Bulk Assign Roster{" "}
                  {selectedRosterEmpIds.length > 0
                    ? `(${selectedRosterEmpIds.length} selected staff)`
                    : "(All matching staff)"}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowBulkRoster(false)}
                  className="text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Start Date</label>
                  <input
                    type="date"
                    value={bulkRoster.startDate}
                    onChange={(e) =>
                      setBulkRoster((b) => ({ ...b, startDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">End Date</label>
                  <input
                    type="date"
                    value={bulkRoster.endDate}
                    onChange={(e) => setBulkRoster((b) => ({ ...b, endDate: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Shift</label>
                  <select
                    value={bulkRoster.shiftId}
                    onChange={(e) => setBulkRoster((b) => ({ ...b, shiftId: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  >
                    {shifts.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.startTime}–{s.endTime})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <EmployeeMultiSelect
                employees={rosterRows.map((r) => r.employee)}
                selectedIds={selectedRosterEmpIds}
                onChange={setSelectedRosterEmpIds}
              />
              <div>
                <label className="block text-[11px] font-semibold mb-1.5">Weekly Off Days</label>
                <div className="flex flex-wrap gap-2">
                  {WEEK_DAYS.map((wd) => {
                    const checked = bulkRoster.weeklyOffDays.includes(wd.idx);
                    return (
                      <label
                        key={wd.idx}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          checked
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background text-muted"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setBulkRoster((b) => ({
                              ...b,
                              weeklyOffDays: checked
                                ? b.weeklyOffDays.filter((x) => x !== wd.idx)
                                : [...b.weeklyOffDays, wd.idx],
                            }))
                          }
                        />
                        <span>{wd.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={bulkSaving}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {bulkSaving ? "Applying..." : "Apply Roster"}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
            {rosterLoading ? (
              <div className="p-8 text-center text-xs text-muted">Loading roster...</div>
            ) : rosterRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">
                No active employees found to plan rosters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted/70 text-[11px] font-bold uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2.5 w-8">
                        <input
                          type="checkbox"
                          checked={
                            rosterRows.length > 0 &&
                            selectedRosterEmpIds.length === rosterRows.length
                          }
                          onChange={(e) =>
                            setSelectedRosterEmpIds(
                              e.target.checked ? rosterRows.map((r) => r.employee._id) : []
                            )
                          }
                        />
                      </th>
                      <th className="px-3 py-2.5">Employee</th>
                      {rosterDates.map((d) => (
                        <th key={d} className="px-2 py-2.5 text-center">
                          <div>{new Date(d).toLocaleDateString("en", { weekday: "short" })}</div>
                          <div className="text-[10px] font-normal">{d.slice(5)}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rosterRows.map(({ employee, days }) => {
                      const checked = selectedRosterEmpIds.includes(employee._id);
                      return (
                        <tr key={employee._id} className="hover:bg-surface-muted/30">
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedRosterEmpIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== employee._id)
                                    : [...prev, employee._id]
                                )
                              }
                            />
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-foreground whitespace-nowrap">
                            <div>
                              {employee.firstName} {employee.lastName}
                            </div>
                            <div className="text-[10px] text-muted">{employee.employeeCode}</div>
                          </td>
                          {rosterDates.map((d) => {
                            const cell = days[d];
                            const dayType: RosterDayType = cell?.dayType || "working";

                            if (dayType === "on_leave") {
                              return (
                                <td key={d} className="px-1.5 py-2 text-center">
                                  <div
                                    title={cell?.leaveName || "Approved Leave"}
                                    className="w-full min-w-[96px] rounded-lg border border-blue-500/30 bg-blue-500/15 px-2 py-1 text-[10px] font-bold text-blue-500"
                                  >
                                    {cell?.leaveCode ? `Leave (${cell.leaveCode})` : "On Leave"}
                                  </div>
                                </td>
                              );
                            }

                            const currentShiftId =
                              typeof cell?.shiftId === "object" && cell.shiftId
                                ? cell.shiftId._id
                                : typeof cell?.shiftId === "string"
                                ? cell.shiftId
                                : defaultShift?._id || "";
                            const selectVal =
                              dayType === "week_off"
                                ? "__WEEK_OFF__"
                                : dayType === "holiday"
                                ? "__HOLIDAY__"
                                : currentShiftId;

                            return (
                              <td key={d} className="px-1.5 py-2 text-center">
                                <select
                                  value={selectVal}
                                  title={
                                    dayType === "holiday"
                                      ? cell?.holidayName || "Holiday"
                                      : cell?.autoSource === "weekly_policy"
                                      ? "Weekly Holiday Policy"
                                      : ""
                                  }
                                  onChange={async (e) => {
                                    if (!workspaceId) return;
                                    const v = e.target.value;
                                    const nextType: RosterDayType =
                                      v === "__WEEK_OFF__"
                                        ? "week_off"
                                        : v === "__HOLIDAY__"
                                        ? "holiday"
                                        : "working";
                                    await assignCell({
                                      workspaceId,
                                      body: {
                                        employeeId: employee._id,
                                        date: d,
                                        dayType: nextType,
                                        shiftId: nextType === "working" ? v || null : null,
                                      },
                                    }).unwrap();
                                    toast.success("Roster updated");
                                  }}
                                  className={`w-full min-w-[96px] rounded-lg border px-1.5 py-1 text-[10px] font-semibold cursor-pointer ${
                                    dayType === "holiday"
                                      ? "border-amber-500/30 bg-amber-500/10 text-amber-500"
                                      : dayType === "week_off"
                                      ? "border-border bg-surface-muted text-muted"
                                      : "border-primary/30 bg-primary/10 text-primary"
                                  }`}
                                >
                                  {shifts.map((s) => (
                                    <option key={s._id} value={s._id}>
                                      {s.name}
                                    </option>
                                  ))}
                                  <option value="__WEEK_OFF__">Week Off</option>
                                  <option value="__HOLIDAY__">
                                    {cell?.holidayName ? `Holiday (${cell.holidayName})` : "Holiday"}
                                  </option>
                                </select>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
