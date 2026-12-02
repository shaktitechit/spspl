"use client";

import React from "react";
import {
  Ban,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  KeyRound,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from "lucide-react";
import { TableScrollContainer } from "@/components/portal/shared/TableScrollContainer";
import type { ApiClientKeyRecord } from "@/store/api/slices/externalApiKeysApi";

interface ApiKeysTableTabProps {
  keys: ApiClientKeyRecord[];
  isLoading: boolean;
  search: string;
  setSearch: (v: string) => void;
  statusFilter: string;
  setStatusFilter: (v: string) => void;
  envFilter: string;
  setEnvFilter: (v: string) => void;
  onEdit: (key: ApiClientKeyRecord) => void;
  onRotate: (key: ApiClientKeyRecord) => void;
  onRevoke: (key: ApiClientKeyRecord) => void;
  onDelete: (key: ApiClientKeyRecord) => void;
  onViewLogs: (keyId: string) => void;
}

export function ApiKeysTableTab({
  keys,
  isLoading,
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  envFilter,
  setEnvFilter,
  onEdit,
  onRotate,
  onRevoke,
  onDelete,
  onViewLogs,
}: ApiKeysTableTabProps) {
  return (
    <div className="space-y-3">
      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-2xl border border-border bg-card p-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by key name, source, slug, or prefix..."
            className="w-full rounded-xl border border-border bg-surface-muted/40 pl-9 pr-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
        <select
          value={envFilter}
          onChange={(e) => setEnvFilter(e.target.value)}
          className="rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs font-semibold text-foreground"
        >
          <option value="all">All Environments</option>
          <option value="live">Live Only</option>
          <option value="test">Test (Sandbox)</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs font-semibold text-foreground"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="revoked">Revoked</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-xs text-muted">Loading API keys…</div>
        ) : keys.length === 0 ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <KeyRound className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-foreground">No External API Keys Found</p>
            <p className="text-xs text-muted max-w-md">
              Generate an API key for your website, TradeIndia, Justdial, or custom partner source to start ingesting leads securely.
            </p>
          </div>
        ) : (
          <TableScrollContainer>
            <table className="w-full min-w-[960px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border/80 bg-surface-muted/40 text-[10px] font-extrabold uppercase tracking-wider text-muted">
                  <th className="px-4 py-3">Integration & Prefix</th>
                  <th className="px-4 py-3">Source & Defaults</th>
                  <th className="px-4 py-3">Scopes & Limits</th>
                  <th className="px-4 py-3">Usage & Last Seen</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 text-xs">
                {keys.map((k) => {
                  const effStatus = k.effective_status || k.status;
                  const statusBadge =
                    effStatus === "active"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : effStatus === "revoked"
                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";

                  return (
                    <tr key={k._id} className="hover:bg-surface-muted/30 transition">
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground">{k.name}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase border ${
                              k.environment === "live"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/20"
                                : "bg-sky-500/10 text-sky-600 dark:text-sky-300 border-sky-500/20"
                            }`}
                          >
                            {k.environment}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-muted">{k.masked_key}</div>
                        {k.has_active_rotation_grace && k.previous_key_expires_at && (
                          <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            <Clock className="h-3 w-3" />
                            Grace active until {new Date(k.previous_key_expires_at).toLocaleString()}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-foreground">{k.source_name}</div>
                        <div className="text-[11px] text-muted">
                          Dept: {k.default_department || "UPS/Batteries"} · Priority:{" "}
                          <span className="uppercase">{k.default_priority}</span>
                        </div>
                        {k.allowed_ips?.length > 0 && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-primary font-semibold">
                            <Shield className="h-3 w-3" /> {k.allowed_ips.length} IP rule(s)
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1">
                          {(k.scopes || []).map((s) => (
                            <span
                              key={s}
                              className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1.5 text-[11px] text-muted">
                          {k.rate_limit?.requests_per_minute ?? 60}/m ·{" "}
                          {k.rate_limit?.requests_per_hour ?? 1000}/h ·{" "}
                          {k.rate_limit?.requests_per_day ?? 10000}/d
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-foreground">
                          {(k.stats?.total_leads_created || 0).toLocaleString()} leads{" "}
                          <span className="font-normal text-muted">
                            / {(k.stats?.total_requests || 0).toLocaleString()} reqs
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted">
                          {k.last_used_at
                            ? `Last: ${new Date(k.last_used_at).toLocaleString()}`
                            : "Never used yet"}
                        </div>
                        {k.last_used_ip && (
                          <div className="text-[10px] font-mono text-muted">IP: {k.last_used_ip}</div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge}`}
                        >
                          {effStatus === "active" && <CheckCircle2 className="h-3 w-3" />}
                          {effStatus}
                        </span>
                        {k.expires_at && (
                          <div className="mt-1 text-[10px] text-muted">
                            Exp: {new Date(k.expires_at).toLocaleDateString()}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onViewLogs(k._id)}
                            title="View Ingestion Logs"
                            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
                          >
                            <FileText className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(k)}
                            title="Edit Configuration"
                            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-primary transition cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRotate(k)}
                            title="Rotate API Key"
                            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-amber-600 transition cursor-pointer"
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                          {effStatus === "active" && (
                            <button
                              type="button"
                              onClick={() => onRevoke(k)}
                              title="Revoke Immediately"
                              className="rounded-lg p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-600 transition cursor-pointer"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDelete(k)}
                            title="Delete Key"
                            className="rounded-lg p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-600 transition cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScrollContainer>
        )}
      </div>
    </div>
  );
}
