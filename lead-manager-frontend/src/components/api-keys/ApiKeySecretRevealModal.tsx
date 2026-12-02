"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, Copy, KeyRound, Terminal } from "lucide-react";
import { ModalOverlay } from "@/components/portal/shared/ModalOverlay";
import { LEAD_MANAGER_SERVICE_URL } from "@/lib/env";
import { toast } from "@/lib/toast";
import type { ApiClientKeyRecord } from "@/store/api/slices/externalApiKeysApi";

interface ApiKeySecretRevealModalProps {
  open: boolean;
  mode: "created" | "rotated";
  rawApiKey: string;
  keyRecord: ApiClientKeyRecord | null;
  graceExpiresAt?: string | null;
  onClose: () => void;
}

export function ApiKeySecretRevealModal({
  open,
  mode,
  rawApiKey,
  keyRecord,
  graceExpiresAt,
  onClose,
}: ApiKeySecretRevealModalProps) {
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  if (!open || !rawApiKey) return null;

  const baseUrl = LEAD_MANAGER_SERVICE_URL.replace(/\/+$/, "");
  const curlSnippet = `curl -X POST "${baseUrl}/api/v1/external/leads" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${rawApiKey}" \\
  -d '{
    "name": "Rahul Sharma",
    "phone": "+919876543210",
    "email": "rahul@example.com",
    "company_name": "Acme Power Solutions",
    "requirement": "Need 10kVA Online UPS quotation",
    "external_id": "EXT-TEST-001"
  }'`;

  const copyText = async (text: string, type: "key" | "curl") => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "key") {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2500);
        toast.success("API key copied to clipboard");
      } else {
        setCopiedCurl(true);
        setTimeout(() => setCopiedCurl(false), 2500);
        toast.success("cURL snippet copied to clipboard");
      }
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  };

  return (
    <ModalOverlay>
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-border/80 bg-surface-muted/40 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-foreground">
              {mode === "created" ? "API Key Generated" : "API Key Rotated"}
            </h3>
            <p className="text-xs text-muted truncate">
              {keyRecord?.name} · Source: {keyRecord?.source_name} ({keyRecord?.environment?.toUpperCase()})
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-800 dark:text-amber-200">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold">Save this secret key now — it will never be shown again.</p>
              <p className="mt-0.5 opacity-90">
                We only persist a one-way SHA-256 hash in the database. If lost, you will need to rotate this key.
              </p>
              {mode === "rotated" && graceExpiresAt && (
                <p className="mt-1 font-semibold">
                  Grace Window Active: Your previous key remains valid until{" "}
                  {new Date(graceExpiresAt).toLocaleString()}.
                </p>
              )}
            </div>
          </div>

          {/* Raw Key Box */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted">
              Secret API Key (`X-API-Key`)
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/60 p-2.5">
              <code className="flex-1 break-all font-mono text-xs sm:text-sm font-semibold text-foreground select-all">
                {rawApiKey}
              </code>
              <button
                type="button"
                onClick={() => void copyText(rawApiKey, "key")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-hover transition cursor-pointer"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey ? "Copied" : "Copy Key"}
              </button>
            </div>
          </div>

          {/* Quick Test Snippet */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                <Terminal className="h-3.5 w-3.5" /> Quick Verification cURL
              </span>
              <button
                type="button"
                onClick={() => void copyText(curlSnippet, "curl")}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
              >
                {copiedCurl ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                {copiedCurl ? "Copied" : "Copy cURL"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-border bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100 font-mono">
              {curlSnippet}
            </pre>
          </div>

          {/* Confirmation Checkbox */}
          <label className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-surface-muted/30 p-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
            />
            <span className="text-xs font-semibold text-foreground">
              I have copied and stored this API key in a secure location.
            </span>
          </label>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-border/80 bg-surface-muted/30 px-5 py-3.5">
          <button
            type="button"
            disabled={!confirmed}
            onClick={() => {
              setConfirmed(false);
              onClose();
            }}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
