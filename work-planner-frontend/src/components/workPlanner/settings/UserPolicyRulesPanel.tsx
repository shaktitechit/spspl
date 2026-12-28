"use client";

import React from "react";
import {
  AlertCircle,
  Camera,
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

        {/* 3. Geolocation Settings */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-2.5">
            <MapPin className="h-4 w-4 text-sky-500" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
              3. Geolocation Settings (My Scope)
            </h3>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Attendance Geolocation</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("attendanceGeolocationRequired", false))}
                onChange={(e) => setField("attendanceGeolocationRequired", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Field Visits Check-In Geolocation</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("visitCheckInGeolocationRequired", false))}
                onChange={(e) => setField("visitCheckInGeolocationRequired", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Field Visits Check-Out Geolocation</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("visitCheckOutGeolocationRequired", false))}
                onChange={(e) => setField("visitCheckOutGeolocationRequired", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>
        </div>

        {/* 6. Selfie Settings */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-2.5">
            <Camera className="h-4 w-4 text-emerald-500" />
            <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
              4. Selfie Settings (My Scope)
            </h3>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Attendance Selfie</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("attendanceSelfieRequired", false))}
                onChange={(e) => setField("attendanceSelfieRequired", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Field Visits Check-In Selfie</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("visitCheckInSelfieRequired", false))}
                onChange={(e) => setField("visitCheckInSelfieRequired", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border/60 bg-surface-muted/50 px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">Field Visits Check-Out Selfie</span>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(val("visitCheckOutSelfieRequired", false))}
                onChange={(e) => setField("visitCheckOutSelfieRequired", e.target.checked)}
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
