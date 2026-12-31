"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { formatDateInIst } from "@/lib/date";
import {
  useBulkUploadAttendanceMutation,
  type DailyAttendanceRow,
} from "@/store/api/attendanceApiSlice";

type ParsedRow = {
  employeeCode: string;
  date: string;
  status: string;
  checkIn: string;
  checkOut: string;
  remarks: string;
  valid: boolean;
  error?: string;
};

const VALID_STATUSES = new Set([
  "present",
  "absent",
  "half_day",
  "late",
  "on_leave",
  "holiday",
  "weekend",
]);

function parseCsvText(raw: string): ParsedRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: ParsedRow[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && /employeecode/i.test(line) && /date/i.test(line)) {
      continue; // skip header
    }
    const cols = line.split(",").map((c) => c.trim());
    const employeeCode = cols[0] || "";
    const date = cols[1] || "";
    const status = (cols[2] || "present").toLowerCase();
    const checkIn = cols[3] || "";
    const checkOut = cols[4] || "";
    const remarks = cols.slice(5).join(", ").trim();

    let error = "";
    if (!employeeCode) error = "Missing employeeCode";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) error = "Date must be YYYY-MM-DD";
    else if (!VALID_STATUSES.has(status)) error = `Invalid status "${status}"`;

    rows.push({
      employeeCode,
      date,
      status,
      checkIn,
      checkOut,
      remarks,
      valid: !error,
      error: error || undefined,
    });
  }
  return rows;
}

export function BulkUploadAttendanceModal({
  open,
  onClose,
  workspaceId,
  sampleRows,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  sampleRows: DailyAttendanceRow[];
}) {
  const [bulkUpload, { isLoading: uploading }] = useBulkUploadAttendanceMutation();
  const [csvText, setCsvText] = useState("");
  const [autoEvaluate, setAutoEvaluate] = useState(true);
  const [serverErrors, setServerErrors] = useState<Array<{ row: number; reason: string }>>([]);

  const parsedRows = useMemo(() => parseCsvText(csvText), [csvText]);
  const validRows = useMemo(() => parsedRows.filter((r) => r.valid), [parsedRows]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvText(reader.result);
        setServerErrors([]);
      }
    };
    reader.readAsText(file);
  };

  const downloadSampleCsv = () => {
    const emp1 = sampleRows[0]?.employee.employeeCode || "EMP-001";
    const emp2 = sampleRows[1]?.employee.employeeCode || "EMP-002";
    const d1 = formatDateInIst(new Date(Date.now() - 2 * 86400000));
    const d2 = formatDateInIst(new Date(Date.now() - 1 * 86400000));
    const csv = [
      "employeeCode,date,status,checkIn,checkOut,remarks",
      `${emp1},${d1},present,09:30,18:30,Back-dated regular entry`,
      `${emp1},${d2},on_leave,,,Approved casual leave`,
      `${emp2},${d1},late,10:05,18:30,Traffic delay`,
      `${emp2},${d2},absent,,,Unplanned absence`,
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "backdated-attendance-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validRows.length === 0) {
      toast.error("No valid attendance rows found");
      return;
    }
    setServerErrors([]);
    try {
      const res = await bulkUpload({
        workspaceId,
        body: {
          autoEvaluate,
          rows: validRows.map((r) => ({
            employeeCode: r.employeeCode,
            date: r.date,
            status: r.status,
            checkIn: r.checkIn || undefined,
            checkOut: r.checkOut || undefined,
            remarks: r.remarks || undefined,
          })),
        },
      }).unwrap();

      const { importedCount, skippedCount, errors } = res.data;
      if (errors?.length > 0) {
        setServerErrors(errors);
        toast.warning(`Imported ${importedCount} row(s), ${skippedCount} skipped`);
      } else {
        toast.success(`Imported ${importedCount} back-dated attendance record(s)`);
        onClose();
      }
    } catch {
      toast.error("Failed to upload back-dated attendance");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Bulk Upload Back-Dated Attendance (CSV)
              </h3>
              <p className="text-[11px] text-muted">
                Import attendance across multiple employees and past dates. Format:
                employeeCode, date (YYYY-MM-DD), status, checkIn, checkOut, remarks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted/40 px-3 py-2 font-semibold text-foreground hover:bg-surface-muted cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-primary" />
                <span>Choose CSV File</span>
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={downloadSampleCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 font-semibold text-primary hover:bg-surface-muted cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Sample CSV</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-muted/20 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoEvaluate}
                onChange={(e) => setAutoEvaluate(e.target.checked)}
                className="h-3.5 w-3.5 rounded"
              />
              <span className="text-[11px] font-semibold">Auto-Evaluate Rules</span>
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1">
              Paste or Edit CSV Rows
            </label>
            <textarea
              rows={5}
              placeholder={
                "employeeCode,date,status,checkIn,checkOut,remarks\nEMP-001,2026-12-20,present,09:30,18:30,Back-dated entry"
              }
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setServerErrors([]);
              }}
              className="w-full rounded-xl border border-border bg-background p-3 font-mono text-[11px] text-foreground"
            />
          </div>

          {parsedRows.length > 0 && (
            <div className="rounded-xl border border-border bg-background p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground">
                  Preview ({validRows.length} valid / {parsedRows.length} total)
                </span>
              </div>
              <div className="max-h-48 overflow-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-border text-muted">
                    <tr>
                      <th className="py-1.5 pr-2">Employee</th>
                      <th className="py-1.5 pr-2">Date</th>
                      <th className="py-1.5 pr-2">Status</th>
                      <th className="py-1.5 pr-2">In / Out</th>
                      <th className="py-1.5 pr-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {parsedRows.slice(0, 50).map((r, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 pr-2 font-mono">{r.employeeCode || "—"}</td>
                        <td className="py-1.5 pr-2">{r.date || "—"}</td>
                        <td className="py-1.5 pr-2 uppercase">{r.status}</td>
                        <td className="py-1.5 pr-2">
                          {r.checkIn || "—"} / {r.checkOut || "—"}
                        </td>
                        <td className="py-1.5 pr-2">
                          {r.valid ? (
                            <span className="text-emerald-500 font-semibold">Valid</span>
                          ) : (
                            <span className="text-rose-500 font-semibold">{r.error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {serverErrors.length > 0 && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 space-y-1 text-[11px] text-rose-500">
              <div className="font-bold">Skipped Rows:</div>
              {serverErrors.slice(0, 10).map((err, i) => (
                <div key={i}>
                  Row {err.row}: {err.reason}
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 font-semibold text-muted hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || validRows.length === 0}
              className="rounded-xl bg-primary px-5 py-2 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {uploading ? "Uploading..." : `Import ${validRows.length} Record(s)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
