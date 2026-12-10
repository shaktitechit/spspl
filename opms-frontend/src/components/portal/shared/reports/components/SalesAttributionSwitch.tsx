"use client";

import React from "react";
import { UserCheck, Users } from "lucide-react";
import type { SalesAttributionMode } from "../types/projectionsAchievements.types";

interface SalesAttributionSwitchProps {
  value: SalesAttributionMode;
  onChange: (mode: SalesAttributionMode) => void;
}

/** Segmented toggle between order-level sales person and equal-split party assigned users. */
export function SalesAttributionSwitch({
  value,
  onChange,
}: SalesAttributionSwitchProps) {
  return (
    <div
      className="inline-flex h-8 items-center rounded-lg border border-border bg-surface-muted/60 p-0.5"
      role="group"
      aria-label="Sales Person Attribution Mode"
    >
      <button
        type="button"
        onClick={() => onChange("order_rep")}
        className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-2xs font-semibold transition ${
          value === "order_rep"
            ? "bg-card text-primary shadow-2xs"
            : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
        }`}
        title="List sales persons from each order (assigned sales user / creator)"
      >
        <UserCheck className="size-3" />
        <span>Order Sales Person</span>
      </button>
      <button
        type="button"
        onClick={() => onChange("party_assigned")}
        className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-2xs font-semibold transition ${
          value === "party_assigned"
            ? "bg-card text-primary shadow-2xs"
            : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
        }`}
        title="List users assigned to each party and divide order quantity & value equally among them"
      >
        <Users className="size-3" />
        <span>Party Assigned Users</span>
        <span className="rounded bg-primary/10 px-1 py-0.2 text-[9px] font-bold text-primary">
          ÷ Equal
        </span>
      </button>
    </div>
  );
}
