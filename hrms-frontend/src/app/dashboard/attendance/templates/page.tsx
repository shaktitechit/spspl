"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRightLeft,
  Camera,
  Edit3,
  Layers,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { EmployeeMultiSelect } from "@/components/hrms/EmployeeMultiSelect";
import { ShiftAttendanceTemplateModal } from "@/components/hrms/ShiftAttendanceTemplateModal";
import {
  useAssignTemplateToEmployeesMutation,
  useGetAttendanceSettingsQuery,
  useGetShiftsQuery,
  useUnassignTemplateFromEmployeesMutation,
  useUpdateAttendanceSettingsMutation,
} from "@/store/api/attendanceApiSlice";
import { useGetEmployeesQuery } from "@/store/api/employeeApiSlice";
import type { AttendanceTemplate, Employee } from "@/types/hrms";

const INITIAL_TEMPLATE: AttendanceTemplate = {
  name: "",
  code: "",
  mode: "web",
  enforceGeofence: false,
  geofenceIds: [],
  requireSelfieOnCheckIn: false,
  requireSelfieOnCheckOut: false,
  allowHolidayPunch: false,
  allowWeekOffPunch: false,
  allowWebPunch: true,
  allowMobilePunch: true,
  defaultShiftId: null,
  weeklyOffTemplateId: "",
  requireSelfie: false,
  isDefault: false,
  isActive: true,
};

export default function AttendanceTemplatesPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: settingsRes, isLoading } = useGetAttendanceSettingsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const { data: shiftsRes } = useGetShiftsQuery(workspaceId || "", { skip: !workspaceId });
  const { data: empRes } = useGetEmployeesQuery(
    { workspaceId: workspaceId || "" },
    { skip: !workspaceId }
  );

  const [updateSettings, { isLoading: saving }] = useUpdateAttendanceSettingsMutation();
  const [assignTemplate, { isLoading: assigning }] = useAssignTemplateToEmployeesMutation();
  const [unassignTemplate] = useUnassignTemplateFromEmployeesMutation();

  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [form, setForm] = useState<AttendanceTemplate>(INITIAL_TEMPLATE);
  const [assigningTemplate, setAssigningTemplate] = useState<AttendanceTemplate | null>(null);
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [shiftingState, setShiftingState] = useState<{
    employees: Employee[];
    currentTemplateId?: string | null;
  } | null>(null);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const settings = settingsRes?.data.settings;
  const templates = settings?.attendanceTemplates ?? [];
  const geofences = settings?.geofences ?? [];
  const weeklyOffTemplates = settings?.weeklyOffTemplates ?? [];
  const shifts = shiftsRes?.data ?? [];
  const employees = empRes?.data ?? [];

  const resetForm = () => {
    setEditingIdx(null);
    setForm(INITIAL_TEMPLATE);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !form.name.trim() || !form.code.trim()) return;

    const baseList = form.isDefault
      ? templates.map((t) => ({ ...t, isDefault: false }))
      : [...templates];

    const payload: AttendanceTemplate = {
      ...form,
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      requireSelfie: Boolean(form.requireSelfieOnCheckIn || form.requireSelfieOnCheckOut),
    };

    const nextTemplates =
      editingIdx !== null
        ? baseList.map((t, i) => (i === editingIdx ? { ...t, ...payload } : t))
        : [...baseList, payload];

    try {
      await updateSettings({
        workspaceId,
        body: { attendanceTemplates: nextTemplates },
      }).unwrap();
      toast.success(editingIdx !== null ? "Template updated" : "Attendance template created");
      resetForm();
    } catch {
      toast.error("Failed to save attendance template");
    }
  };

  const handleDeleteTemplate = async (idx: number) => {
    if (!workspaceId) return;
    try {
      const next = templates.filter((_, i) => i !== idx);
      await updateSettings({ workspaceId, body: { attendanceTemplates: next } }).unwrap();
      if (editingIdx === idx) resetForm();
      toast.success("Template deleted");
    } catch {
      toast.error("Failed to delete template");
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !assigningTemplate?._id || selectedEmpIds.length === 0) {
      toast.error("Select at least one employee");
      return;
    }
    try {
      const res = await assignTemplate({
        workspaceId,
        templateId: assigningTemplate._id,
        employeeIds: selectedEmpIds,
      }).unwrap();
      toast.success(
        `Assigned "${assigningTemplate.name}" to ${res.data.updatedCount} employee(s)`
      );
      setAssigningTemplate(null);
      setSelectedEmpIds([]);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to assign template";
      toast.error(msg);
    }
  };

  const handleUnassign = async (templateId: string, emp: Employee) => {
    if (!workspaceId) return;
    try {
      await unassignTemplate({
        workspaceId,
        templateId,
        employeeIds: [emp._id],
      }).unwrap();
      toast.success(`Unassigned ${emp.firstName} ${emp.lastName}`);
    } catch {
      toast.error("Failed to unassign employee");
    }
  };

  const toggleGeofenceId = (id: string) => {
    setForm((f) => {
      const cur = f.geofenceIds || [];
      return {
        ...f,
        geofenceIds: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
      };
    });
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
        <h1 className="text-lg font-bold text-foreground">Attendance Templates</h1>
        <p className="text-xs text-muted">
          Create per-group attendance templates (custom geofences, check-in/out selfies, shift &amp;
          holiday rules) and assign them to employees.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Total Templates</span>
            <Layers className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{templates.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Geofence-Enabled</span>
            <MapPin className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {templates.filter((t) => t.enforceGeofence || t.mode === "geofence").length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Selfie-Required</span>
            <Camera className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {
              templates.filter(
                (t) => t.requireSelfieOnCheckIn || t.requireSelfieOnCheckOut || t.requireSelfie
              ).length
            }
          </p>
        </div>
      </div>

      {/* Assign to Employees Modal/Panel */}
      {assigningTemplate && (() => {
        const validTemplateIds = new Set(templates.map((t) => t._id).filter(Boolean));
        const unassignedEmployees = employees.filter(
          (e) => !e.attendanceTemplateId || !validTemplateIds.has(e.attendanceTemplateId)
        );
        const alreadyAssignedCount = employees.length - unassignedEmployees.length;
        return (
          <form
            onSubmit={handleAssignSubmit}
            className="rounded-2xl border border-primary/40 bg-card p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Assign &ldquo;{assigningTemplate.name}&rdquo; to Unassigned Employees
                </h2>
                <p className="text-[11px] text-muted">
                  Each employee can belong to only one attendance template at a time.
                  {alreadyAssignedCount > 0 &&
                    ` (${alreadyAssignedCount} employee(s) already assigned to other templates — use Shift on their template card to move them.)`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssigningTemplate(null)}
                className="text-xs text-muted hover:text-foreground cursor-pointer"
              >
                Close
              </button>
            </div>
            {unassignedEmployees.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">
                All employees are already assigned to an attendance template. Use{" "}
                <strong className="text-foreground">Shift</strong> on a template card to move
                employees here.
              </div>
            ) : (
              <EmployeeMultiSelect
                employees={unassignedEmployees}
                selectedIds={selectedEmpIds}
                onChange={setSelectedEmpIds}
              />
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={assigning || unassignedEmployees.length === 0}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
              >
                {assigning ? "Assigning..." : "Apply Template to Selected"}
              </button>
            </div>
          </form>
        );
      })()}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Builder Form */}
        <form
          onSubmit={handleSaveTemplate}
          className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold text-foreground">
                {editingIdx !== null ? "Edit Attendance Template" : "New Attendance Template"}
              </h2>
            </div>
            {editingIdx !== null && (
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Template Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Field Sales"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Code *</label>
              <input
                type="text"
                required
                placeholder="FIELD-1"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Attendance Mode</label>
              <select
                value={form.mode}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    mode: e.target.value as AttendanceTemplate["mode"],
                    enforceGeofence:
                      e.target.value === "geofence" ? true : f.enforceGeofence,
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              >
                <option value="web">Web / Mobile</option>
                <option value="geofence">Geofenced</option>
                <option value="manual">Manual Only</option>
                <option value="biometric">Biometric</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Shift</label>
              <select
                value={form.defaultShiftId || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultShiftId: e.target.value || null }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              >
                <option value="">Workspace Default</option>
                {shifts.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.startTime}–{s.endTime})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {weeklyOffTemplates.length > 0 && (
            <div>
              <label className="block text-xs font-semibold mb-1">Weekly Off Policy</label>
              <select
                value={form.weeklyOffTemplateId || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, weeklyOffTemplateId: e.target.value }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              >
                <option value="">Workspace Default</option>
                {weeklyOffTemplates.map((w, i) => (
                  <option key={w._id || i} value={w._id || ""}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Geofence Rules */}
          <div className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-2.5 text-xs">
            <label className="flex items-center justify-between font-bold cursor-pointer">
              <span>Enforce Geofence</span>
              <input
                type="checkbox"
                checked={Boolean(form.enforceGeofence)}
                onChange={(e) => setForm((f) => ({ ...f, enforceGeofence: e.target.checked }))}
              />
            </label>
            {form.enforceGeofence && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] text-muted">
                  Allowed Geofence Zones (leave unchecked to allow any active zone):
                </div>
                {geofences.length === 0 ? (
                  <Link
                    href="/dashboard/attendance/geofence"
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    + Add geofence zones first
                  </Link>
                ) : (
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {geofences.map((z, i) => {
                      const zid = z._id || String(i);
                      return (
                        <label key={zid} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={(form.geofenceIds || []).includes(zid)}
                            onChange={() => toggleGeofenceId(zid)}
                          />
                          <span>
                            {z.name} ({z.radiusMeters}m)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Selfie & Punch Rules */}
          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Require Selfie at Check-In</span>
              <input
                type="checkbox"
                checked={Boolean(form.requireSelfieOnCheckIn)}
                onChange={(e) =>
                  setForm((f) => ({ ...f, requireSelfieOnCheckIn: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Require Selfie at Check-Out</span>
              <input
                type="checkbox"
                checked={Boolean(form.requireSelfieOnCheckOut)}
                onChange={(e) =>
                  setForm((f) => ({ ...f, requireSelfieOnCheckOut: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Allow Punch on Holidays</span>
              <input
                type="checkbox"
                checked={form.allowHolidayPunch}
                onChange={(e) =>
                  setForm((f) => ({ ...f, allowHolidayPunch: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Allow Punch on Weekly Offs</span>
              <input
                type="checkbox"
                checked={form.allowWeekOffPunch}
                onChange={(e) =>
                  setForm((f) => ({ ...f, allowWeekOffPunch: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Set as Workspace Default Template</span>
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? "Saving..."
              : editingIdx !== null
              ? "Save Template Changes"
              : "Create Template"}
          </button>
        </form>

        {/* Templates List */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-3">
          <h2 className="text-sm font-bold text-foreground">
            Configured Templates ({templates.length})
          </h2>
          {isLoading ? (
            <div className="text-xs text-muted">Loading templates...</div>
          ) : (
            <div className="space-y-3">
              {templates.map((t, idx) => {
                const assignedEmployees = employees.filter(
                  (e) => e.attendanceTemplateId === t._id
                );
                const assignedCount = assignedEmployees.length;
                return (
                  <div
                    key={t._id || idx}
                    className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-foreground">{t.name}</span>
                          <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-primary">
                            {t.code}
                          </span>
                          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                            {t.mode}
                          </span>
                          {t.isDefault && (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-muted">
                          <span>
                            Geofence:{" "}
                            <strong className="text-foreground">
                              {t.enforceGeofence || t.mode === "geofence" ? "On" : "Off"}
                            </strong>
                          </span>
                          <span>•</span>
                          <span>
                            Selfie In/Out:{" "}
                            <strong className="text-foreground">
                              {t.requireSelfieOnCheckIn || t.requireSelfie ? "Yes" : "No"} /{" "}
                              {t.requireSelfieOnCheckOut ? "Yes" : "No"}
                            </strong>
                          </span>
                          <span>•</span>
                          <span>
                            Assigned: <strong className="text-foreground">{assignedCount}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {t._id && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssigningTemplate(t);
                              setSelectedEmpIds([]);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition cursor-pointer"
                          >
                            <Users className="h-3 w-3" />
                            <span>Assign</span>
                          </button>
                        )}
                        {t._id && assignedCount > 0 && templates.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setShiftingState({
                                employees: assignedEmployees,
                                currentTemplateId: t._id,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                            title="Shift all assigned employees to another template"
                          >
                            <ArrowRightLeft className="h-3 w-3" />
                            <span>Shift</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIdx(idx);
                            setForm({ ...INITIAL_TEMPLATE, ...t });
                          }}
                          className="text-muted hover:text-primary cursor-pointer"
                          title="Edit template"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTemplate(idx)}
                          className="text-muted hover:text-rose-500 cursor-pointer"
                          title="Delete template"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {t._id && assignedEmployees.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border/60">
                        {assignedEmployees.map((emp) => (
                          <span
                            key={emp._id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1 text-[11px] text-foreground"
                          >
                            <span>
                              {emp.firstName} {emp.lastName}
                            </span>
                            {templates.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShiftingState({
                                    employees: [emp],
                                    currentTemplateId: t._id,
                                  })
                                }
                                className="text-muted hover:text-primary cursor-pointer"
                                title="Shift to another template"
                              >
                                <ArrowRightLeft className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleUnassign(t._id!, emp)}
                              className="text-muted hover:text-rose-500 cursor-pointer"
                              title="Unassign from template"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {workspaceId && shiftingState && (
        <ShiftAttendanceTemplateModal
          workspaceId={workspaceId}
          employees={shiftingState.employees}
          templates={templates}
          currentTemplateId={shiftingState.currentTemplateId}
          onClose={() => setShiftingState(null)}
        />
      )}
    </div>
  );
}
