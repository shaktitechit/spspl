"use client";

import React from "react";
import { Trash2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { useDeleteAppReleaseMutation } from "@/store/api/appReleaseApiSlice";
import type { MobileAppRelease } from "@/types/appRelease";

interface DeleteReleaseModalProps {
  release: MobileAppRelease | null;
  onClose: () => void;
}

export function DeleteReleaseModal({ release, onClose }: DeleteReleaseModalProps) {
  const [deleteRelease, { isLoading }] = useDeleteAppReleaseMutation();

  if (!release) return null;

  const handleConfirm = async () => {
    try {
      await deleteRelease(release._id).unwrap();
      toast.success(`Deleted ${release.app_name} v${release.version_name}`);
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to delete release");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500">
              <Trash2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Delete App Release</h3>
              <p className="text-xs text-muted">This will remove the release from all users.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-surface-muted/60 p-3 text-xs">
          <p className="font-bold text-foreground">
            {release.app_name} — v{release.version_name} (Build {release.build_number})
          </p>
          <p className="mt-0.5 text-muted capitalize">
            {release.platform} • {release.channel} • {release.title}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:bg-surface-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoading}
            className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Delete Release
          </button>
        </div>
      </div>
    </div>
  );
}
