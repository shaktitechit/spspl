"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  Edit3,
  MapPin,
  Navigation,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { GeofenceMapPicker } from "@/components/hrms/GeofenceMapPicker";
import {
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
} from "@/store/api/attendanceApiSlice";
import type { GeofenceZone } from "@/types/hrms";

const EMPTY_ZONE: GeofenceZone = {
  name: "",
  address: "",
  latitude: 19.076,
  longitude: 72.8777,
  radiusMeters: 200,
  isActive: true,
};

export default function GeofenceSettingsPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: settingsRes, isLoading } = useGetAttendanceSettingsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateSettings, { isLoading: saving }] = useUpdateAttendanceSettingsMutation();

  const [zones, setZones] = useState<GeofenceZone[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [form, setForm] = useState<GeofenceZone>(EMPTY_ZONE);

  useEffect(() => {
    const s = settingsRes?.data.settings;
    if (!s) return;
    if (Array.isArray(s.geofences) && s.geofences.length > 0) {
      setZones(s.geofences);
    } else if (s.geofence?.latitude || s.geofence?.longitude) {
      setZones([
        {
          name: s.geofence.locationName || "Main Office",
          address: "",
          latitude: s.geofence.latitude,
          longitude: s.geofence.longitude,
          radiusMeters: s.geofence.radiusMeters || 200,
          isActive: true,
        },
      ]);
    } else {
      setZones([]);
    }
  }, [settingsRes]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const persistAll = async (nextZones: GeofenceZone[]) => {
    if (!workspaceId) return;
    const primary = nextZones.find((z) => z.isActive) || nextZones[0];
    await updateSettings({
      workspaceId,
      body: {
        geofence: {
          enabled: Boolean(settingsRes?.data.settings?.geofence?.enabled),
          locationName: primary?.name || "",
          latitude: primary?.latitude || 0,
          longitude: primary?.longitude || 0,
          radiusMeters: primary?.radiusMeters || 200,
        },
        geofences: nextZones,
      },
    }).unwrap();
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Zone name is required");
      return;
    }
    const nextZones =
      editingIndex !== null
        ? zones.map((z, idx) => (idx === editingIndex ? form : z))
        : [...zones, form];

    try {
      await persistAll(nextZones);
      setZones(nextZones);
      toast.success(editingIndex !== null ? "Geofence zone updated" : "Geofence zone added");
      setEditingIndex(null);
      setForm(EMPTY_ZONE);
    } catch {
      toast.error("Failed to save geofence zone");
    }
  };

  const handleDeleteZone = async (index: number) => {
    const nextZones = zones.filter((_, idx) => idx !== index);
    try {
      await persistAll(nextZones);
      setZones(nextZones);
      if (editingIndex === index) {
        setEditingIndex(null);
        setForm(EMPTY_ZONE);
      }
      toast.success("Geofence zone removed");
    } catch {
      toast.error("Failed to remove geofence zone");
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by this browser");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((g) => ({
          ...g,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
        toast.success("Coordinates updated from current location");
      },
      () => toast.error("Unable to fetch current location")
    );
  };

  const activeCount = zones.filter((z) => z.isActive).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Attendance</span>
          </Link>
          <h1 className="text-lg font-bold text-foreground">Attendance Geofence Settings</h1>
          <p className="text-xs text-muted">
            Configure multiple office geofence zones, pick coordinates on the map, and visualize
            allowed punch-in radii. Enforcement is controlled per Attendance Template.
          </p>
        </div>

        <Link
          href="/dashboard/attendance/templates"
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-primary hover:bg-surface-muted transition"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Manage Template Enforcement</span>
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Enforcement Mode</span>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-xl font-bold text-foreground">Template-Based</p>
          <p className="mt-1 text-[11px] text-muted">
            Assigned per employee via Attendance Templates
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Configured Zones</span>
            <MapPin className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{zones.length}</p>
          <p className="mt-1 text-[11px] text-muted">{activeCount} active zone(s)</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Selected Zone Radius</span>
            <Compass className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{form.radiusMeters} m</p>
          <p className="mt-1 text-[11px] text-muted">
            {form.latitude}, {form.longitude}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: Zone Editor + List */}
        <div className="space-y-6 lg:col-span-2">
          <form
            onSubmit={handleSaveZone}
            className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                {editingIndex !== null ? (
                  <Edit3 className="h-4 w-4 text-primary" />
                ) : (
                  <Plus className="h-4 w-4 text-primary" />
                )}
                <h2 className="text-sm font-bold text-foreground">
                  {editingIndex !== null ? "Edit Geofence Zone" : "Add Geofence Zone"}
                </h2>
              </div>
              {editingIndex !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingIndex(null);
                    setForm(EMPTY_ZONE);
                  }}
                  className="text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Zone Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Mumbai HQ"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Address</label>
              <input
                type="text"
                placeholder="Auto-filled from map or search"
                value={form.address || ""}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.latitude}
                  onChange={(e) => setForm((f) => ({ ...f, latitude: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.longitude}
                  onChange={(e) => setForm((f) => ({ ...f, longitude: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold">Radius (Meters)</label>
                <span className="text-xs font-bold text-primary">{form.radiusMeters} m</span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={20}
                  max={2000}
                  step={10}
                  value={form.radiusMeters}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, radiusMeters: Number(e.target.value) }))
                  }
                  className="flex-1 cursor-pointer"
                />
                <input
                  type="number"
                  min={10}
                  value={form.radiusMeters}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, radiusMeters: Number(e.target.value) }))
                  }
                  className="w-20 rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                />
                <span>Zone Active</span>
              </label>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-[11px] font-semibold hover:text-primary cursor-pointer"
              >
                <Navigation className="h-3 w-3" />
                <span>My Location</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {saving ? "Saving..." : editingIndex !== null ? "Update Zone" : "Add Zone"}
              </span>
            </button>
          </form>

          {/* Saved Zones List */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-foreground">
              Workspace Geofences ({zones.length})
            </h2>
            {zones.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted">
                No geofence zones added yet. Pick a location on the map and click Add Zone.
              </div>
            ) : (
              <div className="space-y-2.5">
                {zones.map((z, idx) => (
                  <div
                    key={z._id || idx}
                    className={`rounded-xl border p-3.5 text-xs transition ${
                      editingIndex === idx
                        ? "border-primary bg-primary/5"
                        : "border-border bg-surface-muted/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground truncate">{z.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              z.isActive
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-surface-muted text-muted"
                            }`}
                          >
                            {z.isActive ? "Active" : "Inactive"}
                          </span>
                        </div>
                        {z.address && (
                          <div className="mt-0.5 truncate text-[11px] text-muted">{z.address}</div>
                        )}
                        <div className="mt-1 text-[11px] text-muted">
                          {z.latitude}, {z.longitude} •{" "}
                          <strong className="text-primary">{z.radiusMeters}m</strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIndex(idx);
                            setForm(z);
                          }}
                          className="text-muted hover:text-primary cursor-pointer"
                          title="Edit zone"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteZone(idx)}
                          className="text-muted hover:text-rose-500 cursor-pointer"
                          title="Delete zone"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Interactive Map Picker */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-3">
          <h2 className="text-sm font-bold text-foreground mb-3">
            Live Map Picker &amp; Radius Visualizer
          </h2>
          <GeofenceMapPicker
            latitude={form.latitude}
            longitude={form.longitude}
            radiusMeters={form.radiusMeters}
            otherZones={zones.filter((_, idx) => idx !== editingIndex)}
            onSelectLocation={(lat, lng, addr) =>
              setForm((f) => ({
                ...f,
                latitude: lat,
                longitude: lng,
                ...(addr ? { address: addr } : {}),
              }))
            }
          />
        </div>
      </div>
    </div>
  );
}
