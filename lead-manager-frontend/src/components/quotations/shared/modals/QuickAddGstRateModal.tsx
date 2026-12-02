"use client";

import React, { useEffect, useState } from "react";
import { Plus, X, Percent, Loader2 } from "lucide-react";
import { useCreateLeadGstRateMutation } from "@/store/api";
import { toast } from "@/lib/toast";
import { mutationRejectedMessage } from "@/lib/mutationMessages";
import { formatGstRateLabel } from "../../useGstRateOptions";

type QuickAddGstRateModalProps = {
  open: boolean;
  onClose: () => void;
  existingRates?: number[];
  onCreated: (rate: number) => void;
};

const SUGGESTED_CUSTOM_SLABS = [0.25, 1, 3, 7.5, 8.9, 13.8, 40];

export function QuickAddGstRateModal({
  open,
  onClose,
  existingRates = [],
  onCreated,
}: QuickAddGstRateModalProps) {
  const [rateInput, setRateInput] = useState("");
  const [description, setDescription] = useState("");
  const [createGstRate, { isLoading }] = useCreateLeadGstRateMutation();

  useEffect(() => {
    if (open) {
      setRateInput("");
      setDescription("");
    }
  }, [open]);

  if (!open) return null;

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = rateInput.trim();
    if (!trimmed) {
      toast.error("Please enter a GST percentage");
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      toast.error("GST rate must be between 0 and 100");
      return;
    }
    const normalizedRate = Math.round(parsed * 100) / 100;

    if (existingRates.some((r) => Math.round(Number(r) * 100) / 100 === normalizedRate)) {
      toast.info(`GST ${formatGstRateLabel(normalizedRate)} is already available and has been selected`);
      onCreated(normalizedRate);
      onClose();
      return;
    }

    try {
      const created = await createGstRate({
        rate: normalizedRate,
        label: formatGstRateLabel(normalizedRate),
        description: description.trim() || undefined,
      }).unwrap();
      const finalRate = Number.isFinite(Number(created?.rate)) ? Number(created.rate) : normalizedRate;
      toast.success(`GST ${formatGstRateLabel(finalRate)} added`);
      onCreated(finalRate);
      onClose();
    } catch (err: unknown) {
      const msg = mutationRejectedMessage(err) || "Failed to add GST rate";
      // If another user already created this exact slab, select it cleanly
      if (msg.toLowerCase().includes("already exists")) {
        toast.info(`GST ${formatGstRateLabel(normalizedRate)} already exists and has been selected`);
        onCreated(normalizedRate);
        onClose();
        return;
      }
      toast.error(msg);
    }
  };

  const quickSuggestions = SUGGESTED_CUSTOM_SLABS.filter(
    (s) => !existingRates.some((r) => Math.round(Number(r) * 100) / 100 === s)
  );

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-3.5 dark:border-white/10 dark:bg-slate-800/60">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              <Percent className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Quick Add GST Rate
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Add a reusable custom GST % slab for quotations
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              GST Rate (%) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                autoFocus
                required
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                placeholder="e.g. 3, 8.9, 13.8, 40"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-9 text-sm font-bold text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-white/10 dark:bg-slate-950 dark:text-white font-mono"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-bold text-slate-400">
                %
              </span>
            </div>
            {quickSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] font-semibold text-slate-400">Quick pick:</span>
                {quickSuggestions.map((slab) => (
                  <button
                    key={slab}
                    type="button"
                    onClick={() => setRateInput(String(slab))}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-950/50 cursor-pointer transition"
                  >
                    {slab}%
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Description / Note <span className="text-[11px] font-normal text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Solar composite rate, Luxury slab, Special item..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-white/10 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
            <button
              type="button"
              disabled={isLoading}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Save &amp; Select GST
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
