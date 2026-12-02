"use client";

import React, { useEffect, useMemo, useState } from "react";
import { KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { SlideOverDrawer } from "@/components/portal/shared/SlideOverDrawer";
import {
  useCreateApiKeyMutation,
  useUpdateApiKeyMutation,
  type ApiClientKeyRecord,
  type ApiKeyEnvironment,
  type ApiKeyScope,
  type CreateApiKeyResponse,
  type DedupeStrategy,
} from "@/store/api/slices/externalApiKeysApi";
import {
  useListLeadDepartmentsQuery,
  useListLeadSourcesQuery,
} from "@/store/api/slices/leadMastersApi";
import { useListUsersQuery } from "@/store/api/slices/usersApi";
import { toast } from "@/lib/toast";

interface ApiKeyFormModalProps {
  open: boolean;
  editingKey: ApiClientKeyRecord | null;
  onClose: () => void;
  onCreated: (result: CreateApiKeyResponse) => void;
}

const ALL_SCOPES: { value: ApiKeyScope; label: string; desc: string }[] = [
  { value: "leads:write", label: "leads:write", desc: "POST /api/v1/external/leads (single lead)" },
  { value: "leads:batch_write", label: "leads:batch_write", desc: "POST /api/v1/external/leads/batch" },
  { value: "leads:read_status", label: "leads:read_status", desc: "GET /api/v1/external/leads/:ref" },
];

const RATE_PRESETS = [
  { label: "Strict (15/m)", rpm: 15, rph: 200, rpd: 2000, batch: 20 },
  { label: "Standard (60/m)", rpm: 60, rph: 1000, rpd: 10000, batch: 50 },
  { label: "High Volume (300/m)", rpm: 300, rph: 5000, rpd: 50000, batch: 100 },
];

function extractUsersList(raw: unknown): Array<{ _id: string; name: string; email?: string }> {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as any[];
  const obj = raw as any;
  if (Array.isArray(obj.users)) return obj.users;
  if (Array.isArray(obj.items)) return obj.items;
  if (Array.isArray(obj.data)) return obj.data;
  return [];
}

export function ApiKeyFormModal({
  open,
  editingKey,
  onClose,
  onCreated,
}: ApiKeyFormModalProps) {
  const isEdit = Boolean(editingKey);

  const { data: sources = [] } = useListLeadSourcesQuery(undefined, { skip: !open });
  const { data: departments = [] } = useListLeadDepartmentsQuery(undefined, { skip: !open });
  const { data: usersRaw } = useListUsersQuery(undefined, { skip: !open });

  const users = useMemo(() => extractUsersList(usersRaw), [usersRaw]);

  const [createApiKey, { isLoading: creating }] = useCreateApiKeyMutation();
  const [updateApiKey, { isLoading: updating }] = useUpdateApiKeyMutation();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [environment, setEnvironment] = useState<ApiKeyEnvironment>("live");
  const [sourceName, setSourceName] = useState("");
  const [sourceCode, setSourceCode] = useState("");
  const [defaultDepartment, setDefaultDepartment] = useState("UPS/Batteries");
  const [defaultPriority, setDefaultPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [defaultAssignTo, setDefaultAssignTo] = useState("");
  const [defaultTagsText, setDefaultTagsText] = useState("");
  const [scopes, setScopes] = useState<ApiKeyScope[]>(["leads:write", "leads:read_status"]);
  const [rpm, setRpm] = useState(60);
  const [rph, setRph] = useState(1000);
  const [rpd, setRpd] = useState(10000);
  const [maxBatchSize, setMaxBatchSize] = useState(50);
  const [allowedIpsText, setAllowedIpsText] = useState("");
  const [allowedOriginsText, setAllowedOriginsText] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [strictUnknownFields, setStrictUnknownFields] = useState(true);
  const [requireExternalId, setRequireExternalId] = useState(false);
  const [dedupeStrategy, setDedupeStrategy] = useState<DedupeStrategy>("external_id_or_contact");
  const [dedupeWindowHours, setDedupeWindowHours] = useState(24);
  const [fieldMapRows, setFieldMapRows] = useState<Array<{ from: string; to: string }>>([]);

  useEffect(() => {
    if (!open) return;
    if (editingKey) {
      setName(editingKey.name || "");
      setDescription(editingKey.description || "");
      setEnvironment(editingKey.environment || "live");
      setSourceName(editingKey.source_name || "");
      setSourceCode(editingKey.source_code || "");
      setDefaultDepartment(editingKey.default_department || "UPS/Batteries");
      setDefaultPriority(editingKey.default_priority || "medium");
      const assignId =
        typeof editingKey.default_assign_to === "object" && editingKey.default_assign_to
          ? editingKey.default_assign_to._id
          : String(editingKey.default_assign_to || "");
      setDefaultAssignTo(assignId);
      setDefaultTagsText((editingKey.default_tags || []).join(", "));
      setScopes(editingKey.scopes?.length ? editingKey.scopes : ["leads:write"]);
      setRpm(editingKey.rate_limit?.requests_per_minute ?? 60);
      setRph(editingKey.rate_limit?.requests_per_hour ?? 1000);
      setRpd(editingKey.rate_limit?.requests_per_day ?? 10000);
      setMaxBatchSize(editingKey.rate_limit?.max_batch_size ?? 50);
      setAllowedIpsText((editingKey.allowed_ips || []).join(", "));
      setAllowedOriginsText((editingKey.allowed_origins || []).join(", "));
      setExpiresAt(editingKey.expires_at ? editingKey.expires_at.slice(0, 10) : "");
      setStrictUnknownFields(editingKey.validation_config?.strict_unknown_fields !== false);
      setRequireExternalId(Boolean(editingKey.validation_config?.require_external_id));
      setDedupeStrategy(editingKey.validation_config?.dedupe_strategy || "external_id_or_contact");
      setDedupeWindowHours(editingKey.validation_config?.dedupe_window_hours ?? 24);
      const fm = editingKey.validation_config?.field_mapping || {};
      setFieldMapRows(Object.entries(fm).map(([from, to]) => ({ from, to: String(to) })));
    } else {
      setName("");
      setDescription("");
      setEnvironment("live");
      setSourceName("");
      setSourceCode("");
      setDefaultDepartment("UPS/Batteries");
      setDefaultPriority("medium");
      setDefaultAssignTo("");
      setDefaultTagsText("");
      setScopes(["leads:write", "leads:read_status"]);
      setRpm(60);
      setRph(1000);
      setRpd(10000);
      setMaxBatchSize(50);
      setAllowedIpsText("");
      setAllowedOriginsText("");
      setExpiresAt("");
      setStrictUnknownFields(true);
      setRequireExternalId(false);
      setDedupeStrategy("external_id_or_contact");
      setDedupeWindowHours(24);
      setFieldMapRows([]);
    }
  }, [open, editingKey]);

  const toggleScope = (scope: ApiKeyScope) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("API key name is required");
    if (!sourceName.trim()) return toast.error("Lead source name is required");
    if (scopes.length === 0) return toast.error("Select at least one API scope");

    const splitCsv = (txt: string) =>
      txt
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

    const fieldMapping: Record<string, string> = {};
    for (const row of fieldMapRows) {
      if (row.from.trim() && row.to.trim()) {
        fieldMapping[row.from.trim()] = row.to.trim();
      }
    }

    const payload = {
      name: name.trim(),
      description: description.trim(),
      source_name: sourceName.trim(),
      source_code: sourceCode.trim() || undefined,
      default_department: defaultDepartment || "UPS/Batteries",
      default_departments: [defaultDepartment || "UPS/Batteries"],
      default_priority: defaultPriority,
      default_assign_to: defaultAssignTo || null,
      default_assign_users: defaultAssignTo ? [defaultAssignTo] : [],
      default_tags: splitCsv(defaultTagsText).map((t) => t.toLowerCase()),
      scopes,
      rate_limit: {
        requests_per_minute: Number(rpm) || 60,
        requests_per_hour: Number(rph) || 1000,
        requests_per_day: Number(rpd) || 10000,
        max_batch_size: Number(maxBatchSize) || 50,
      },
      allowed_ips: splitCsv(allowedIpsText),
      allowed_origins: splitCsv(allowedOriginsText),
      validation_config: {
        strict_unknown_fields: strictUnknownFields,
        require_external_id: requireExternalId,
        dedupe_strategy: dedupeStrategy,
        dedupe_window_hours: Number(dedupeWindowHours) || 24,
        field_mapping: fieldMapping,
      },
      expires_at: expiresAt ? new Date(`${expiresAt}T23:59:59.999Z`).toISOString() : null,
    };

    try {
      if (isEdit && editingKey) {
        await updateApiKey({ id: editingKey._id, body: payload }).unwrap();
        toast.success("API key settings updated");
        onClose();
      } else {
        const res = await createApiKey({ ...payload, environment }).unwrap();
        toast.success("API key generated");
        onCreated(res);
      }
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to save API key");
    }
  };

  const saving = creating || updating;

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit External API Key" : "Generate External API Key"}
      subtitle={
        isEdit
          ? `${editingKey?.key_prefix}_•••• (${editingKey?.environment?.toUpperCase()})`
          : "Configure source identity, scopes, rate limits, and JSON parameter rules"
      }
      icon={KeyRound}
      size="2xl"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="api-key-form"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isEdit ? "Save Changes" : "Generate API Key"}
          </button>
        </div>
      }
    >
      <form id="api-key-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {/* Section 1: Identity & Source */}
        <section className="space-y-3 rounded-xl border border-border/80 bg-surface-muted/20 p-4">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
            1. Identity & Lead Source
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Key Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Corporate Website Inquiry Form"
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            {!isEdit && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Environment *</label>
                <div className="grid grid-cols-2 gap-2">
                  {(["live", "test"] as ApiKeyEnvironment[]).map((env) => (
                    <button
                      key={env}
                      type="button"
                      onClick={() => setEnvironment(env)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold uppercase transition cursor-pointer ${
                        environment === env
                          ? env === "live"
                            ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          : "border-border bg-card text-muted hover:text-foreground"
                      }`}
                    >
                      {env === "live" ? "Live (Production)" : "Test (Dry-Run)"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Lead Source Name *</label>
              <input
                type="text"
                required
                list="existing-lead-sources-list"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="e.g. Website, TradeIndia, Justdial"
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
              <datalist id="existing-lead-sources-list">
                {sources.map((s) => (
                  <option key={s._id} value={s.name} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Source Code Slug <span className="text-muted font-normal">(auto-derived if empty)</span>
              </label>
              <input
                type="text"
                value={sourceCode}
                onChange={(e) => setSourceCode(e.target.value)}
                placeholder="e.g. corporate_website"
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-mono text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-foreground">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short notes about the external partner or application"
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section 2: Lead Routing Defaults */}
        <section className="space-y-3 rounded-xl border border-border/80 bg-surface-muted/20 p-4">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
            2. Default Lead Routing
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Default Department</label>
              <select
                value={defaultDepartment}
                onChange={(e) => setDefaultDepartment(e.target.value)}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {departments.length > 0 ? (
                  departments.map((d) => (
                    <option key={d._id} value={d.name}>
                      {d.name}
                    </option>
                  ))
                ) : (
                  <option value="UPS/Batteries">UPS/Batteries</option>
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Default Priority</label>
              <select
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(e.target.value as any)}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Auto-Assign User</label>
              <select
                value={defaultAssignTo}
                onChange={(e) => setDefaultAssignTo(e.target.value)}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">Unassigned (New Queue)</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} {u.email ? `(${u.email})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Default Tags <span className="text-muted font-normal">(comma-separated)</span>
              </label>
              <input
                type="text"
                value={defaultTagsText}
                onChange={(e) => setDefaultTagsText(e.target.value)}
                placeholder="e.g. inbound, website_form, ups"
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Scopes, Security & Rate Limits */}
        <section className="space-y-3 rounded-xl border border-border/80 bg-surface-muted/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
              3. Scopes, Rate Limits & Access Controls
            </h4>
            <div className="flex items-center gap-1.5">
              {RATE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setRpm(p.rpm);
                    setRph(p.rph);
                    setRpd(p.rpd);
                    setMaxBatchSize(p.batch);
                  }}
                  className="rounded-lg border border-border bg-card px-2 py-1 text-[10px] font-bold text-muted hover:text-foreground hover:border-primary/50 transition cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Permitted Scopes *</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {ALL_SCOPES.map((s) => {
                const active = scopes.includes(s.value);
                return (
                  <label
                    key={s.value}
                    className={`flex items-start gap-2 rounded-xl border p-2.5 cursor-pointer transition ${
                      active ? "border-primary bg-primary/5" : "border-border bg-card"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleScope(s.value)}
                      className="mt-0.5 accent-primary cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono font-bold text-foreground">{s.label}</div>
                      <div className="text-[10px] text-muted">{s.desc}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Req / Minute</label>
              <input
                type="number"
                min={1}
                max={10000}
                value={rpm}
                onChange={(e) => setRpm(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Req / Hour</label>
              <input
                type="number"
                min={1}
                max={500000}
                value={rph}
                onChange={(e) => setRph(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Req / Day</label>
              <input
                type="number"
                min={1}
                max={5000000}
                value={rpd}
                onChange={(e) => setRpd(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Max Batch Size</label>
              <input
                type="number"
                min={1}
                max={100}
                value={maxBatchSize}
                onChange={(e) => setMaxBatchSize(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Allowed IPs / CIDRs <span className="text-muted font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={allowedIpsText}
                onChange={(e) => setAllowedIpsText(e.target.value)}
                placeholder="e.g. 203.0.113.10, 10.0.0.0/24"
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-mono text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Allowed Origins <span className="text-muted font-normal">(browser forms)</span>
              </label>
              <input
                type="text"
                value={allowedOriginsText}
                onChange={(e) => setAllowedOriginsText(e.target.value)}
                placeholder="e.g. https://spspl.com"
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-mono text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Expiry Date <span className="text-muted font-normal">(optional)</span>
              </label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>
        </section>

        {/* Section 4: JSON Parameter Validation & Field Mapping */}
        <section className="space-y-3 rounded-xl border border-border/80 bg-surface-muted/20 p-4">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
            4. JSON Schema Parameter Validation & Deduplication
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={strictUnknownFields}
                onChange={(e) => setStrictUnknownFields(e.target.checked)}
                className="mt-0.5 accent-primary cursor-pointer"
              />
              <div>
                <div className="text-xs font-bold text-foreground">Strict Unknown-Field Rejection</div>
                <div className="text-[11px] text-muted">
                  Reject payloads containing unexpected JSON keys (prevents silent typos).
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={requireExternalId}
                onChange={(e) => setRequireExternalId(e.target.checked)}
                className="mt-0.5 accent-primary cursor-pointer"
              />
              <div>
                <div className="text-xs font-bold text-foreground">Require `external_id` Parameter</div>
                <div className="text-[11px] text-muted">
                  Enforce an upstream unique ID on every lead for deterministic idempotency.
                </div>
              </div>
            </label>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Deduplication Strategy</label>
              <select
                value={dedupeStrategy}
                onChange={(e) => setDedupeStrategy(e.target.value as DedupeStrategy)}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              >
                <option value="external_id_or_contact">External ID + Phone/Email Window (Recommended)</option>
                <option value="external_id">External ID Only</option>
                <option value="contact_window">Phone/Email Window Only</option>
                <option value="none">None (Idempotency-Key Header Only)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Contact Dedupe Window (Hours)</label>
              <input
                type="number"
                min={1}
                max={720}
                value={dedupeWindowHours}
                onChange={(e) => setDedupeWindowHours(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          {/* Field Mapping Editor */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-foreground">
                  Source Field Mapping <span className="text-muted font-normal">(optional)</span>
                </div>
                <div className="text-[11px] text-muted">
                  Map third-party JSON keys (e.g. <code>mobile_no</code>) to canonical fields (e.g. <code>phone</code>) before Zod validation.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFieldMapRows((prev) => [...prev, { from: "", to: "" }])}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-surface-muted transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Mapping
              </button>
            </div>

            {fieldMapRows.length > 0 && (
              <div className="space-y-2">
                {fieldMapRows.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={row.from}
                      onChange={(e) =>
                        setFieldMapRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, from: e.target.value } : r))
                        )
                      }
                      placeholder="Incoming key (e.g. full_name)"
                      className="flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-mono text-foreground"
                    />
                    <span className="text-xs text-muted">→</span>
                    <input
                      type="text"
                      value={row.to}
                      onChange={(e) =>
                        setFieldMapRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, to: e.target.value } : r))
                        )
                      }
                      placeholder="Canonical field (e.g. name)"
                      className="flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-mono text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => setFieldMapRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1.5 text-muted hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                      aria-label="Remove mapping row"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </form>
    </SlideOverDrawer>
  );
}
