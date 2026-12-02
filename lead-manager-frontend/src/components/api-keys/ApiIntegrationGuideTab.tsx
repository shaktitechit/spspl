"use client";

import React, { useState } from "react";
import { Check, Copy, Play, Terminal, Loader2 } from "lucide-react";
import { LEAD_MANAGER_SERVICE_URL } from "@/lib/env";
import { toast } from "@/lib/toast";

const SAMPLE_PAYLOAD = JSON.stringify(
  {
    name: "Priya Verma",
    phone: "+919876543210",
    email: "priya.verma@example.com",
    company_name: "Verma Industrial Systems",
    requirement: "Looking for 20kVA Online UPS with 30-min battery backup",
    estimated_value: 250000,
    priority: "high",
    billing_address: {
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
    },
    products: [
      {
        product_name: "20kVA Online UPS",
        quantity: 2,
        unit: "pcs",
      },
    ],
    external_id: "TEST-WEB-001",
    channel: "contact_form",
  },
  null,
  2
);

export function ApiIntegrationGuideTab() {
  const baseUrl = LEAD_MANAGER_SERVICE_URL.replace(/\/+$/, "");
  const [testApiKey, setTestApiKey] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [payloadText, setPayloadText] = useState(SAMPLE_PAYLOAD);
  const [testing, setTesting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    status: number;
    durationMs: number;
    headers: Record<string, string>;
    body: unknown;
  } | null>(null);

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  };

  const runLiveTest = async () => {
    if (!testApiKey.trim()) {
      toast.error("Paste an API key (preferably a Test/Sandbox key) to run a request");
      return;
    }

    setTesting(true);
    setTestResult(null);
    const start = performance.now();
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-API-Key": testApiKey.trim(),
      };
      if (idempotencyKey.trim()) {
        headers["Idempotency-Key"] = idempotencyKey.trim();
      }

      const res = await fetch(`${baseUrl}/api/v1/external/leads`, {
        method: "POST",
        headers,
        body: payloadText,
      });

      const durationMs = Math.round(performance.now() - start);
      const headerSnapshot: Record<string, string> = {};
      [
        "x-request-id",
        "x-ratelimit-limit",
        "x-ratelimit-remaining",
        "x-ratelimit-reset",
        "retry-after",
        "x-api-key-warning",
      ].forEach((h) => {
        const val = res.headers.get(h);
        if (val) headerSnapshot[h] = val;
      });

      let body: unknown;
      try {
        body = await res.json();
      } catch {
        body = await res.text();
      }

      setTestResult({ status: res.status, durationMs, headers: headerSnapshot, body });
    } catch (err: any) {
      toast.error(err?.message || "Network error while calling external lead API");
    } finally {
      setTesting(false);
    }
  };

  const endpoints = [
    { method: "POST", path: `${baseUrl}/api/v1/external/leads`, scope: "leads:write", desc: "Ingest single lead" },
    { method: "POST", path: `${baseUrl}/api/v1/external/leads/batch`, scope: "leads:batch_write", desc: "Ingest batch (up to 100 leads)" },
    { method: "GET", path: `${baseUrl}/api/v1/external/leads/:ref`, scope: "leads:read_status", desc: "Check status by lead_id, lead_no, or external_id" },
    { method: "GET", path: `${baseUrl}/api/v1/external/health`, scope: "Public", desc: "Service liveness check" },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {/* Left: Reference & Endpoints */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <h3 className="text-sm font-bold text-foreground">External API v1 Endpoints</h3>
          <div className="space-y-2">
            {endpoints.map((ep) => (
              <div
                key={ep.path}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface-muted/30 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-primary">
                      {ep.method}
                    </span>
                    <code className="text-[11px] font-mono text-foreground truncate">{ep.path}</code>
                  </div>
                  <div className="mt-1 text-[11px] text-muted">
                    {ep.desc} · Scope: <code className="font-mono">{ep.scope}</code>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copy(ep.path, ep.path)}
                  className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer shrink-0"
                  title="Copy URL"
                >
                  {copiedId === ep.path ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Authentication, Rate Limits & Parameter Rules</h3>
          <ul className="space-y-2 text-xs text-muted leading-relaxed list-disc pl-4">
            <li>
              <strong className="text-foreground">Authentication:</strong> Send{" "}
              <code className="font-mono text-foreground">X-API-Key: lm_live_...</code> or{" "}
              <code className="font-mono text-foreground">Authorization: ApiKey lm_live_...</code>.
            </li>
            <li>
              <strong className="text-foreground">Required Parameters:</strong>{" "}
              <code className="font-mono text-foreground">name</code> (min 2 chars) plus at least one of{" "}
              <code className="font-mono text-foreground">phone</code> (7–15 digits) or{" "}
              <code className="font-mono text-foreground">email</code>.
            </li>
            <li>
              <strong className="text-foreground">Strict JSON Validation:</strong> Rejects malformed JSON (
              <code>400 INVALID_JSON</code>), non-JSON <code>Content-Type</code> (<code>415</code>), invalid GSTIN/email/phone, and unexpected keys when strict mode is enabled.
            </li>
            <li>
              <strong className="text-foreground">Rate-Limit Headers:</strong> Every authenticated call returns{" "}
              <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code>, <code>X-RateLimit-Reset</code>, and{" "}
              <code>Retry-After</code> on HTTP <code>429</code>.
            </li>
            <li>
              <strong className="text-foreground">Idempotency:</strong> Supply{" "}
              <code>Idempotency-Key</code> header and/or <code>external_id</code> to safely retry without duplicates.
            </li>
          </ul>
        </div>
      </div>

      {/* Right: Interactive Payload Tester */}
      <div className="rounded-2xl border border-border bg-card p-4 space-y-3 flex flex-col">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Interactive Payload & Parameter Tester</h3>
          </div>
          <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-300">
            Use Test Key for Dry-Run
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">X-API-Key *</label>
            <input
              type="password"
              value={testApiKey}
              onChange={(e) => setTestApiKey(e.target.value)}
              placeholder="lm_test_..."
              className="w-full rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs font-mono text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">Idempotency-Key (optional)</label>
            <input
              type="text"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="e.g. idem_2026_001"
              className="w-full rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs font-mono text-foreground"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-foreground">JSON Request Body</label>
            <button
              type="button"
              onClick={() => setPayloadText(SAMPLE_PAYLOAD)}
              className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              Reset Sample
            </button>
          </div>
          <textarea
            rows={11}
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            className="w-full rounded-xl border border-border bg-slate-950 p-3 font-mono text-[11px] text-slate-100 leading-relaxed focus:border-primary focus:outline-none"
          />
        </div>

        <button
          type="button"
          disabled={testing}
          onClick={() => void runLiveTest()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
        >
          {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Send Test Request to POST /api/v1/external/leads
        </button>

        {testResult && (
          <div className="space-y-2 rounded-xl border border-border bg-surface-muted/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className={`rounded-full px-2.5 py-0.5 font-bold ${
                  testResult.status >= 200 && testResult.status < 300
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                }`}
              >
                HTTP {testResult.status}
              </span>
              <span className="text-muted font-mono text-[11px]">{testResult.durationMs} ms</span>
            </div>

            {Object.keys(testResult.headers).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(testResult.headers).map(([hk, hv]) => (
                  <span
                    key={hk}
                    className="rounded bg-card border border-border px-2 py-0.5 font-mono text-[10px] text-muted"
                  >
                    <strong className="text-foreground">{hk}:</strong> {hv}
                  </span>
                ))}
              </div>
            )}

            <pre className="max-h-56 overflow-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[11px] text-slate-100">
              {typeof testResult.body === "string"
                ? testResult.body
                : JSON.stringify(testResult.body, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
