"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, ExternalLink, FileCode2, ShieldAlert } from "lucide-react";
import { SlideOverDrawer } from "@/components/portal/shared/SlideOverDrawer";
import type { ExternalLeadLogRecord } from "@/store/api/slices/externalApiKeysApi";

interface ExternalApiLogDetailDrawerProps {
  log: ExternalLeadLogRecord | null;
  onClose: () => void;
}

export function ExternalApiLogDetailDrawer({ log, onClose }: ExternalApiLogDetailDrawerProps) {
  return (
    <SlideOverDrawer
      open={Boolean(log)}
      onClose={onClose}
      title="Ingestion Request Details"
      subtitle={log ? `${log.request_id} · HTTP ${log.http_status}` : ""}
      icon={FileCode2}
      size="xl"
    >
      {log && (
        <div className="space-y-4">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Status</div>
              <div className="mt-1 text-xs font-bold text-foreground">{log.status}</div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">HTTP / Latency</div>
              <div className="mt-1 text-xs font-bold text-foreground">
                {log.http_status} · {log.duration_ms ?? 0} ms
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Timestamp</div>
              <div className="mt-1 text-xs font-semibold text-foreground">
                {new Date(log.createdAt).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">API Key / Source</div>
              <div className="mt-1 text-xs font-semibold text-foreground truncate">
                {log.api_key?.name || log.key_prefix || "Unauthenticated"}
                {log.source_code ? ` (${log.source_code})` : ""}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Client IP</div>
              <div className="mt-1 text-xs font-mono font-semibold text-foreground">
                {log.ip_address || "—"}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">External Ref</div>
              <div className="mt-1 text-xs font-mono font-semibold text-foreground truncate">
                {log.external_id || log.idempotency_key || "—"}
              </div>
            </div>
          </div>

          {/* Linked Lead */}
          {log.lead && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Linked Lead Record
                </div>
                <div className="text-xs font-bold text-foreground mt-0.5">
                  #{log.lead.lead_no || log.lead_no} — {log.lead.name}
                  {log.lead.company_name ? ` (${log.lead.company_name})` : ""}
                </div>
              </div>
              <Link
                href={`/dashboard/leads/${log.lead._id}`}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
              >
                Open Lead <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {/* Batch Summary */}
          {log.batch_summary && log.batch_summary.total > 0 && (
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3.5 space-y-1.5">
              <div className="text-xs font-bold text-foreground">Batch Execution Summary</div>
              <div className="flex flex-wrap gap-3 text-xs">
                <span>Total: <strong>{log.batch_summary.total}</strong></span>
                <span className="text-emerald-600">Created: <strong>{log.batch_summary.created}</strong></span>
                <span className="text-amber-600">Duplicate: <strong>{log.batch_summary.duplicate}</strong></span>
                <span className="text-rose-600">Failed: <strong>{log.batch_summary.failed}</strong></span>
              </div>
            </div>
          )}

          {/* Error Message */}
          {log.error_message && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-rose-700 dark:text-rose-300">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="text-xs font-medium">{log.error_message}</div>
            </div>
          )}

          {/* Structured Zod Validation Errors */}
          {Array.isArray(log.validation_errors) && log.validation_errors.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <AlertCircle className="h-4 w-4 text-orange-500" />
                Parameter Validation Errors ({log.validation_errors.length})
              </div>
              <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 divide-y divide-border/60">
                {log.validation_errors.map((ve, idx) => (
                  <div key={`${ve.path}-${idx}`} className="px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                    <code className="rounded bg-orange-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-orange-700 dark:text-orange-300 w-fit">
                      {ve.path}
                    </code>
                    <span className="text-foreground flex-1">{ve.message}</span>
                    <span className="text-[10px] font-mono text-muted">{ve.code}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Raw Payload */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-foreground">Incoming Payload</div>
            <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-slate-950 p-3 text-[11px] text-slate-100 font-mono leading-relaxed">
              {JSON.stringify(log.raw_payload ?? {}, null, 2)}
            </pre>
          </div>

          {/* Sanitized Headers */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-foreground">
              Request Headers <span className="text-[11px] font-normal text-muted">(secrets redacted)</span>
            </div>
            <pre className="max-h-52 overflow-auto rounded-xl border border-border bg-surface-muted/50 p-3 text-[11px] text-foreground font-mono leading-relaxed">
              {JSON.stringify(log.sanitized_headers ?? {}, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </SlideOverDrawer>
  );
}
