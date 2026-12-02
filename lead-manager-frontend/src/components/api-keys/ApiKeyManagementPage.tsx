"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";
import {
  useGetExternalApiStatsQuery,
  useListApiKeysQuery,
  type ApiClientKeyRecord,
  type CreateApiKeyResponse,
  type RotateApiKeyResponse,
} from "@/store/api/slices/externalApiKeysApi";
import { ApiKeysTableTab } from "./ApiKeysTableTab";
import { ApiKeyFormModal } from "./ApiKeyFormModal";
import { ApiKeySecretRevealModal } from "./ApiKeySecretRevealModal";
import { ApiKeyRotateModal } from "./ApiKeyRotateModal";
import { ApiKeyRevokeDialog } from "./ApiKeyRevokeDialog";
import { ExternalApiLogsTab } from "./ExternalApiLogsTab";
import { ApiIntegrationGuideTab } from "./ApiIntegrationGuideTab";

type ActiveTab = "keys" | "logs" | "guide";

export function ApiKeyManagementPage() {
  const { isAdmin, loading: roleLoading } = useLeadManagerRole();

  const [activeTab, setActiveTab] = useState<ActiveTab>("keys");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [envFilter, setEnvFilter] = useState("all");
  const [logKeyFilter, setLogKeyFilter] = useState("all");

  // Modal states
  const [formOpen, setFormOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<ApiClientKeyRecord | null>(null);
  const [rotatingKey, setRotatingKey] = useState<ApiClientKeyRecord | null>(null);
  const [revokeDialog, setRevokeDialog] = useState<{
    key: ApiClientKeyRecord | null;
    action: "revoke" | "delete" | null;
  }>({ key: null, action: null });
  const [secretReveal, setSecretReveal] = useState<{
    open: boolean;
    mode: "created" | "rotated";
    rawApiKey: string;
    keyRecord: ApiClientKeyRecord | null;
    graceExpiresAt?: string | null;
  }>({ open: false, mode: "created", rawApiKey: "", keyRecord: null });

  const canQuery = !roleLoading && isAdmin;

  const { data: keys = [], isLoading: keysLoading } = useListApiKeysQuery(
    {
      status: statusFilter !== "all" ? statusFilter : undefined,
      environment: envFilter !== "all" ? envFilter : undefined,
      search: search.trim() || undefined,
    },
    { skip: !canQuery }
  );

  const { data: stats } = useGetExternalApiStatsQuery({ days: 30 }, { skip: !canQuery });

  if (roleLoading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="flex flex-col items-center gap-2.5 text-muted">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <span className="text-xs font-semibold">Verifying Admin Permissions…</span>
        </div>
      </div>
    );
  }

  // Strict Admin-Only Guard
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <Lock className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-extrabold text-foreground">Admin Access Required</h1>
            <p className="text-xs text-muted leading-relaxed">
              External API Key Management is restricted exclusively to Lead Manager Portal Administrators.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-hover transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const periodFailures =
    (stats?.period.validation_failed || 0) +
    (stats?.period.auth_failed || 0) +
    (stats?.period.rate_limited || 0) +
    (stats?.period.errors || 0);

  const handleCreated = (res: CreateApiKeyResponse) => {
    setFormOpen(false);
    setEditingKey(null);
    setSecretReveal({
      open: true,
      mode: "created",
      rawApiKey: res.raw_api_key,
      keyRecord: res.key,
    });
  };

  const handleRotated = (res: RotateApiKeyResponse) => {
    setRotatingKey(null);
    setSecretReveal({
      open: true,
      mode: "rotated",
      rawApiKey: res.raw_api_key,
      keyRecord: res.key,
      graceExpiresAt: res.grace_expires_at,
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-foreground">
                API Key Management
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-600 dark:text-purple-300 uppercase">
                <ShieldCheck className="h-3 w-3" /> Admin Only
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              Manage external lead source credentials, per-key rate limits, strict JSON parameter checks, and audit logs.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingKey(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-hover transition cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Generate API Key
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold">Active API Keys</span>
            <KeyRound className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-black text-foreground">
            {stats?.keys.active ?? 0}
            <span className="ml-1.5 text-xs font-semibold text-muted">
              / {stats?.keys.total ?? 0} total
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {stats?.keys.live ?? 0} live · {stats?.keys.test ?? 0} sandbox
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold">API Requests (30d)</span>
            <Activity className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-foreground">
            {(stats?.period.total_requests ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            Lifetime: {(stats?.lifetime.total_requests ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold">Leads Created (30d)</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {(stats?.period.created ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {stats?.period.duplicates ?? 0} duplicates skipped · {stats?.period.dry_run ?? 0} dry-runs
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold">Blocked / Invalid (30d)</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-foreground">
            {periodFailures.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {stats?.period.validation_failed ?? 0} invalid · {stats?.period.rate_limited ?? 0} rate-limited ·{" "}
            {stats?.period.auth_failed ?? 0} auth
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-border/80 pb-1">
        {[
          { id: "keys" as ActiveTab, label: `API Keys (${keys.length})`, icon: KeyRound },
          { id: "logs" as ActiveTab, label: "Ingestion Audit Logs", icon: FileText },
          { id: "guide" as ActiveTab, label: "Integration Guide & Tester", icon: BookOpen },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? "bg-primary/10 text-primary border border-primary/20"
                  : "text-muted hover:text-foreground hover:bg-surface-muted border border-transparent"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      {activeTab === "keys" && (
        <ApiKeysTableTab
          keys={keys}
          isLoading={keysLoading}
          search={search}
          setSearch={setSearch}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          envFilter={envFilter}
          setEnvFilter={setEnvFilter}
          onEdit={(key) => {
            setEditingKey(key);
            setFormOpen(true);
          }}
          onRotate={(key) => setRotatingKey(key)}
          onRevoke={(key) => setRevokeDialog({ key, action: "revoke" })}
          onDelete={(key) => setRevokeDialog({ key, action: "delete" })}
          onViewLogs={(keyId) => {
            setLogKeyFilter(keyId);
            setActiveTab("logs");
          }}
        />
      )}

      {activeTab === "logs" && (
        <ExternalApiLogsTab
          keys={keys}
          selectedKeyFilter={logKeyFilter}
          setSelectedKeyFilter={setLogKeyFilter}
          enabled={canQuery && activeTab === "logs"}
        />
      )}

      {activeTab === "guide" && <ApiIntegrationGuideTab />}

      {/* Modals */}
      <ApiKeyFormModal
        open={formOpen}
        editingKey={editingKey}
        onClose={() => {
          setFormOpen(false);
          setEditingKey(null);
        }}
        onCreated={handleCreated}
      />

      <ApiKeySecretRevealModal
        open={secretReveal.open}
        mode={secretReveal.mode}
        rawApiKey={secretReveal.rawApiKey}
        keyRecord={secretReveal.keyRecord}
        graceExpiresAt={secretReveal.graceExpiresAt}
        onClose={() => setSecretReveal((prev) => ({ ...prev, open: false, rawApiKey: "" }))}
      />

      <ApiKeyRotateModal
        keyRecord={rotatingKey}
        onClose={() => setRotatingKey(null)}
        onRotated={handleRotated}
      />

      <ApiKeyRevokeDialog
        keyRecord={revokeDialog.key}
        action={revokeDialog.action}
        onClose={() => setRevokeDialog({ key: null, action: null })}
      />
    </div>
  );
}
