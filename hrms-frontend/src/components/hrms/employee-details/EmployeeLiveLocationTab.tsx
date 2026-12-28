"use client";

import { useMemo, useState } from "react";
import { MapPin, Navigation, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  useGetEmployeeLiveLocationQuery,
  useUpdateEmployeeMutation,
} from "@/store/api/employeeApiSlice";
import { LiveLocationMap } from "@/components/hrms/LiveLocationMap";

function getLocalTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export function EmployeeLiveLocationTab({
  workspaceId,
  employeeId,
}: {
  workspaceId: string;
  employeeId: string;
}) {
  const today = useMemo(() => getLocalTodayIso(), []);
  const [date, setDate] = useState(today);

  const { data, isLoading, refetch, isFetching } = useGetEmployeeLiveLocationQuery(
    { workspaceId, employeeId, date },
    {
      pollingInterval: date === today ? 10000 : 0,
      refetchOnFocus: true,
      refetchOnReconnect: true,
    }
  );
  const [updateEmployee, { isLoading: toggling }] = useUpdateEmployeeMutation();

  const loc = data?.data;
  const movements = loc?.movements ?? [];
  const hasCoords = loc && loc.latitude !== null && loc.longitude !== null;
  const isTrackingEnabled = Boolean(loc?.liveTrackingEnabled);

  const handleToggleTracking = async (checked: boolean) => {
    try {
      await updateEmployee({
        workspaceId,
        employeeId,
        body: { liveTrackingEnabled: checked },
      }).unwrap();
      toast.success(
        checked
          ? "Live location tracking enabled (tracks only while punched in)"
          : "Live location tracking disabled"
      );
      refetch();
    } catch {
      toast.error("Failed to update live tracking setting");
    }
  };

  const stateLabel =
    loc?.trackingState === "tracking"
      ? "Actively Tracking (Punched In)"
      : loc?.trackingState === "on_break"
      ? "Paused (On Break)"
      : loc?.trackingState === "punched_out"
      ? "Stopped (Punched Out)"
      : "Offline (Not Punched In)";

  const stateBadgeCls =
    loc?.trackingState === "tracking"
      ? "bg-emerald-500/15 text-emerald-500"
      : loc?.trackingState === "on_break"
      ? "bg-amber-500/15 text-amber-500"
      : "bg-surface-muted text-muted";

  return (
    <div className="space-y-6">
      {/* Header + Enable Live Tracking Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" />
          <div>
            <h3 className="text-sm font-bold text-foreground">Live Location &amp; Movements</h3>
            <p className="text-[11px] text-muted">
              Tracks employee movements only while punched in; pauses on break and stops on punch-out.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={isTrackingEnabled}
              disabled={toggling || isLoading}
              onChange={(e) => void handleToggleTracking(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <span>Enable Live Tracking</span>
          </label>

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs text-foreground"
          />

          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-1.5 text-xs font-semibold hover:bg-surface-muted cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-xs text-muted">Fetching location...</div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
              <div>
                <div className="text-[11px] text-muted">Live Tracking Setting</div>
                <div className="mt-1 text-xs font-bold text-foreground">
                  {isTrackingEnabled ? "Enabled" : "Disabled"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Attendance Tracking State</div>
                <span
                  className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${stateBadgeCls}`}
                >
                  {stateLabel}
                </span>
              </div>
              <div>
                <div className="text-[11px] text-muted">Last Seen</div>
                <div className="mt-1 text-xs font-semibold text-foreground">
                  {loc?.lastSeenAt ? new Date(loc.lastSeenAt).toLocaleString() : "No activity"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Latest Location</div>
                <div className="mt-1 text-xs font-semibold text-foreground">
                  {loc?.address ||
                    (hasCoords ? `${loc.latitude}, ${loc.longitude}` : "No GPS coordinates recorded")}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
                <span className="text-muted">Recorded Movements ({date})</span>
                <span className="font-bold text-primary">{movements.length}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm lg:col-span-2 flex items-center justify-center min-h-[320px]">
              {hasCoords || movements.length > 0 ? (
                <LiveLocationMap
                  latitude={loc?.latitude ?? null}
                  longitude={loc?.longitude ?? null}
                  address={loc?.address}
                  movements={movements}
                />
              ) : (
                <div className="text-center text-xs text-muted space-y-2">
                  <Navigation className="mx-auto h-8 w-8 text-muted" />
                  <p>No movement or punch GPS coordinates recorded for {date}.</p>
                </div>
              )}
            </div>
          </div>

          {/* Movement Records Table */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h4 className="text-sm font-bold text-foreground">
                Movement Records ({movements.length})
              </h4>
              <span className="text-[11px] text-muted">Date: {date}</span>
            </div>

            {movements.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">
                No movement breadcrumbs recorded for {date}.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-[11px] text-muted">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">#</th>
                      <th className="py-2 pr-3 font-semibold">Time</th>
                      <th className="py-2 pr-3 font-semibold">Location</th>
                      <th className="py-2 pr-3 font-semibold">Coordinates</th>
                      <th className="py-2 pr-3 font-semibold">Accuracy</th>
                      <th className="py-2 pr-3 font-semibold">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {[...movements].reverse().map((m, idx) => (
                      <tr key={m._id}>
                        <td className="py-2 pr-3 text-muted">{movements.length - idx}</td>
                        <td className="py-2 pr-3 whitespace-nowrap font-medium text-foreground">
                          {new Date(m.recordedAt).toLocaleTimeString()}
                        </td>
                        <td className="py-2 pr-3 text-foreground max-w-sm truncate">
                          {m.address || "—"}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-muted whitespace-nowrap">
                          {m.latitude.toFixed(5)}, {m.longitude.toFixed(5)}
                        </td>
                        <td className="py-2 pr-3 text-muted">
                          {m.accuracy ? `±${Math.round(m.accuracy)}m` : "—"}
                        </td>
                        <td className="py-2 pr-3 uppercase font-semibold text-primary">
                          {m.source}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
