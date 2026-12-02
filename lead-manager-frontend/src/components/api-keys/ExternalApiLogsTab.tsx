"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight, Eye, RefreshCw, Search } from "lucide-react";
import { TableScrollContainer } from "@/components/portal/shared/TableScrollContainer";
import {
  useListExternalApiLogsQuery,
  type ApiClientKeyRecord,
  type ExternalLeadLogRecord,
  type ExternalLogStatus,
} from "@/store/api/slices/externalApiKeysApi";
import { ExternalApiLogDetailDrawer } from "./ExternalApiLogDetailDrawer";

interface ExternalApiLogsTabProps {
  keys: ApiClientKeyRecord[];
  selectedKeyFilter: string;
  setSelectedKeyFilter: (keyId: string) => void;
  enabled: boolean;
}

const STATUS_BADGE: Record<ExternalLogStatus, string> = {
  CREATED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  DUPLICATE: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  DRY_RUN: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  PARTIAL_BATCH: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  VALIDATION_FAILED: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
  RATE_LIMITED: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  AUTH_FAILED: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  ERROR: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
};

export function ExternalApiLogsTab({
  keys,
  selectedKeyFilter,
  setSelectedKeyFilter,
  enabled,
}: ExternalApiLogsTabProps) {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchRef, setSearchRef] = useState("");
  const [selectedLog, setSelectedLog] = useState<ExternalLeadLogRecord | null>(null);

  const { data, isLoading, isFetching, refetch } = useListExternalApiLogsQuery(
    {
      page,
      limit: 25,
      api_key: selectedKeyFilter !== "all" ? selectedKeyFilter : undefined,
      status: statusFilter !== "all" ? statusFilter : undefined,
      request_id: searchRef.trim() || undefined,
    },
    { skip: !enabled }
  );

  const logs = data?.logs || [];
  const meta = data?.meta || { total: 0, page: 1, limit: 25, total_pages: 1 };

  return (
    <div className="space-y-3">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-2xl border border-border bg-card p-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchRef}
            onChange={(e) => {
              setSearchRef(e.target.value);
              setPage(1);
            }}
            placeholder="Search by request_id, external_id, or lead_no..."
            className="w-full rounded-xl border border-border bg-surface-muted/40 pl-9 pr-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <select
          value={selectedKeyFilter}
          onChange={(e) => {
            setSelectedKeyFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs font-semibold text-foreground"
        >
          <option value="all">All API Keys</option>
          {keys.map((k) => (
            <option key={k._id} value={k._id}>
              {k.name} ({k.source_code})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs font-semibold text-foreground"
        >
          <option value="all">All Outcomes</option>
          <option value="CREATED">Created</option>
          <option value="DUPLICATE">Duplicate</option>
          <option value="DRY_RUN">Dry Run</option>
          <option value="PARTIAL_BATCH">Partial Batch</option>
          <option value="VALIDATION_FAILED">Validation Failed</option>
          <option value="RATE_LIMITED">Rate Limited (429)</option>
          <option value="AUTH_FAILED">Auth Failed (401/403)</option>
          <option value="ERROR">Server Error</option>
        </select>

        <button
          type="button"
          onClick={() => void refetch()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Logs Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-xs text-muted">Loading ingestion audit logs…</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-xs text-muted">
            No ingestion audit logs match the selected filters.
          </div>
        ) : (
          <TableScrollContainer>
            <table className="w-full min-w-[920px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border/80 bg-surface-muted/40 text-[10px] font-extrabold uppercase tracking-wider text-muted">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">API Key / Source</th>
                  <th className="px-4 py-3">Lead / External Ref</th>
                  <th className="px-4 py-3">Client IP · Latency</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 text-xs">
                {logs.map((log) => (
                  <tr
                    key={log._id}
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-surface-muted/35 transition cursor-pointer"
                  >
                    <td className="px-4 py-3 whitespace-nowrap text-foreground">
                      <div>{new Date(log.createdAt).toLocaleString()}</div>
                      <div className="font-mono text-[10px] text-muted">{log.request_id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          STATUS_BADGE[log.status] || "bg-surface-muted text-foreground border-border"
                        }`}
                      >
                        {log.status} ({log.http_status})
                      </span>
                      {log.validation_errors && log.validation_errors.length > 0 && (
                        <div className="mt-1 text-[10px] text-orange-600 dark:text-orange-400 truncate max-w-[220px]">
                          {log.validation_errors[0].path}: {log.validation_errors[0].message}
                        </div>
                      )}
                      {log.error_message && !log.validation_errors?.length && (
                        <div className="mt-1 text-[10px] text-rose-600 dark:text-rose-400 truncate max-w-[220px]">
                          {log.error_message}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {log.api_key?.name || log.key_prefix || "Unauthenticated"}
                      </div>
                      <div className="text-[11px] text-muted font-mono">
                        {log.source_code || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {log.lead_no || log.lead?.lead_no ? (
                        <div className="font-bold text-emerald-600 dark:text-emerald-400">
                          #{log.lead?.lead_no || log.lead_no}
                        </div>
                      ) : log.batch_summary?.total ? (
                        <div className="text-[11px] font-semibold text-foreground">
                          Batch: {log.batch_summary.created}✓ / {log.batch_summary.duplicate} dup /{" "}
                          {log.batch_summary.failed}✗
                        </div>
                      ) : (
                        <div className="text-muted">—</div>
                      )}
                      {log.external_id && (
                        <div className="font-mono text-[10px] text-muted truncate max-w-[180px]">
                          Ref: {log.external_id}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-[11px] text-foreground">{log.ip_address || "—"}</div>
                      <div className="text-[10px] text-muted">{log.duration_ms ?? 0} ms</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLog(log);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScrollContainer>
        )}

        {/* Pagination Footer */}
        {meta.total > 0 && (
          <div className="flex items-center justify-between border-t border-border/80 bg-surface-muted/30 px-4 py-2.5 text-xs text-muted">
            <span>
              Page <strong className="text-foreground">{meta.page}</strong> of{" "}
              <strong className="text-foreground">{meta.total_pages}</strong> ({meta.total} total logs)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <ExternalApiLogDetailDrawer log={selectedLog} onClose={() => setSelectedLog(null)} />
    </div>
  );
}
