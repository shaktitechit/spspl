"use client";

import { useState } from "react";
import { MapPin, RefreshCw } from "lucide-react";
import { useGetAttendanceHistoryQuery } from "@/store/api/attendanceApiSlice";

export function AttendanceHistoryPanel({ workspaceId }: { workspaceId: string }) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const { data, isLoading, isFetching, refetch } = useGetAttendanceHistoryQuery(
    { workspaceId, month, year },
    { pollingInterval: 15000, refetchOnFocus: true, refetchOnReconnect: true }
  );
  const summary = data?.data.summary;
  const records = data?.data.records ?? [];

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-foreground">Attendance History</h3>
        <div className="flex items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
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
            className="w-20 rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted hover:text-foreground cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
          <div className="rounded-xl bg-surface-muted/50 p-3">
            <div className="text-muted">Present</div>
            <div className="mt-1 text-lg font-bold">{summary.present}</div>
          </div>
          <div className="rounded-xl bg-surface-muted/50 p-3">
            <div className="text-muted">Late</div>
            <div className="mt-1 text-lg font-bold">{summary.late}</div>
          </div>
          <div className="rounded-xl bg-surface-muted/50 p-3">
            <div className="text-muted">Half Day</div>
            <div className="mt-1 text-lg font-bold">{summary.halfDay}</div>
          </div>
          <div className="rounded-xl bg-surface-muted/50 p-3">
            <div className="text-muted">On Leave</div>
            <div className="mt-1 text-lg font-bold">{summary.onLeave}</div>
          </div>
          <div className="rounded-xl bg-surface-muted/50 p-3">
            <div className="text-muted">Total Hours</div>
            <div className="mt-1 text-lg font-bold">
              {Math.round((summary.workMinutes || 0) / 60)}h
            </div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="text-xs text-muted">Loading history...</div>
      ) : records.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
          No attendance records for this month.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-muted/70 text-[11px] font-bold uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Check In</th>
                <th className="px-4 py-2.5">Check Out</th>
                <th className="px-4 py-2.5">Work</th>
                <th className="px-4 py-2.5">Selfie &amp; Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {records.map((r) => {
                const punches = r.punches ?? [];
                const breaks = r.breaks ?? [];
                return (
                  <tr key={r._id}>
                    <td className="px-4 py-2.5 font-semibold align-top">{r.date}</td>
                    <td className="px-4 py-2.5 align-top">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          r.status === "on_leave"
                            ? "bg-blue-500/15 text-blue-500"
                            : r.status === "holiday"
                            ? "bg-amber-500/15 text-amber-500"
                            : r.status === "weekend"
                            ? "bg-surface-muted text-muted"
                            : r.status === "absent"
                            ? "bg-rose-500/15 text-rose-500"
                            : r.status === "half_day" || r.status === "late"
                            ? "bg-amber-500/15 text-amber-600"
                            : "bg-emerald-500/15 text-emerald-500"
                        }`}
                      >
                        {r.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 align-top">{r.checkIn || "—"}</td>
                    <td className="px-4 py-2.5 align-top">{r.checkOut || "—"}</td>
                    <td className="px-4 py-2.5 align-top">
                      {Math.round((r.workMinutes || 0) / 60)}h
                    </td>
                    <td className="px-4 py-2.5 space-y-1.5">
                      {punches.map((p, idx) => (
                        <div key={`p-${idx}`} className="flex flex-wrap items-center gap-2">
                          {p.checkInSelfieUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewImg(p.checkInSelfieUrl!)}
                              className="cursor-pointer"
                            >
                              <img
                                src={p.checkInSelfieUrl}
                                alt="In"
                                className="h-7 w-7 rounded border border-border object-cover"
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
                                alt="Out"
                                className="h-7 w-7 rounded border border-border object-cover"
                              />
                            </button>
                          )}
                          {p.latitude !== null && p.latitude !== undefined && (
                            <a
                              href={`https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=17/${p.latitude}/${p.longitude}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>
                                In: {p.geofenceName || p.locationAddress || `${p.latitude}, ${p.longitude}`}
                              </span>
                            </a>
                          )}
                          {p.outLatitude !== null && p.outLatitude !== undefined && (
                            <a
                              href={`https://www.openstreetmap.org/?mlat=${p.outLatitude}&mlon=${p.outLongitude}#map=17/${p.outLatitude}/${p.outLongitude}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] text-muted hover:underline"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>
                                Out: {p.outLocationAddress || `${p.outLatitude}, ${p.outLongitude}`}
                              </span>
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
                            <button
                              type="button"
                              onClick={() => setPreviewImg(b.startSelfieUrl!)}
                              className="cursor-pointer"
                            >
                              <img
                                src={b.startSelfieUrl}
                                alt="Break start"
                                className="h-6 w-6 rounded border border-border object-cover"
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
                                alt="Break end"
                                className="h-6 w-6 rounded border border-border object-cover"
                              />
                            </button>
                          )}
                          {b.latitude !== null && b.latitude !== undefined && (
                            <span>Start: {b.locationAddress || `${b.latitude}, ${b.longitude}`}</span>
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
