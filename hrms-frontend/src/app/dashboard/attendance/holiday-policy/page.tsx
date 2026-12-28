"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useBulkCreateHolidaysMutation,
  useCreateHolidayMutation,
  useDeleteHolidayMutation,
  useGetHolidaysQuery,
  useUpdateHolidayMutation,
} from "@/store/api/attendanceApiSlice";
import type { Holiday } from "@/types/hrms";

function parseCsvHolidays(raw: string): Array<{ date: string; name: string; type: "public" | "optional" }> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: Array<{ date: string; name: string; type: "public" | "optional" }> = [];
  for (const line of lines) {
    const parts = line.split(",").map((p) => p.trim().replace(/^["']|["']$/g, ""));
    if (parts.length < 2) continue;
    const [date, name, typeRaw] = parts;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) continue;
    const type = typeRaw?.toLowerCase() === "optional" ? "optional" : "public";
    parsed.push({ date, name, type });
  }
  return parsed;
}

export default function HolidayPolicyPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [year, setYear] = useState(new Date().getFullYear());
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "public" | "optional">("all");

  const { data: holidaysRes, isLoading } = useGetHolidaysQuery(
    { workspaceId: workspaceId || "", year },
    { skip: !workspaceId }
  );

  const [createHoliday, { isLoading: creating }] = useCreateHolidayMutation();
  const [updateHoliday, { isLoading: updating }] = useUpdateHolidayMutation();
  const [bulkCreateHolidays, { isLoading: uploading }] = useBulkCreateHolidaysMutation();
  const [deleteHoliday] = useDeleteHolidayMutation();

  const [showAdd, setShowAdd] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [holidayForm, setHolidayForm] = useState({
    name: "",
    date: `${year}-01-26`,
    type: "public" as "public" | "optional",
  });

  const [editForm, setEditForm] = useState({
    name: "",
    date: "",
    type: "public" as "public" | "optional",
  });

  const [bulkText, setBulkText] = useState(
    `${year}-01-26, Republic Day, public\n${year}-08-15, Independence Day, public\n${year}-10-02, Gandhi Jayanti, public`
  );

  const holidays = holidaysRes?.data ?? [];
  const filteredHolidays = useMemo(() => {
    return holidays.filter((h) => {
      if (typeFilter !== "all" && h.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return h.name.toLowerCase().includes(q) || h.date.includes(q);
      }
      return true;
    });
  }, [holidays, typeFilter, search]);

  const parsedBulkPreview = useMemo(() => parseCsvHolidays(bulkText), [bulkText]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const publicCount = holidays.filter((h) => h.type === "public").length;
  const optionalCount = holidays.filter((h) => h.type === "optional").length;

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !holidayForm.name.trim()) return;
    try {
      await createHoliday({ workspaceId, body: holidayForm }).unwrap();
      toast.success(`Added holiday "${holidayForm.name}"`);
      setHolidayForm((f) => ({ ...f, name: "" }));
      setShowAdd(false);
    } catch {
      toast.error("Failed to add holiday");
    }
  };

  const startEdit = (h: Holiday) => {
    setEditingId(h._id);
    setEditForm({ name: h.name, date: h.date, type: h.type });
  };

  const handleSaveEdit = async (holidayId: string) => {
    if (!workspaceId || !editForm.name.trim()) return;
    try {
      await updateHoliday({ workspaceId, holidayId, body: editForm }).unwrap();
      toast.success("Holiday updated");
      setEditingId(null);
    } catch {
      toast.error("Failed to update holiday");
    }
  };

  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || parsedBulkPreview.length === 0) {
      toast.error("No valid holiday rows found (expected: YYYY-MM-DD, Name, public|optional)");
      return;
    }
    try {
      const res = await bulkCreateHolidays({
        workspaceId,
        body: { holidays: parsedBulkPreview },
      }).unwrap();
      toast.success(
        `Imported ${res.data.upsertedCount} holiday(s)${
          res.data.skippedCount ? ` (${res.data.skippedCount} skipped)` : ""
        }`
      );
      setShowBulk(false);
    } catch {
      toast.error("Failed to bulk upload holidays");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setBulkText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const downloadSampleCsv = () => {
    const csv = `date,name,type\n${year}-01-26,Republic Day,public\n${year}-08-15,Independence Day,public\n${year}-10-02,Gandhi Jayanti,public\n${year}-12-25,Christmas,optional\n`;
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `holidays-${year}-sample.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
          <h1 className="text-lg font-bold text-foreground">Holiday Policy</h1>
          <p className="text-xs text-muted">
            Manage annual public and optional holidays for {workspace?.name || "this workspace"}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground"
          />
          <button
            type="button"
            onClick={() => {
              setShowBulk((v) => !v);
              setShowAdd(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-primary" />
            <span>Bulk Upload</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAdd((v) => !v);
              setShowBulk(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Holiday</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Total Holidays ({year})</span>
            <CalendarDays className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{holidays.length}</p>
          <p className="mt-1 text-[11px] text-muted">Configured for {year}</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Public Holidays</span>
            <CalendarDays className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{publicCount}</p>
          <p className="mt-1 text-[11px] text-muted">Mandatory company-wide off</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Optional Holidays</span>
            <CalendarDays className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{optionalCount}</p>
          <p className="mt-1 text-[11px] text-muted">Restricted / optional</p>
        </div>
      </div>

      {/* Add Single Holiday Form */}
      {showAdd && (
        <form
          onSubmit={handleAddHoliday}
          className="rounded-2xl border border-primary/30 bg-card p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">Add Holiday</h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Holiday name"
              value={holidayForm.name}
              onChange={(e) => setHolidayForm((f) => ({ ...f, name: e.target.value }))}
              className="sm:col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
            <input
              type="date"
              required
              value={holidayForm.date}
              onChange={(e) => setHolidayForm((f) => ({ ...f, date: e.target.value }))}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
            <select
              value={holidayForm.type}
              onChange={(e) =>
                setHolidayForm((f) => ({
                  ...f,
                  type: e.target.value as "public" | "optional",
                }))
              }
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            >
              <option value="public">Public</option>
              <option value="optional">Optional</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
            >
              {creating ? "Adding..." : "Save Holiday"}
            </button>
          </div>
        </form>
      )}

      {/* Bulk Upload Form */}
      {showBulk && (
        <form
          onSubmit={handleBulkUpload}
          className="rounded-2xl border border-primary/30 bg-card p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-foreground">Bulk Upload Holidays</h2>
              <p className="text-[11px] text-muted">
                Upload a CSV file or paste lines in format:{" "}
                <code>YYYY-MM-DD, Holiday Name, public|optional</code>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Sample CSV</span>
              </button>
              <label className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-foreground hover:bg-surface-muted cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>Choose CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowBulk(false)}
                className="text-xs text-muted hover:text-foreground cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs text-foreground"
          />

          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">
              Parsed <strong className="text-foreground">{parsedBulkPreview.length}</strong> valid
              holiday row(s)
            </span>
            <button
              type="submit"
              disabled={uploading || parsedBulkPreview.length === 0}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {uploading ? "Importing..." : `Import ${parsedBulkPreview.length} Holiday(s)`}
            </button>
          </div>
        </form>
      )}

      {/* List-Based Holiday Table */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              placeholder="Search holiday by name or date..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="inline-flex rounded-xl border border-border bg-background p-1">
            {(["all", "public", "optional"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition cursor-pointer ${
                  typeFilter === t
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-muted">Loading holidays...</div>
          ) : filteredHolidays.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              No holidays found for {year}.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/70 text-[11px] font-bold uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Day</th>
                  <th className="px-4 py-2.5">Holiday Name</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredHolidays.map((h) => {
                  const isEditing = editingId === h._id;
                  const weekday = new Date(`${h.date}T00:00:00Z`).toLocaleDateString("en", {
                    weekday: "long",
                  });
                  return (
                    <tr key={h._id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-2.5 font-mono font-semibold text-foreground">
                        {isEditing ? (
                          <input
                            type="date"
                            value={editForm.date}
                            onChange={(e) => setEditForm((f) => ({ ...f, date: e.target.value }))}
                            className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
                          />
                        ) : (
                          h.date
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-muted">{weekday}</td>
                      <td className="px-4 py-2.5 font-semibold text-foreground">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.name}
                            onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                            className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs"
                          />
                        ) : (
                          h.name
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <select
                            value={editForm.type}
                            onChange={(e) =>
                              setEditForm((f) => ({
                                ...f,
                                type: e.target.value as "public" | "optional",
                              }))
                            }
                            className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
                          >
                            <option value="public">Public</option>
                            <option value="optional">Optional</option>
                          </select>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              h.type === "public"
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-amber-500/15 text-amber-500"
                            }`}
                          >
                            {h.type}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={updating}
                              onClick={() => handleSaveEdit(h._id)}
                              className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
                              title="Save"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg bg-surface-muted p-1.5 text-muted hover:text-foreground cursor-pointer"
                              title="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(h)}
                              className="text-muted hover:text-primary cursor-pointer"
                              title="Edit holiday"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                workspaceId && deleteHoliday({ workspaceId, holidayId: h._id })
                              }
                              className="text-muted hover:text-rose-500 cursor-pointer"
                              title="Delete holiday"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
