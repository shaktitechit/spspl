"use client";

import React from "react";
import {
  AlertCircle,
  Clock,
  DollarSign,
  MapPin,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { UserPolicyOverrides } from "@/utils/userWorkPlannerSettings";

export type UserPolicyRulesPanelProps = {
  useCustomPolicies: boolean;
  onToggleCustomPolicies: (enabled: boolean) => void;
  policyOverrides: UserPolicyOverrides;
  onChangeOverrides: (next: UserPolicyOverrides) => void;
  effectivePolicies?: Record<string, any>;
  readOnly?: boolean;
};

export function UserPolicyRulesPanel({
  useCustomPolicies,
  onToggleCustomPolicies,
  policyOverrides,
  onChangeOverrides,
  effectivePolicies = {},
  readOnly = false,
}: UserPolicyRulesPanelProps) {
  function val<K extends keyof UserPolicyOverrides>(key: K, fallback: any): any {
    const o = policyOverrides[key];
    if (o !== undefined && o !== null) return o;
    if (effectivePolicies[key] !== undefined && effectivePolicies[key] !== null) {
      return effectivePolicies[key];
    }
    return fallback;
  }

  function isOverridden(key: keyof UserPolicyOverrides): boolean {
    const o = policyOverrides[key];
    return o !== undefined && o !== null;
  }

  function setField<K extends keyof UserPolicyOverrides>(key: K, value: UserPolicyOverrides[K]) {
    if (readOnly) return;
    if (!useCustomPolicies) {
      onToggleCustomPolicies(true);
    }
    onChangeOverrides({
      ...policyOverrides,
      [key]: value,
    });
  }

  function handleResetAll() {
    if (readOnly) return;
    onToggleCustomPolicies(false);
    onChangeOverrides({});
  }

  return (
    <div className="space-y-5">
      {/* Top Mode Toggle Banner */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-foreground flex items-center gap-2">
              Per-User Policy &amp; Rules
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                  useCustomPolicies
                    ? "bg-primary/15 text-primary border border-primary/20"
                    : "bg-surface-muted text-muted border border-border"
                }`}
              >
                {useCustomPolicies ? "Custom Rules Active" : "Inheriting Organisation Defaults"}
              </span>
            </h2>
            <p className="text-xs text-muted mt-0.5 max-w-2xl">
              {useCustomPolicies
                ? "Custom rules configured below override the organisation-wide defaults for this specific user. Click Save User Settings to persist."
                : "This user currently inherits all rules from the Organisation Default Policy & Rules. Enable custom rules to set user-specific limits and cutoffs."}
            </p>
          </div>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-bold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={useCustomPolicies}
                onChange={(e) => onToggleCustomPolicies(e.target.checked)}
                className="h-4 w-4 accent-primary rounded"
              />
              <span>Enable Custom Policies</span>
            </label>
            {useCustomPolicies && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted hover:text-foreground hover:bg-surface-muted transition cursor-pointer"
                title="Clear all overrides and inherit organisation defaults"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Inherit All</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Policy Sections Grid */}
      <div className={`grid gap-5 lg:grid-cols-2 ${!useCustomPolicies ? "opacity-80" : ""}`}>
        {/* 1. Work Planning & Submission Rules */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Clock className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
              1. Planning &amp; Submission Rules
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Plan Cutoff Time</span>
                {isOverridden("planSubmissionCutoffTime") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="time"
                disabled={readOnly}
                value={String(val("planSubmissionCutoffTime", "09:00"))}
                onChange={(e) => setField("planSubmissionCutoffTime", e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Max Advance Days</span>
                {isOverridden("maxAdvancePlanningDays") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={1}
                max={60}
                disabled={readOnly}
                value={Number(val("maxAdvancePlanningDays", 14))}
                onChange={(e) => setField("maxAdvancePlanningDays", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Max Backdated Days</span>
                {isOverridden("maxAllowedBackdatedDays") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={0}
                max={30}
                disabled={readOnly}
                value={Number(val("maxAllowedBackdatedDays", 2))}
                onChange={(e) => setField("maxAllowedBackdatedDays", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Morning Reminder</span>
                {isOverridden("morningPlanningReminderTime") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="time"
                disabled={readOnly}
                value={String(val("morningPlanningReminderTime", "08:30"))}
                onChange={(e) => setField("morningPlanningReminderTime", e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Allow Backdated Plans</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("allowBackdatedPlans", false))}
                onChange={(e) => setField("allowBackdatedPlans", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>
        </div>

        {/* 2. Day-End Reporting & Restrictions */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <ShieldAlert className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
              2. Day-End &amp; Governance Restrictions
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Day-End Cutoff Time</span>
                {isOverridden("dayEndCutoffTime") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="time"
                disabled={readOnly}
                value={String(val("dayEndCutoffTime", "22:00"))}
                onChange={(e) => setField("dayEndCutoffTime", e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Evening Reminder</span>
                {isOverridden("eveningDayEndReminderTime") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="time"
                disabled={readOnly}
                value={String(val("eveningDayEndReminderTime", "20:00"))}
                onChange={(e) => setField("eveningDayEndReminderTime", e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Directive Escalation (Hours)</span>
                {isOverridden("directiveEscalationHours") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={1}
                disabled={readOnly}
                value={Number(val("directiveEscalationHours", 48))}
                onChange={(e) => setField("directiveEscalationHours", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Block Next-Day Plan if Day-End Pending</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("blockNextDayPlanIfDayEndPending", true))}
                onChange={(e) => setField("blockNextDayPlanIfDayEndPending", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Block Planning if Senior Objections Unresolved</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("blockPlanningIfSeniorObjectionsUnresolved", true))}
                onChange={(e) => setField("blockPlanningIfSeniorObjectionsUnresolved", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>
        </div>

        {/* 3. Expense Claims & Allowance Limits */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <DollarSign className="h-4 w-4 text-emerald-500" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
              3. Expense &amp; Allowance Limits
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Daily Outstation Limit (₹)</span>
                {isOverridden("dailyOutstationAllowanceLimit") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={0}
                disabled={readOnly}
                value={Number(val("dailyOutstationAllowanceLimit", 600))}
                onChange={(e) => setField("dailyOutstationAllowanceLimit", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>2-Wheeler Fuel (₹/km)</span>
                {isOverridden("fuelRateTwoWheelerPerKm") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                disabled={readOnly}
                value={Number(val("fuelRateTwoWheelerPerKm", 3.5))}
                onChange={(e) => setField("fuelRateTwoWheelerPerKm", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>4-Wheeler Fuel (₹/km)</span>
                {isOverridden("fuelRateFourWheelerPerKm") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                disabled={readOnly}
                value={Number(val("fuelRateFourWheelerPerKm", 6.0))}
                onChange={(e) => setField("fuelRateFourWheelerPerKm", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Receipt Threshold (₹)</span>
                {isOverridden("receiptRequiredThresholdAmount") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={0}
                disabled={readOnly}
                value={Number(val("receiptRequiredThresholdAmount", 200))}
                onChange={(e) => setField("receiptRequiredThresholdAmount", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Submission Window (Days)</span>
                {isOverridden("expenseSubmissionWindowDays") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={0}
                disabled={readOnly}
                value={Number(val("expenseSubmissionWindowDays", 3))}
                onChange={(e) => setField("expenseSubmissionWindowDays", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Two-Level Approval Required</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("twoLevelApprovalRequired", false))}
                onChange={(e) => setField("twoLevelApprovalRequired", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>
        </div>

        {/* 4. Field Visits & GPS Geofencing */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <MapPin className="h-4 w-4 text-sky-500" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
              4. Field Visits &amp; GPS Geofencing
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Geofence Tolerance (m)</span>
                {isOverridden("geofenceToleranceMeters") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={50}
                disabled={readOnly}
                value={Number(val("geofenceToleranceMeters", 500))}
                onChange={(e) => setField("geofenceToleranceMeters", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Min Visit Duration (min)</span>
                {isOverridden("minVisitDurationMinutes") && (
                  <span className="text-[9px] font-bold text-primary uppercase">Custom</span>
                )}
              </label>
              <input
                type="number"
                min={0}
                disabled={readOnly}
                value={Number(val("minVisitDurationMinutes", 15))}
                onChange={(e) => setField("minVisitDurationMinutes", Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Mandatory GPS Check-In</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("mandatoryGpsCheckIn", true))}
                onChange={(e) => setField("mandatoryGpsCheckIn", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Mandatory Visit Photo</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("mandatoryVisitPhoto", false))}
                onChange={(e) => setField("mandatoryVisitPhoto", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Allow Offline Visit Logging</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("allowOfflineVisitLogging", true))}
                onChange={(e) => setField("allowOfflineVisitLogging", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>
        </div>
      </div>

      {!useCustomPolicies && (
        <div className="rounded-xl border border-border bg-surface-muted/60 p-3 text-xs text-muted flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-primary shrink-0" />
          <span>
            Editing any field above automatically enables Custom Policies for this user. Click{" "}
            <strong className="text-foreground">Save User Settings</strong> to apply.
          </span>
        </div>
      )}
    </div>
  );
}
