"use client";

import React from "react";
import { Ban, Loader2, Trash2, X } from "lucide-react";
import { ModalOverlay } from "@/components/portal/shared/ModalOverlay";
import {
  useDeleteApiKeyMutation,
  useRevokeApiKeyMutation,
  type ApiClientKeyRecord,
} from "@/store/api/slices/externalApiKeysApi";
import { toast } from "@/lib/toast";

interface ApiKeyRevokeDialogProps {
  keyRecord: ApiClientKeyRecord | null;
  action: "revoke" | "delete" | null;
  onClose: () => void;
}

export function ApiKeyRevokeDialog({ keyRecord, action, onClose }: ApiKeyRevokeDialogProps) {
  const [revokeApiKey, { isLoading: revoking }] = useRevokeApiKeyMutation();
  const [deleteApiKey, { isLoading: deleting }] = useDeleteApiKeyMutation();

  if (!keyRecord || !action) return null;

  const isLoading = revoking || deleting;
  const isDelete = action === "delete";

  const handleConfirm = async () => {
    try {
      if (isDelete) {
        await deleteApiKey(keyRecord._id).unwrap();
        toast.success(`API key "${keyRecord.name}" deleted`);
      } else {
        await revokeApiKey(keyRecord._id).unwrap();
        toast.success(`API key "${keyRecord.name}" revoked immediately`);
      }
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || `Failed to ${action} API key`);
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              {isDelete ? <Trash2 className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                {isDelete ? "Delete API Key" : "Revoke API Key Immediately"}
              </h3>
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

        <div className="p-5 space-y-3 text-xs text-muted leading-relaxed">
          <p>
            {isDelete
              ? "Deleting this API key immediately revokes access, clears Redis caches, and removes it from the active list. Existing leads and historical audit logs will remain intact."
              : "Revoking this API key immediately invalidates it (and any active rotation grace key) across Redis caches. Any external integration still sending this key will receive HTTP 401."}
          </p>
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3 space-y-1 text-[11px]">
            <div>
              <span className="font-semibold text-foreground">Key Prefix:</span>{" "}
              <code className="font-mono">{keyRecord.key_prefix}_••••</code>
            </div>
            <div>
              <span className="font-semibold text-foreground">Source:</span> {keyRecord.source_name} (
              {keyRecord.source_code})
            </div>
            <div>
              <span className="font-semibold text-foreground">Lifetime Requests:</span>{" "}
              {keyRecord.stats?.total_requests?.toLocaleString() || 0}
            </div>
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
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
          >
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isDelete ? "Delete Key" : "Revoke Now"}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
