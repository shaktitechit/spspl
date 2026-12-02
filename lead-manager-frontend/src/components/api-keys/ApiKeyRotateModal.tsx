"use client";

import React, { useState } from "react";
import { Loader2, RefreshCw, X } from "lucide-react";
import { ModalOverlay } from "@/components/portal/shared/ModalOverlay";
import {
  useRotateApiKeyMutation,
  type ApiClientKeyRecord,
  type RotateApiKeyResponse,
} from "@/store/api/slices/externalApiKeysApi";
import { toast } from "@/lib/toast";

interface ApiKeyRotateModalProps {
  keyRecord: ApiClientKeyRecord | null;
  onClose: () => void;
  onRotated: (result: RotateApiKeyResponse) => void;
}

const GRACE_OPTIONS = [
  { label: "Immediate Cutover (0h)", value: 0, desc: "Old key stops working right away." },
  { label: "12 Hours Grace", value: 12, desc: "Both old & new keys work for 12 hours." },
  { label: "24 Hours Grace (Recommended)", value: 24, desc: "Zero-downtime rotation window." },
  { label: "72 Hours Grace", value: 72, desc: "Extended migration window for external partners." },
];

export function ApiKeyRotateModal({ keyRecord, onClose, onRotated }: ApiKeyRotateModalProps) {
  const [graceHours, setGraceHours] = useState<number>(24);
  const [rotateApiKey, { isLoading }] = useRotateApiKeyMutation();

  if (!keyRecord) return null;

  const handleSubmit = async () => {
    try {
      const res = await rotateApiKey({ id: keyRecord._id, grace_hours: graceHours }).unwrap();
      toast.success("API key rotated successfully");
      onRotated(res);
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to rotate API key");
    }
  };

  return (
    <ModalOverlay onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <RefreshCw className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Rotate API Key</h3>
              <p className="text-xs text-muted truncate max-w-[260px]">{keyRecord.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-muted leading-relaxed">
            Generating a new secret replaces <code className="font-mono text-foreground">{keyRecord.key_prefix}_••••</code>.
            Choose how long the previous key stays valid during cutover:
          </p>

          <div className="space-y-2">
            {GRACE_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                  graceHours === opt.value
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-surface-muted/40"
                }`}
              >
                <input
                  type="radio"
                  name="grace_hours"
                  checked={graceHours === opt.value}
                  onChange={() => setGraceHours(opt.value)}
                  className="mt-0.5 accent-primary cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">{opt.label}</div>
                  <div className="text-[11px] text-muted">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border/80 bg-surface-muted/30 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
          >
            {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Rotate & Reveal New Key
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
