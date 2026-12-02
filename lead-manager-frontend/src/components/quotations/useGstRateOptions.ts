"use client";

import { useMemo } from "react";
import { useListLeadGstRatesQuery } from "@/store/api";

export type GstRateOption = {
  rate: number;
  label: string;
  description?: string;
};

export const DEFAULT_GST_RATES: number[] = [0, 5, 12, 18, 28];

export const GST_OFF_TEXT_PRESETS: string[] = [
  "Tax Included",
  "Incl. of GST",
  "GST Exempt",
];

export const QUICK_ADD_GST_VALUE = "__quick_add_gst__";

export function formatGstRateLabel(rate: number): string {
  const rounded = Math.round(Number(rate) * 100) / 100;
  return `${rounded}%`;
}

/**
 * Loads active GST % slabs from the backend LeadGstRate master,
 * falling back to [0, 5, 12, 18, 28] while loading or if empty,
 * and preserving any custom GST rates already present on loaded items.
 */
export function useGstRateOptions(extraRates: Array<number | undefined | null> = []): {
  gstRateOptions: GstRateOption[];
  isLoading: boolean;
} {
  const { data, isLoading } = useListLeadGstRatesQuery();

  const gstRateOptions = useMemo(() => {
    const map = new Map<number, GstRateOption>();

    const baseList: GstRateOption[] =
      Array.isArray(data) && data.length > 0
        ? data
            .filter((r) => r.is_active !== false && Number.isFinite(Number(r.rate)))
            .map((r) => {
              const rate = Math.round(Number(r.rate) * 100) / 100;
              return {
                rate,
                label: (r.label && r.label.trim()) || formatGstRateLabel(rate),
                description: r.description?.trim() || undefined,
              };
            })
        : DEFAULT_GST_RATES.map((rate) => ({ rate, label: formatGstRateLabel(rate) }));

    for (const opt of baseList) {
      map.set(opt.rate, opt);
    }

    for (const raw of extraRates) {
      if (raw === undefined || raw === null) continue;
      const num = Number(raw);
      if (Number.isFinite(num) && num >= 0 && num <= 100) {
        const rate = Math.round(num * 100) / 100;
        if (!map.has(rate)) {
          map.set(rate, { rate, label: formatGstRateLabel(rate) });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => a.rate - b.rate);
  }, [data, extraRates]);

  return { gstRateOptions, isLoading };
}
