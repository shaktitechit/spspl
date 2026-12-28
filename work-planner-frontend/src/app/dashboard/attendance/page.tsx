"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CalendarCheck, CalendarClock, Clock, RefreshCw } from "lucide-react";
import {
  useGetAttendanceEligibilityQuery,
  useGetTodayAttendanceQuery,
  useSendLiveLocationPingMutation,
} from "@/store/api/attendanceApiSlice";
import { AttendancePunchCard } from "@/components/attendance/AttendancePunchCard";
import { AttendanceHistoryPanel } from "@/components/attendance/AttendanceHistoryPanel";
import { EmployeeLeavesPanel } from "@/components/attendance/EmployeeLeavesPanel";
import { EmployeeRegularisationPanel } from "@/components/attendance/EmployeeRegularisationPanel";
import { EmployeeRosterPanel } from "@/components/attendance/EmployeeRosterPanel";

export default function EmployeeAttendancePage() {
  const { data: eligRes, isLoading: eligLoading } = useGetAttendanceEligibilityQuery();
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const [tab, setTab] = useState<"today" | "roster" | "leaves" | "regularisation">("today");

  const workspaces = eligRes?.data?.workspaces ?? [];
  const hasWorkspace = Boolean(eligRes?.data?.hasWorkspace);
  const activeWsId = selectedWorkspaceId || eligRes?.data?.defaultWorkspaceId || undefined;

  const {
    data: todayRes,
    isLoading: todayLoading,
    isFetching: todayFetching,
    refetch: refetchToday,
  } = useGetTodayAttendanceQuery(activeWsId, {
    skip: !hasWorkspace || !activeWsId,
    pollingInterval: 10000,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const [sendLocationPing] = useSendLiveLocationPingMutation();

  const todayData = todayRes?.data;
  const shouldTrackLive = Boolean(
    activeWsId &&
      todayData?.liveTrackingEnabled &&
      todayData?.isPunchedIn &&
      !todayData?.isOnBreak
  );

  useEffect(() => {
    if (!shouldTrackLive || !activeWsId) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    const pushPing = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const now = new Date();
          const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
            2,
            "0"
          )}-${String(now.getDate()).padStart(2, "0")}`;
          const time = `${String(now.getHours()).padStart(2, "0")}:${String(
            now.getMinutes()
          ).padStart(2, "0")}`;
          void sendLocationPing({
            workspaceId: activeWsId,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            speed: pos.coords.speed ?? undefined,
            source: "web",
            date,
            time,
          });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
      );
    };

    pushPing();
    const timer = setInterval(pushPing, 30000);
    return () => clearInterval(timer);
  }, [shouldTrackLive, activeWsId, sendLocationPing]);

  if (eligLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-2xl border border-border bg-card" />
      </div>
    );
  }

  if (!hasWorkspace || !activeWsId) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <Building2 className="mx-auto h-10 w-10 text-muted" />
        <h2 className="mt-3 text-base font-bold text-foreground">
          Attendance Not Available
        </h2>
        <p className="mt-1 text-xs text-muted">
          You are not assigned to any active HRMS workspace yet.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-flex items-center rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const today = todayRes?.data;
  const workedMins = today?.attendance?.workMinutes ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-foreground">My Attendance</h1>
          <p className="text-xs text-muted">
            Punch in/out, track breaks, view history, and manage leaves or regularisations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refetchToday()}
            disabled={todayFetching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${todayFetching ? "animate-spin" : ""}`} />
            <span>{todayFetching ? "Syncing..." : "Refresh"}</span>
          </button>

          {workspaces.length > 1 && (
            <select
              value={activeWsId}
              onChange={(e) => setSelectedWorkspaceId(e.target.value)}
              className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold"
            >
              {workspaces.map((m) => (
                <option key={m.workspace._id} value={m.workspace._id}>
                  {m.workspace.name} ({m.employee.employeeCode})
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-xl border border-border bg-card p-1">
            {(
              [
                ["today", "Today & History"],
                ["roster", "My Roster"],
                ["leaves", "Leaves"],
                ["regularisation", "Regularisation"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  tab === k
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Status Today</span>
            <CalendarClock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-lg font-bold text-foreground">
            {todayLoading
              ? "…"
              : today?.isOnBreak
              ? "On Break"
              : today?.isPunchedIn
              ? "Punched In"
              : today?.dayType === "holiday"
              ? "Holiday"
              : today?.dayType === "week_off"
              ? "Weekly Off"
              : today?.attendance?.status === "on_leave"
              ? "On Leave"
              : today?.attendance?.status === "absent"
              ? "Absent"
              : today?.attendance?.status === "half_day"
              ? "Half Day"
              : today?.attendance?.status === "holiday"
              ? "Holiday"
              : today?.attendance?.status === "weekend"
              ? "Weekend"
              : today?.attendance?.checkOut
              ? "Punched Out"
              : today?.attendance?.status === "late"
              ? "Late"
              : today?.attendance?.status === "present"
              ? "Present"
              : "Not Punched"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Worked Today</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-lg font-bold text-foreground">
            {Math.floor(workedMins / 60)}h {workedMins % 60}m
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Workspace</span>
            <CalendarCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 truncate text-lg font-bold text-foreground">
            {today?.workspace?.name || "—"}
          </p>
        </div>
      </div>

      {tab === "today" && (
        <div className="space-y-6">
          {today && <AttendancePunchCard workspaceId={activeWsId} today={today} />}
          <AttendanceHistoryPanel workspaceId={activeWsId} />
        </div>
      )}

      {tab === "roster" && <EmployeeRosterPanel workspaceId={activeWsId} />}

      {tab === "leaves" && <EmployeeLeavesPanel workspaceId={activeWsId} />}

      {tab === "regularisation" && <EmployeeRegularisationPanel workspaceId={activeWsId} />}
    </div>
  );
}
