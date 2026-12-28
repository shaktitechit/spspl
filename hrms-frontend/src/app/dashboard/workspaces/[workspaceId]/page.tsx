"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  Clock,
  Edit3,
  FileCheck2,
  Globe,
  MapPin,
  Save,
  Shield,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  useGetWorkspaceMembersQuery,
  useGetWorkspaceQuery,
  useGetWorkspaceSummaryQuery,
  useRemoveWorkspaceMemberMutation,
  useUpdateWorkspaceMutation,
  useUpsertWorkspaceMemberMutation,
} from "@/store/api/workspaceApiSlice";
import { useGetAuthUsersQuery } from "@/store/api/directoryApiSlice";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import type { WorkspaceMember } from "@/types/hrms";

const WEEK_DAYS = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

export default function WorkspaceDetailsPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params?.workspaceId || "";

  const { workspaceId: activeWorkspaceId, selectWorkspace } = useActiveWorkspace();
  const isActive = activeWorkspaceId === workspaceId;

  const {
    data: wsRes,
    isLoading: wsLoading,
    isError: wsError,
  } = useGetWorkspaceQuery(workspaceId, { skip: !workspaceId });
  const { data: summaryRes, isLoading: summaryLoading } = useGetWorkspaceSummaryQuery(
    workspaceId,
    { skip: !workspaceId }
  );
  const { data: membersRes, isLoading: membersLoading } = useGetWorkspaceMembersQuery(
    workspaceId,
    { skip: !workspaceId }
  );
  const { data: authUsersRes } = useGetAuthUsersQuery();

  const [updateWorkspace, { isLoading: saving }] = useUpdateWorkspaceMutation();
  const [upsertMember, { isLoading: addingMember }] = useUpsertWorkspaceMemberMutation();
  const [removeMember] = useRemoveWorkspaceMemberMutation();

  const workspace = wsRes?.data;
  const summary = summaryRes?.data;
  const members = membersRes?.data ?? [];
  const authUsers = authUsersRes?.data ?? [];

  const [editing, setEditing] = useState(false);
  const [selectedAuthUserId, setSelectedAuthUserId] = useState("");
  const [memberRole, setMemberRole] = useState<WorkspaceMember["role"]>("admin");

  const [form, setForm] = useState({
    name: "",
    location: "",
    description: "",
    currency: "INR",
    timezone: "Asia/Kolkata",
    workingDays: [1, 2, 3, 4, 5, 6] as number[],
    defaultShiftStart: "09:30",
    defaultShiftEnd: "18:30",
    graceMinutes: 15,
    halfDayMinutes: 240,
    fullDayMinutes: 480,
    payrollCycleDay: 1,
  });

  useEffect(() => {
    if (workspace) {
      setForm({
        name: workspace.name || "",
        location: workspace.location || "",
        description: workspace.description || "",
        currency: workspace.currency || "INR",
        timezone: workspace.timezone || "Asia/Kolkata",
        workingDays: workspace.settings?.workingDays ?? [1, 2, 3, 4, 5, 6],
        defaultShiftStart: workspace.settings?.defaultShiftStart || "09:30",
        defaultShiftEnd: workspace.settings?.defaultShiftEnd || "18:30",
        graceMinutes: workspace.settings?.graceMinutes ?? 15,
        halfDayMinutes: workspace.settings?.halfDayMinutes ?? 240,
        fullDayMinutes: workspace.settings?.fullDayMinutes ?? 480,
        payrollCycleDay: workspace.settings?.payrollCycleDay ?? 1,
      });
    }
  }, [workspace]);

  const toggleWorkingDay = (day: number) => {
    setForm((prev) => {
      const exists = prev.workingDays.includes(day);
      const next = exists
        ? prev.workingDays.filter((d) => d !== day)
        : [...prev.workingDays, day].sort((a, b) => a - b);
      return { ...prev, workingDays: next };
    });
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    if (!form.name.trim()) {
      toast.error("Workspace name is required");
      return;
    }
    try {
      await updateWorkspace({
        workspaceId: workspace._id,
        body: {
          name: form.name.trim(),
          location: form.location.trim(),
          description: form.description.trim(),
          currency: form.currency.trim().toUpperCase(),
          timezone: form.timezone.trim(),
          settings: {
            workingDays: form.workingDays,
            defaultShiftStart: form.defaultShiftStart,
            defaultShiftEnd: form.defaultShiftEnd,
            graceMinutes: Number(form.graceMinutes),
            halfDayMinutes: Number(form.halfDayMinutes),
            fullDayMinutes: Number(form.fullDayMinutes),
            payrollCycleDay: Number(form.payrollCycleDay),
          },
        },
      }).unwrap();
      toast.success("Workspace details updated");
      setEditing(false);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to update workspace details";
      toast.error(msg);
    }
  };

  const handleToggleArchive = async () => {
    if (!workspace) return;
    const nextStatus = workspace.status === "active" ? "archived" : "active";
    try {
      await updateWorkspace({
        workspaceId: workspace._id,
        body: { status: nextStatus },
      }).unwrap();
      toast.success(nextStatus === "archived" ? "Workspace archived" : "Workspace restored");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to update status";
      toast.error(msg);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !selectedAuthUserId) return;
    const authUser = authUsers.find((u) => u._id === selectedAuthUserId);
    if (!authUser) return;
    try {
      await upsertMember({
        workspaceId: workspace._id,
        body: {
          userId: authUser._id,
          name: authUser.name,
          email: authUser.email,
          role: memberRole,
        },
      }).unwrap();
      toast.success(`Added ${authUser.name} as ${memberRole}`);
      setSelectedAuthUserId("");
    } catch {
      toast.error("Failed to add workspace member");
    }
  };

  const handleRemoveMember = async (member: WorkspaceMember) => {
    if (!workspace) return;
    try {
      await removeMember({ workspaceId: workspace._id, memberId: member._id }).unwrap();
      toast.success(`Removed ${member.name || member.email}`);
    } catch {
      toast.error("Failed to remove workspace member");
    }
  };

  if (wsLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-card border border-border" />
        <div className="h-32 animate-pulse rounded-2xl bg-card border border-border" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-card border border-border" />
          ))}
        </div>
      </div>
    );
  }

  if (wsError || !workspace) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <Building2 className="mx-auto h-10 w-10 text-muted" />
        <h2 className="mt-3 text-base font-bold text-foreground">Workspace not found</h2>
        <p className="mt-1 text-xs text-muted">
          This workspace may have been removed or you do not have access to view it.
        </p>
        <Link
          href="/dashboard/workspaces"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Workspaces</span>
        </Link>
      </div>
    );
  }

  const workingDaysSet = new Set(workspace.settings?.workingDays ?? [1, 2, 3, 4, 5, 6]);

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/dashboard/workspaces"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-foreground transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Workspaces</span>
        </Link>
      </div>

      {/* Header Card */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 border border-primary/20 text-primary">
              <Building2 className="h-7 w-7" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-foreground truncate">{workspace.name}</h1>
                <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-bold text-muted">
                  {workspace.code}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    workspace.status === "active"
                      ? "bg-emerald-500/15 text-emerald-500"
                      : "bg-amber-500/15 text-amber-500"
                  }`}
                >
                  {workspace.status}
                </span>
                {isActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-[10px] font-bold text-primary">
                    <Check className="h-3 w-3" />
                    Active Workspace
                  </span>
                )}
              </div>

              {workspace.description && (
                <p className="text-xs text-muted max-w-2xl">{workspace.description}</p>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted">
                {workspace.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-primary" />
                    {workspace.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5 text-primary" />
                  {workspace.timezone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wallet className="h-3.5 w-3.5 text-primary" />
                  {workspace.currency}
                </span>
                {workspace.createdAt && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    Created {new Date(workspace.createdAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {workspace.status === "active" && !isActive && (
              <button
                type="button"
                onClick={() => {
                  selectWorkspace(workspace._id);
                  toast.success(`Switched active workspace to ${workspace.name}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Switch to Workspace</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
            >
              {editing ? (
                <>
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel Edit</span>
                </>
              ) : (
                <>
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Details</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleArchive}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>{workspace.status === "active" ? "Archive" : "Restore"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Edit Form */}
      {editing && (
        <form
          onSubmit={handleSaveDetails}
          className="rounded-2xl border border-primary/30 bg-card p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">Edit Workspace Details & Rules</h2>
              <p className="text-xs text-muted">
                Update general metadata, working days, shift timings, and payroll cycle.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Workspace Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Currency</label>
              <input
                type="text"
                value={form.currency}
                onChange={(e) =>
                  setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Timezone</label>
              <input
                type="text"
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-foreground mb-1">
                Description
              </label>
              <input
                type="text"
                placeholder="Optional workspace notes"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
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
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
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
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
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
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Half Day (Minutes)
              </label>
              <input
                type="number"
                min={0}
                value={form.halfDayMinutes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, halfDayMinutes: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Full Day (Minutes)
              </label>
              <input
                type="number"
                min={0}
                value={form.fullDayMinutes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fullDayMinutes: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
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
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-2">Working Days</label>
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS.map((day) => {
                const selected = form.workingDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleWorkingDay(day.value)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                      selected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted border-border hover:text-foreground"
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      )}

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Active Employees</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-3 text-2xl font-bold text-foreground">
            {summaryLoading ? "…" : summary?.activeEmployees ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {summaryLoading ? "…" : `${summary?.totalEmployees ?? 0} total`}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Departments</span>
            <Building2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-3 text-2xl font-bold text-foreground">
            {summaryLoading ? "…" : summary?.departmentCount ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-muted">Active departments</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Present Today</span>
            <FileCheck2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-3 text-2xl font-bold text-foreground">
            {summaryLoading ? "…" : summary?.attendanceToday.presentCount ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {summaryLoading ? "…" : `${summary?.attendanceToday.marked ?? 0} marked`}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Pending Leaves</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-3 text-2xl font-bold text-foreground">
            {summaryLoading ? "…" : summary?.pendingLeaves ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-muted">Awaiting approval</p>
        </div>
      </div>

      {/* Today's Attendance Breakdown */}
      {summary && (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
            <CalendarClock className="h-4 w-4 text-primary" />
            <span>Today&apos;s Attendance Breakdown ({summary.date})</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: "Present", value: summary.attendanceToday.present },
              { label: "Late", value: summary.attendanceToday.late },
              { label: "Half Day", value: summary.attendanceToday.half_day },
              { label: "On Leave", value: summary.attendanceToday.on_leave },
              { label: "Absent", value: summary.attendanceToday.absent },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-border bg-surface-muted/50 p-3"
              >
                <div className="text-[11px] font-medium text-muted">{item.label}</div>
                <div className="mt-1 text-lg font-bold text-foreground">{item.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Configuration & Members Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Shift & Payroll Rules */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold text-foreground">Shift & Payroll Configuration</h2>
            </div>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-surface-muted/50 p-3">
              <div className="text-[11px] text-muted">Default Shift</div>
              <div className="mt-1 font-bold text-foreground">
                {workspace.settings?.defaultShiftStart || "09:30"} –{" "}
                {workspace.settings?.defaultShiftEnd || "18:30"}
              </div>
            </div>
            <div className="rounded-xl bg-surface-muted/50 p-3">
              <div className="text-[11px] text-muted">Grace Period</div>
              <div className="mt-1 font-bold text-foreground">
                {workspace.settings?.graceMinutes ?? 15} mins
              </div>
            </div>
            <div className="rounded-xl bg-surface-muted/50 p-3">
              <div className="text-[11px] text-muted">Half Day / Full Day</div>
              <div className="mt-1 font-bold text-foreground">
                {workspace.settings?.halfDayMinutes ?? 240}m /{" "}
                {workspace.settings?.fullDayMinutes ?? 480}m
              </div>
            </div>
            <div className="rounded-xl bg-surface-muted/50 p-3">
              <div className="text-[11px] text-muted">Payroll Cycle Day</div>
              <div className="mt-1 font-bold text-foreground">
                Day {workspace.settings?.payrollCycleDay ?? 1} of month
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-muted mb-2">Working Days</div>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((d) => {
                const active = workingDaysSet.has(d.value);
                return (
                  <span
                    key={d.value}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      active
                        ? "bg-primary/15 text-primary border border-primary/25"
                        : "bg-surface-muted text-muted border border-transparent opacity-60"
                    }`}
                  >
                    {d.label}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="border-t border-border pt-4 flex flex-wrap gap-2">
            <Link
              href="/dashboard/employees"
              onClick={() => !isActive && selectWorkspace(workspace._id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-surface-muted px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-primary/15 hover:text-primary transition"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Employees</span>
            </Link>
            <Link
              href="/dashboard/attendance"
              onClick={() => !isActive && selectWorkspace(workspace._id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-surface-muted px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-primary/15 hover:text-primary transition"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>Attendance</span>
            </Link>
            <Link
              href="/dashboard/payroll"
              onClick={() => !isActive && selectWorkspace(workspace._id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-surface-muted px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-primary/15 hover:text-primary transition"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Payroll</span>
            </Link>
          </div>
        </div>

        {/* Workspace Members */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Workspace Members ({members.length})
              </h2>
              <p className="text-[11px] text-muted">
                Auth Service users with access to this workspace.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddMember} className="flex flex-wrap items-center gap-2">
            <select
              required
              value={selectedAuthUserId}
              onChange={(e) => setSelectedAuthUserId(e.target.value)}
              className="flex-1 min-w-[180px] rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            >
              <option value="">Select user to add...</option>
              {authUsers.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
            <select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value as WorkspaceMember["role"])}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            >
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="hr_manager">HR Manager</option>
              <option value="viewer">Viewer</option>
            </select>
            <button
              type="submit"
              disabled={addingMember}
              className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {addingMember ? "Adding..." : "Add"}
            </button>
          </form>

          <div className="divide-y divide-border rounded-xl border border-border max-h-72 overflow-y-auto">
            {membersLoading ? (
              <div className="p-4 text-center text-xs text-muted">Loading members...</div>
            ) : members.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted">No members assigned yet.</div>
            ) : (
              members.map((m) => (
                <div
                  key={m._id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-foreground">
                      {m.name || m.userId}
                    </div>
                    <div className="truncate text-[11px] text-muted">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                      {m.role}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m)}
                      className="text-muted hover:text-rose-500 cursor-pointer"
                      title="Remove member"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
