"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateRegularisationMutation,
  useGetMyRegularisationsQuery,
} from "@/store/api/attendanceApiSlice";

export function EmployeeRegularisationPanel({ workspaceId }: { workspaceId: string }) {
  const { data, isLoading } = useGetMyRegularisationsQuery(workspaceId);
  const [createReg, { isLoading: submitting }] = useCreateRegularisationMutation();

  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    requestedCheckIn: "09:30",
    requestedCheckOut: "18:30",
    requestedStatus: "present" as "present" | "half_day" | "late" | "on_leave",
    reason: "",
  });

  const list = data?.data ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createReg({ workspaceId, ...form }).unwrap();
      toast.success("Regularisation request submitted");
      setForm((f) => ({ ...f, reason: "" }));
    } catch {
      toast.error("Failed to submit regularisation");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-1"
      >
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Plus className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold">Request Regularisation</h3>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Date *</label>
          <input
            type="date"
            required
            value={form.date}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold mb-1">Check In</label>
            <input
              type="time"
              value={form.requestedCheckIn}
              onChange={(e) => setForm((f) => ({ ...f, requestedCheckIn: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Check Out</label>
            <input
              type="time"
              value={form.requestedCheckOut}
              onChange={(e) => setForm((f) => ({ ...f, requestedCheckOut: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Reason</label>
          <textarea
            rows={2}
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
        >
          {submitting ? "Submitting..." : "Submit Request"}
        </button>
      </form>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2">
        <h3 className="text-sm font-bold">My Regularisation Requests</h3>
        {isLoading ? (
          <div className="text-xs text-muted">Loading...</div>
        ) : list.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
            No regularisation requests yet.
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border">
            {list.map((r) => (
              <div key={r._id} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <div className="font-bold">{r.date}</div>
                  <div className="text-[11px] text-muted">
                    {r.requestedCheckIn || "—"} → {r.requestedCheckOut || "—"}{" "}
                    {r.reason ? `• ${r.reason}` : ""}
                  </div>
                </div>
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                  {r.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
