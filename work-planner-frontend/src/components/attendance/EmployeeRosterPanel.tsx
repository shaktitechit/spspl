"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useGetMyRosterQuery } from "@/store/api/attendanceApiSlice";

function addDaysIso(iso: string, delta: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function currentMondayIso() {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return d.toISOString().slice(0, 10);
}

export function EmployeeRosterPanel({ workspaceId }: { workspaceId: string }) {
  const [startDate, setStartDate] = useState(currentMondayIso);
  const endDate = addDaysIso(startDate, 6);

  const { data, isLoading, isFetching, refetch } = useGetMyRosterQuery(
    { workspaceId, startDate, endDate },
    { pollingInterval: 15000, refetchOnFocus: true, refetchOnReconnect: true }
  );
  const days = data?.data.days ?? [];

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">My Weekly Roster</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-muted hover:text-foreground cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-background px-2 py-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStartDate((s) => addDaysIso(s, -7))}
              className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2">
              {startDate} – {endDate}
            </span>
            <button
              type="button"
              onClick={() => setStartDate((s) => addDaysIso(s, 7))}
              className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="text-xs text-muted">Loading roster...</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {days.map((d) => (
            <div
              key={d.date}
              className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                d.dayType === "on_leave"
                  ? "border-blue-500/30 bg-blue-500/10"
                  : d.dayType === "holiday"
                  ? "border-amber-500/30 bg-amber-500/10"
                  : d.dayType === "week_off"
                  ? "border-border bg-surface-muted/50"
                  : "border-primary/25 bg-primary/5"
              }`}
            >
              <div className="font-bold text-foreground">
                {new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en", { weekday: "short" })}
              </div>
              <div className="text-[11px] text-muted">{d.date}</div>
              <div className="pt-1 font-semibold">
                {d.dayType === "on_leave" ? (
                  <span className="text-blue-500">
                    On Leave
                    {d.leave?.name && (
                      <span className="block text-[10px] font-normal text-muted">
                        {d.leave.name}
                      </span>
                    )}
                  </span>
                ) : d.dayType === "holiday" ? (
                  <span className="text-amber-500">{d.holiday?.name || "Holiday"}</span>
                ) : d.dayType === "week_off" ? (
                  <span className="text-muted">Week Off</span>
                ) : d.shift ? (
                  <span className="text-primary">
                    {d.shift.name}
                    <span className="block text-[10px] font-normal text-muted">
                      {d.shift.shiftType === "open"
                        ? "Open Shift"
                        : `${d.shift.startTime} – ${d.shift.endTime}`}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted">No shift</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
