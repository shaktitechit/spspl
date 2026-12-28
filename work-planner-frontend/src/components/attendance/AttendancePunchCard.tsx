"use client";

import { useState } from "react";
import { Coffee, LogIn, LogOut, MapPin, ShieldAlert } from "lucide-react";
import {
  AttendanceActionModal,
  type AttendanceActionType,
} from "@/components/attendance/AttendanceActionModal";
import type { TodayAttendanceStatus } from "@/types/attendance";

export function AttendancePunchCard({
  workspaceId,
  today,
}: {
  workspaceId: string;
  today: TodayAttendanceStatus;
}) {
  const [modalAction, setModalAction] = useState<AttendanceActionType | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const policy = today.policy;
  const attStatus = today.attendance?.status;
  const isOnLeaveToday = Boolean(today.isOnApprovedLeave || attStatus === "on_leave");
  const isAbsentToday = attStatus === "absent";
  const blockedByHoliday = today.dayType === "holiday" && policy && !policy.allowHolidayPunch;
  const blockedByWeekOff = today.dayType === "week_off" && policy && !policy.allowWeekOffPunch;
  const punchBlocked = Boolean(blockedByHoliday || blockedByWeekOff || isOnLeaveToday);
  const canPunchIn = today.canPunchIn !== false && !punchBlocked;

  const punches = today.attendance?.punches ?? [];
  const breaks = today.attendance?.breaks ?? [];

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-foreground">Today&apos;s Attendance</h2>
            {policy?.templateName && (
              <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold text-primary">
                Template: {policy.templateName}
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-0.5">
            {today.dayType === "holiday"
              ? `Holiday: ${today.holiday?.name || "Public Holiday"}`
              : today.dayType === "week_off"
              ? "Scheduled Weekly Off"
              : today.shift
              ? today.shift.shiftType === "open"
                ? `Shift: ${today.shift.name} (Open • ${Math.round((today.shift.targetWorkMinutes ?? 480) / 60)}h target)`
                : `Shift: ${today.shift.name} (${today.shift.startTime} – ${today.shift.endTime})`
              : "No shift assigned"}
          </p>
        </div>

        {(policy?.enforceGeofence ?? today.geofence?.enabled) && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-[11px] font-semibold text-primary">
            <MapPin className="h-3.5 w-3.5" />
            <span>
              {(today.geofence.zones?.length ?? 0) > 1
                ? `Geofence: ${today.geofence.zones?.length} active zones`
                : `Geofence: ${today.geofence.locationName || "Office"} (${today.geofence.radiusMeters}m)`}
            </span>
          </span>
        )}
      </div>

      {(isOnLeaveToday || isAbsentToday || attStatus === "half_day") && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${
            isOnLeaveToday
              ? "border-blue-500/30 bg-blue-500/10 text-blue-500"
              : isAbsentToday
              ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
              : "border-amber-500/30 bg-amber-500/10 text-amber-500"
          }`}
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            {isOnLeaveToday
              ? `Approved Leave${
                  today.approvedLeave?.leaveTypeId?.name
                    ? ` (${today.approvedLeave.leaveTypeId.name})`
                    : ""
                } — No punch-in or punch-out required today.`
              : isAbsentToday
              ? "Today's attendance is marked Absent by HR."
              : "Today's attendance is marked Half Day."}
            {today.attendance?.remarks && !isOnLeaveToday ? ` (${today.attendance.remarks})` : ""}
          </span>
        </div>
      )}

      {(punchBlocked || (!today.isPunchedIn && today.canPunchIn === false)) && !isOnLeaveToday && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            {blockedByHoliday
              ? "Punch-in on holidays is disabled by your attendance template."
              : blockedByWeekOff
              ? "Punch-in on weekly offs is disabled by your attendance template."
              : today.punchLimitReason || "Punch-in limit reached for today."}
          </span>
        </div>
      )}

      {(!isOnLeaveToday || today.isPunchedIn) && (
        <div className="flex flex-wrap items-center gap-3">
          {!today.isPunchedIn ? (
            <button
              type="button"
              disabled={!canPunchIn}
              onClick={() => setModalAction("punch_in")}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>Punch In</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setModalAction("punch_out")}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Punch Out</span>
            </button>
          )}

          {today.isPunchedIn && !today.isOnBreak && (
            <button
              type="button"
              onClick={() => setModalAction("break_start")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted px-4 py-2.5 text-xs font-semibold hover:bg-primary/10 cursor-pointer"
            >
              <Coffee className="h-3.5 w-3.5" />
              <span>Start Break</span>
            </button>
          )}

          {today.isOnBreak && (
            <button
              type="button"
              onClick={() => setModalAction("break_end")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
            >
              <Coffee className="h-3.5 w-3.5" />
              <span>End Break</span>
            </button>
          )}
        </div>
      )}

      {(punches.length > 0 || breaks.length > 0) && (
        <div className="grid gap-4 sm:grid-cols-2 border-t border-border pt-4 text-xs">
          <div>
            <div className="font-bold text-muted mb-2">Punch Logs</div>
            <div className="space-y-2">
              {punches.map((p, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-border bg-surface-muted/40 p-3 space-y-1.5"
                >
                  <div className="flex justify-between font-semibold">
                    <span>In: {p.checkIn}</span>
                    <span>Out: {p.checkOut || "Active"}</span>
                  </div>
                  {(p.latitude !== null && p.latitude !== undefined) && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=17/${p.latitude}/${p.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>
                        In: {p.geofenceName || p.locationAddress || `${p.latitude}, ${p.longitude}`}
                      </span>
                    </a>
                  )}
                  {(p.outLatitude !== null && p.outLatitude !== undefined) && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${p.outLatitude}&mlon=${p.outLongitude}#map=17/${p.outLatitude}/${p.outLongitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-muted hover:underline"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>
                        Out: {p.outLocationAddress || `${p.outLatitude}, ${p.outLongitude}`}
                      </span>
                    </a>
                  )}
                  {(p.checkInSelfieUrl || p.checkOutSelfieUrl) && (
                    <div className="flex gap-2 pt-1">
                      {p.checkInSelfieUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImg(p.checkInSelfieUrl!)}
                          className="cursor-pointer"
                        >
                          <img
                            src={p.checkInSelfieUrl}
                            alt="Check-in selfie"
                            className="h-10 w-10 rounded-lg border border-border object-cover"
                          />
                        </button>
                      )}
                      {p.checkOutSelfieUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImg(p.checkOutSelfieUrl!)}
                          className="cursor-pointer"
                        >
                          <img
                            src={p.checkOutSelfieUrl}
                            alt="Check-out selfie"
                            className="h-10 w-10 rounded-lg border border-border object-cover"
                          />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="font-bold text-muted mb-2">Break Logs</div>
            {breaks.length === 0 ? (
              <div className="text-muted">No breaks taken today.</div>
            ) : (
              <div className="space-y-2">
                {breaks.map((b, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-border bg-surface-muted/40 p-3 space-y-1.5"
                  >
                    <div className="flex justify-between font-semibold">
                      <span className="capitalize">{b.type}</span>
                      <span>
                        {b.startTime} – {b.endTime || "Active"}
                      </span>
                    </div>
                    {(b.latitude !== null && b.latitude !== undefined) && (
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${b.latitude}&mlon=${b.longitude}#map=17/${b.latitude}/${b.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>
                          Start: {b.locationAddress || `${b.latitude}, ${b.longitude}`}
                        </span>
                      </a>
                    )}
                    {(b.endLatitude !== null && b.endLatitude !== undefined) && (
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${b.endLatitude}&mlon=${b.endLongitude}#map=17/${b.endLatitude}/${b.endLongitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-muted hover:underline"
                      >
                        <MapPin className="h-3 w-3" />
                        <span>
                          End: {b.endLocationAddress || `${b.endLatitude}, ${b.endLongitude}`}
                        </span>
                      </a>
                    )}
                    {(b.startSelfieUrl || b.endSelfieUrl) && (
                      <div className="flex gap-2 pt-1">
                        {b.startSelfieUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewImg(b.startSelfieUrl!)}
                            className="cursor-pointer"
                          >
                            <img
                              src={b.startSelfieUrl}
                              alt="Break start selfie"
                              className="h-10 w-10 rounded-lg border border-border object-cover"
                            />
                          </button>
                        )}
                        {b.endSelfieUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewImg(b.endSelfieUrl!)}
                            className="cursor-pointer"
                          >
                            <img
                              src={b.endSelfieUrl}
                              alt="Break end selfie"
                              className="h-10 w-10 rounded-lg border border-border object-cover"
                            />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {modalAction && (
        <AttendanceActionModal
          workspaceId={workspaceId}
          actionType={modalAction}
          today={today}
          onClose={() => setModalAction(null)}
        />
      )}

      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 cursor-pointer"
        >
          <img src={previewImg} alt="Selfie preview" className="max-h-[80vh] rounded-2xl" />
        </div>
      )}
    </div>
  );
}
