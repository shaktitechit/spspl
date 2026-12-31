"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layers, X } from "lucide-react";
import { toast } from "sonner";
import { useUpdateAttendanceSettingsMutation } from "@/store/api/attendanceApiSlice";
import type { AttendanceTemplate, GeofenceZone } from "@/types/hrms";

interface AttendanceTemplateModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  templates: AttendanceTemplate[];
  geofences: GeofenceZone[];
  editingIndex: number | null;
}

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

export function AttendanceTemplateModal({
  open,
  onClose,
  workspaceId,
  templates,
  geofences,
  editingIndex,
}: AttendanceTemplateModalProps) {
  const [updateSettings, { isLoading: saving }] = useUpdateAttendanceSettingsMutation();
  const [form, setForm] = useState<AttendanceTemplate>(INITIAL_TEMPLATE);

  useEffect(() => {
    if (!open) return;
    if (editingIndex !== null && templates[editingIndex]) {
      setForm({ ...INITIAL_TEMPLATE, ...templates[editingIndex] });
    } else {
      setForm(INITIAL_TEMPLATE);
    }
  }, [open, editingIndex, templates]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleGeofenceId = (id: string) => {
    setForm((f) => {
      const cur = f.geofenceIds || [];
      return {
        ...f,
        geofenceIds: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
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
      editingIndex !== null
        ? baseList.map((t, i) => (i === editingIndex ? { ...t, ...payload } : t))
        : [...baseList, payload];

    try {
      await updateSettings({
        workspaceId,
        body: { attendanceTemplates: nextTemplates },
      }).unwrap();
      toast.success(
        editingIndex !== null ? "Template updated" : "Attendance template created"
      );
      onClose();
    } catch {
      toast.error("Failed to save attendance template");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">
                {editingIndex !== null
                  ? "Edit Attendance Template"
                  : "New Attendance Template"}
              </h2>
              <p className="text-[11px] text-muted">
                Configure attendance mode, geofence rules, selfies, and punch policies.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Template Name *
                </label>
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
                  onChange={(e) =>
                    setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Attendance Mode
              </label>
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

            {/* Geofence Rules */}
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-2.5 text-xs">
              <label className="flex items-center justify-between font-bold cursor-pointer">
                <span>Enforce Geofence</span>
                <input
                  type="checkbox"
                  checked={Boolean(form.enforceGeofence)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, enforceGeofence: e.target.checked }))
                  }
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
                          <label
                            key={zid}
                            className="flex items-center gap-2 cursor-pointer"
                          >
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
                    setForm((f) => ({
                      ...f,
                      requireSelfieOnCheckIn: e.target.checked,
                    }))
                  }
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Require Selfie at Check-Out</span>
                <input
                  type="checkbox"
                  checked={Boolean(form.requireSelfieOnCheckOut)}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      requireSelfieOnCheckOut: e.target.checked,
                    }))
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
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isDefault: e.target.checked }))
                  }
                />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
            >
              {saving
                ? "Saving..."
                : editingIndex !== null
                ? "Save Template Changes"
                : "Create Template"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
