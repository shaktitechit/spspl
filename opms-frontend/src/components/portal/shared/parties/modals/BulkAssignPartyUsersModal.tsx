"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";

import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";
import { PartyAssignedUsersField } from "@/components/portal/shared/parties/components/PartyAssignedUsersField";
import { useBulkAssignPartyUsersMutation } from "@/store/api";
import { toast } from "@/lib/toast";
import { mutationRejectedMessage } from "@/lib/mutationMessages";

export type BulkAssignPartyUsersModalProps = {
  isOpen: boolean;
  selectedPartyIds: string[];
  onClose: () => void;
  onSuccess?: () => void;
};

type AssignMode = "add" | "replace" | "remove";

const MODE_OPTIONS: Array<{ value: AssignMode; label: string; hint: string }> = [
  { value: "add", label: "Add to existing", hint: "Keep current assignees and add selected users" },
  { value: "replace", label: "Replace existing", hint: "Overwrite assignees with selected users" },
  { value: "remove", label: "Remove selected", hint: "Unassign selected users from these parties" },
];

export function BulkAssignPartyUsersModal({
  isOpen,
  selectedPartyIds,
  onClose,
  onSuccess,
}: BulkAssignPartyUsersModalProps) {
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [mode, setMode] = useState<AssignMode>("add");
  const [bulkAssign, { isLoading }] = useBulkAssignPartyUsersMutation();

  useEffect(() => {
    if (!isOpen) return;
    setSelectedUserIds([]);
    setMode("add");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPartyIds.length === 0) return;
    if (mode !== "replace" && selectedUserIds.length === 0) {
      toast.error("Select at least one portal user.");
      return;
    }
    try {
      await bulkAssign({
        partyIds: selectedPartyIds,
        assigned_users: selectedUserIds,
        mode,
      }).unwrap();
      toast.success(`Updated assigned users for ${selectedPartyIds.length} party record(s).`);
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  return (
    <LargeModalPortal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        role="presentation"
        onClick={() => !isLoading && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-assign-users-title"
          className="w-full max-w-lg overflow-visible rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/15 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          <form onSubmit={handleSubmit}>
            <div className="border-b border-slate-100 px-5 py-4 dark:border-white/10">
              <h2
                id="bulk-assign-users-title"
                className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50"
              >
                <Users className="h-4 w-4 text-blue-600" />
                Assign Portal Users ({selectedPartyIds.length} selected)
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Assign or update portal user ownership across the selected parties.
              </p>
            </div>

            <div className="space-y-4 px-5 py-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Update Mode
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {MODE_OPTIONS.map((opt) => {
                    const active = mode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isLoading}
                        onClick={() => setMode(opt.value)}
                        className={`rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
                          active
                            ? "border-blue-600 bg-blue-50/70 text-blue-800 dark:border-blue-500 dark:bg-blue-500/15 dark:text-blue-200"
                            : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
                        }`}
                      >
                        <div className="text-xs font-semibold">{opt.label}</div>
                        <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                          {opt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <PartyAssignedUsersField
                value={selectedUserIds}
                onChange={setSelectedUserIds}
                disabled={isLoading}
                enabled={isOpen}
                label={mode === "remove" ? "Users to Remove" : "Portal Users"}
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-white/10">
              <button
                type="button"
                disabled={isLoading}
                onClick={onClose}
                className="rounded-lg border border-slate-200/95 px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? "Saving..." : "Apply to Selected"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </LargeModalPortal>
  );
}
