"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Clock } from "lucide-react";
import { useGetEmployeeAttendanceQuery } from "@/store/api/employeeApiSlice";

export function EmployeeAttendanceTab({
  workspaceId,
  employeeId,
}: {
  workspaceId: string;
  employeeId: string;
}) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const { data, isLoading } = useGetEmployeeAttendanceQuery({
    workspaceId,
    employeeId,
    month,
    year,
  });

  const summary = data?.data.summary;
  const records = data?.data.records ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-foreground">Monthly Attendance Log</h3>
        <div className="flex items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {new Date(2000, m - 1, 1).toLocaleString("en", { month: "short" })}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-20 rounded-xl border border-border bg-card px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Present</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{summary?.present ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Late / Half Day</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {(summary?.late ?? 0) + (summary?.halfDay ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Absent / Leave</span>
            <CalendarClock className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {(summary?.absent ?? 0) + (summary?.onLeave ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Work Hours</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {Math.round((summary?.workMinutes ?? 0) / 60)}h
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-6 text-center text-xs text-muted">Loading attendance...</div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            No attendance records found for this month.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/70 text-[11px] font-bold uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Check In</th>
                  <th className="px-4 py-2.5">Check Out</th>
                  <th className="px-4 py-2.5">Work</th>
                  <th className="px-4 py-2.5">OT</th>
                  <th className="px-4 py-2.5">Selfie &amp; Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {records.map((r) => {
                  const punches = r.punches ?? [];
                  const breaks = r.breaks ?? [];
                  return (
                    <tr key={r._id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-2.5 font-semibold align-top">{r.date}</td>
                      <td className="px-4 py-2.5 align-top">
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                          {r.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-muted align-top">{r.checkIn || "—"}</td>
                      <td className="px-4 py-2.5 text-muted align-top">{r.checkOut || "—"}</td>
                      <td className="px-4 py-2.5 align-top">
                        {Math.round((r.workMinutes || 0) / 60)}h
                      </td>
                      <td className="px-4 py-2.5 align-top">{r.overtimeMinutes || 0}m</td>
                      <td className="px-4 py-2.5 space-y-1.5">
                        {punches.map((p, idx) => (
                          <div key={`p-${idx}`} className="flex flex-wrap items-center gap-2">
                            {p.checkInSelfieUrl && (
                              <img
                                src={p.checkInSelfieUrl}
                                alt="Check-in selfie"
                                className="h-7 w-7 rounded border border-border object-cover"
                              />
                            )}
                            {p.checkOutSelfieUrl && (
                              <img
                                src={p.checkOutSelfieUrl}
                                alt="Check-out selfie"
                                className="h-7 w-7 rounded border border-border object-cover"
                              />
                            )}
                            {p.latitude !== null && p.latitude !== undefined && (
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=17/${p.latitude}/${p.longitude}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-primary hover:underline"
                              >
                                In:{" "}
                                {p.geofenceName ||
                                  p.locationAddress ||
                                  `${p.latitude}, ${p.longitude}`}
                              </a>
                            )}
                            {p.outLatitude !== null && p.outLatitude !== undefined && (
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${p.outLatitude}&mlon=${p.outLongitude}#map=17/${p.outLatitude}/${p.outLongitude}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-muted hover:underline"
                              >
                                Out: {p.outLocationAddress || `${p.outLatitude}, ${p.outLongitude}`}
                              </a>
                            )}
                          </div>
                        ))}
                        {breaks.map((b, idx) => (
                          <div
                            key={`b-${idx}`}
                            className="flex flex-wrap items-center gap-2 text-[10px] text-muted"
                          >
                            <span className="capitalize font-semibold">{b.type}:</span>
                            {b.startSelfieUrl && (
                              <img
                                src={b.startSelfieUrl}
                                alt="Break start"
                                className="h-6 w-6 rounded border border-border object-cover"
                              />
                            )}
                            {b.endSelfieUrl && (
                              <img
                                src={b.endSelfieUrl}
                                alt="Break end"
                                className="h-6 w-6 rounded border border-border object-cover"
                              />
                            )}
                            {b.latitude !== null && b.latitude !== undefined && (
                              <span>
                                Start: {b.locationAddress || `${b.latitude}, ${b.longitude}`}
                              </span>
                            )}
                            {b.endLatitude !== null && b.endLatitude !== undefined && (
                              <span>
                                End: {b.endLocationAddress || `${b.endLatitude}, ${b.endLongitude}`}
                              </span>
                            )}
                          </div>
                        ))}
                        {punches.length === 0 && breaks.length === 0 && (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
