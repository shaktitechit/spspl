"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Eye, Mail, Plus, RefreshCw, Save, ShieldAlert, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGetAttendanceSettingsQuery,
  useGetEmailAutomationLogsQuery,
  useUpdateAttendanceSettingsMutation,
} from "@/store/api/attendanceApiSlice";
import type {
  EmailAutomationRuleConfig,
  EmailAutomationRuleKey,
  EmailAutomationRules,
  EmailRecipientType,
} from "@/types/hrms";
import { AutomationRulesHeader } from "../AutomationRulesHeader";

const DEFAULT_RULE_CONFIG = (
  subjectTemplate: string,
  bodyTemplate: string,
  recipients: EmailRecipientType[] = ["employee"]
): EmailAutomationRuleConfig => ({
  enabled: false,
  recipients,
  customEmails: [],
  subjectTemplate,
  bodyTemplate,
});

const DEFAULT_EMAIL_RULES: EmailAutomationRules = {
  enabled: false,
  templateName: "company_letterhead",
  senderName: "",
  hrSenderName: "",
  hrSenderEmail: "",
  replyHandlerName: "",
  replyToEmail: "",
  ccEmails: [],
  lateArrivalAlert: {
    ...DEFAULT_RULE_CONFIG(
      "Late Arrival Alert: {{employeeName}} ({{date}})",
      "Hi {{employeeName}},\n\nYou punched in at {{punchTime}} on {{date}}, which is {{lateMinutes}} minutes past your shift start ({{shiftName}}).\n\nWorkspace: {{workspaceName}}"
    ),
    minLateMinutes: 0,
  },
  earlyOutAlert: DEFAULT_RULE_CONFIG(
    "Early Check-Out Alert: {{employeeName}} ({{date}})",
    "Hi {{employeeName}},\n\nYou checked out early at {{punchTime}} on {{date}} ({{earlyOutMinutes}} minutes before shift end).\n\nWorkspace: {{workspaceName}}"
  ),
  absentCutoffAlert: DEFAULT_RULE_CONFIG(
    "Marked Absent After Cutoff: {{employeeName}} ({{date}})",
    "Hi {{employeeName}},\n\nNo attendance punch was recorded before the cutoff time on {{date}}, so your status has been marked Absent.\n\nWorkspace: {{workspaceName}}"
  ),
  breakExceededAlert: DEFAULT_RULE_CONFIG(
    "Break Limit Exceeded: {{employeeName}} ({{date}})",
    "Hi {{employeeName}},\n\nYour total break duration on {{date}} reached {{breakMinutes}} minutes, exceeding the workspace limit.\n\nWorkspace: {{workspaceName}}"
  ),
  overtimeLoggedAlert: DEFAULT_RULE_CONFIG(
    "Overtime Logged: {{employeeName}} ({{overtimeMinutes}} min)",
    "Hi {{employeeName}},\n\nYou ({{employeeCode}}) logged {{overtimeMinutes}} minutes of overtime on {{date}}.\n\nWorkspace: {{workspaceName}}"
  ),
  regularisationRequestAlert: DEFAULT_RULE_CONFIG(
    "Attendance Regularisation Update: {{employeeName}} ({{date}})",
    "Hi {{employeeName}},\n\nYour attendance regularisation on {{date}} has been {{status}}.\n\nWorkspace: {{workspaceName}}"
  ),
  morningSummaryDigest: {
    ...DEFAULT_RULE_CONFIG(
      "Morning Attendance Digest — {{workspaceName}} ({{date}})",
      "Morning Attendance Digest for {{workspaceName}} on {{date}}:\n\nPresent: {{presentCount}}\nLate: {{lateCount}}\nAbsent: {{absentCount}}\nOvertime Employees: {{overtimeCount}}",
      ["hr_admin"]
    ),
    sendTime: "10:30",
  },
  eveningSummaryDigest: {
    ...DEFAULT_RULE_CONFIG(
      "Evening Attendance Digest — {{workspaceName}} ({{date}})",
      "Evening Attendance Digest for {{workspaceName}} on {{date}}:\n\nPresent: {{presentCount}}\nLate: {{lateCount}}\nAbsent: {{absentCount}}\nOvertime Employees: {{overtimeCount}}",
      ["hr_admin"]
    ),
    sendTime: "19:30",
  },
  dailySummaryDigest: {
    ...DEFAULT_RULE_CONFIG(
      "Daily Attendance Summary — {{workspaceName}} ({{date}})",
      "Daily Attendance Digest for {{workspaceName}} on {{date}}:\n\nPresent: {{presentCount}}\nLate: {{lateCount}}\nAbsent: {{absentCount}}\nOvertime Employees: {{overtimeCount}}",
      ["hr_admin"]
    ),
    sendTime: "19:00",
    includeAbsentList: true,
    includeLateList: true,
    includeOvertimeList: true,
  },
};

const RULE_META: Array<{
  key: EmailAutomationRuleKey;
  title: string;
  description: string;
  variables: string[];
}> = [
  {
    key: "lateArrivalAlert",
    title: "Late Arrival Alert",
    description: "Send when an employee punches in past shift start + grace period.",
    variables: ["{{employeeName}}", "{{punchTime}}", "{{lateMinutes}}", "{{shiftName}}", "{{date}}"],
  },
  {
    key: "earlyOutAlert",
    title: "Early Check-Out Alert",
    description: "Send when an employee checks out before shift end minus grace period.",
    variables: ["{{employeeName}}", "{{punchTime}}", "{{earlyOutMinutes}}", "{{shiftName}}", "{{date}}"],
  },
  {
    key: "absentCutoffAlert",
    title: "Absent After Cutoff Alert",
    description: "Send when the daily cutoff job marks an unpunched employee absent.",
    variables: ["{{employeeName}}", "{{date}}", "{{workspaceName}}"],
  },
  {
    key: "breakExceededAlert",
    title: "Break Limit Exceeded Alert",
    description: "Send when an employee's total break duration exceeds max break minutes.",
    variables: ["{{employeeName}}", "{{breakMinutes}}", "{{date}}"],
  },
  {
    key: "overtimeLoggedAlert",
    title: "Overtime Logged Alert",
    description: "Send when overtime is credited at check-out.",
    variables: ["{{employeeName}}", "{{employeeCode}}", "{{overtimeMinutes}}", "{{date}}"],
  },
  {
    key: "regularisationRequestAlert",
    title: "Regularisation Status Alert",
    description: "Send when a regularisation request is approved or rejected.",
    variables: ["{{employeeName}}", "{{status}}", "{{date}}"],
  },
  {
    key: "morningSummaryDigest",
    title: "Morning Summary Digest (10:30 AM)",
    description: "Scheduled morning HR digest with the 6-column employee attendance table.",
    variables: ["{{workspaceName}}", "{{date}}", "{{presentCount}}", "{{lateCount}}", "{{absentCount}}", "{{overtimeCount}}"],
  },
  {
    key: "eveningSummaryDigest",
    title: "Evening Summary Digest (7:30 PM)",
    description: "Scheduled evening HR digest with check-in, check-out, status & remarks table.",
    variables: ["{{workspaceName}}", "{{date}}", "{{presentCount}}", "{{lateCount}}", "{{absentCount}}", "{{overtimeCount}}"],
  },
];

const RECIPIENT_OPTIONS: Array<{ value: EmailRecipientType; label: string }> = [
  { value: "employee", label: "Employee" },
  { value: "manager", label: "Reporting Manager" },
  { value: "hr_admin", label: "HR / Primary Contact" },
  { value: "custom", label: "Custom Emails" },
];

export default function EmailsAutomationRulesPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: settingsRes, isLoading } = useGetAttendanceSettingsQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateSettings, { isLoading: saving }] = useUpdateAttendanceSettingsMutation();

  const [logPage, setLogPage] = useState(1);
  const {
    data: logsRes,
    isFetching: logsFetching,
    refetch: refetchLogs,
  } = useGetEmailAutomationLogsQuery(
    { workspaceId: workspaceId || "", page: logPage, limit: 10 },
    { skip: !workspaceId }
  );

  const [emailRules, setEmailRules] = useState<EmailAutomationRules>(DEFAULT_EMAIL_RULES);
  const [ccDraft, setCcDraft] = useState("");
  const [previewRuleKey, setPreviewRuleKey] = useState<EmailAutomationRuleKey | null>(null);

  useEffect(() => {
    const e = settingsRes?.data.settings?.emailAutomationRules;
    if (e) {
      setEmailRules({
        ...DEFAULT_EMAIL_RULES,
        ...e,
        hrSenderName: e.hrSenderName || e.senderName || "",
        hrSenderEmail: e.hrSenderEmail || "",
        replyHandlerName: e.replyHandlerName || "",
        lateArrivalAlert: { ...DEFAULT_EMAIL_RULES.lateArrivalAlert, ...(e.lateArrivalAlert || {}) },
        earlyOutAlert: { ...DEFAULT_EMAIL_RULES.earlyOutAlert, ...(e.earlyOutAlert || {}) },
        absentCutoffAlert: { ...DEFAULT_EMAIL_RULES.absentCutoffAlert, ...(e.absentCutoffAlert || {}) },
        breakExceededAlert: { ...DEFAULT_EMAIL_RULES.breakExceededAlert, ...(e.breakExceededAlert || {}) },
        overtimeLoggedAlert: { ...DEFAULT_EMAIL_RULES.overtimeLoggedAlert, ...(e.overtimeLoggedAlert || {}) },
        regularisationRequestAlert: {
          ...DEFAULT_EMAIL_RULES.regularisationRequestAlert,
          ...(e.regularisationRequestAlert || {}),
        },
        morningSummaryDigest: {
          ...DEFAULT_EMAIL_RULES.morningSummaryDigest!,
          ...(e.morningSummaryDigest || {}),
        },
        eveningSummaryDigest: {
          ...DEFAULT_EMAIL_RULES.eveningSummaryDigest!,
          ...(e.eveningSummaryDigest || {}),
        },
        dailySummaryDigest: { ...DEFAULT_EMAIL_RULES.dailySummaryDigest, ...(e.dailySummaryDigest || {}) },
      });
    }
  }, [settingsRes]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const updateRule = (key: EmailAutomationRuleKey, patch: Partial<EmailAutomationRuleConfig>) => {
    setEmailRules((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || DEFAULT_EMAIL_RULES.dailySummaryDigest), ...patch },
    }));
  };

  const addCcEmails = async (raw: string) => {
    const incoming = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@"));
    if (incoming.length === 0) {
      if (raw.trim()) toast.error("Please enter a valid email address");
      return;
    }
    const nextCc = Array.from(new Set([...(emailRules.ccEmails || []), ...incoming]));
    setEmailRules((prev) => ({
      ...prev,
      ccEmails: nextCc,
    }));
    setCcDraft("");
    if (workspaceId) {
      try {
        await updateSettings({
          workspaceId,
          body: { emailAutomationRules: { ccEmails: nextCc } },
        }).unwrap();
        toast.success("Digest CC recipient(s) saved");
      } catch {
        toast.error("Failed to save CC recipient(s)");
      }
    }
  };

  const removeCcEmail = async (email: string) => {
    const nextCc = (emailRules.ccEmails || []).filter((c) => c !== email);
    setEmailRules((prev) => ({
      ...prev,
      ccEmails: nextCc,
    }));
    if (workspaceId) {
      try {
        await updateSettings({
          workspaceId,
          body: { emailAutomationRules: { ccEmails: nextCc } },
        }).unwrap();
        toast.success("Removed CC recipient");
      } catch {
        toast.error("Failed to remove CC recipient");
      }
    }
  };

  const fillFromWorkspaceContact = () => {
    const contact = workspace?.organizationProfile?.primaryContact;
    if (!contact?.email && !contact?.name) {
      toast.error("No primary contact configured in Workspace Profile");
      return;
    }
    setEmailRules((prev) => ({
      ...prev,
      hrSenderName: contact.name || prev.hrSenderName || workspace?.name || "",
      hrSenderEmail: contact.email || prev.hrSenderEmail || "",
      replyHandlerName: contact.name || prev.replyHandlerName || "",
      replyToEmail: contact.email || prev.replyToEmail || "",
    }));
    toast.success("Populated HR Sender & Reply Handler from Workspace Profile");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    const pendingCc = ccDraft
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@"));
    const finalCcEmails = Array.from(new Set([...(emailRules.ccEmails || []), ...pendingCc]));
    if (pendingCc.length > 0) setCcDraft("");
    try {
      await updateSettings({
        workspaceId,
        body: {
          emailAutomationRules: {
            ...emailRules,
            senderName: emailRules.hrSenderName || emailRules.senderName || "",
            ccEmails: finalCcEmails,
          },
        },
      }).unwrap();
      setEmailRules((prev) => ({ ...prev, ccEmails: finalCcEmails }));
      toast.success("HR email settings & automation rules saved");
    } catch {
      toast.error("Failed to save email automation rules");
    }
  };

  const activeEmailRulesCount = RULE_META.filter((m) => emailRules[m.key]?.enabled).length;
  const logs = logsRes?.data.logs || [];
  const pagination = logsRes?.data.pagination;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <AutomationRulesHeader
        title="Emails Automation Rules"
        description="Configure automated email alerts for punctuality, breaks, overtime, regularisation, and daily attendance digests."
        actions={
          <button
            type="submit"
            disabled={saving || isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Email Rules"}</span>
          </button>
        }
      />

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Email Engine</span>
            <Mail className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {emailRules.enabled ? "Enabled" : "Paused"}
          </p>
          <p className="mt-1 text-[11px] text-muted">Master workspace email automation</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Active Triggers</span>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {activeEmailRulesCount} / {RULE_META.length}
          </p>
          <p className="mt-1 text-[11px] text-muted">Configured event & digest triggers</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Logged Deliveries</span>
            <ShieldAlert className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">{pagination?.total ?? 0}</p>
          <p className="mt-1 text-[11px] text-muted">Total audited email events</p>
        </div>
      </div>

      {/* HR Sender, Reply & CC Details */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">HR Sender, Reply &amp; CC Details</h2>
            <p className="text-[11px] text-muted">
              Configure the HR email address that sends alerts, who handles employee replies, and default CC recipients.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fillFromWorkspaceContact}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5 text-primary" />
              <span>Use Workspace Contact</span>
            </button>
            <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={emailRules.enabled}
                onChange={(e) => setEmailRules((r) => ({ ...r, enabled: e.target.checked }))}
                className="h-4 w-4 rounded border-border"
              />
              <span className="text-xs font-bold text-foreground">Enable Email Automation</span>
            </label>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* From: HR Sender Details */}
          <div className="rounded-xl border border-border bg-surface-muted/30 p-4 space-y-3">
            <div>
              <div className="text-xs font-bold text-foreground">HR Sender Details (From)</div>
              <div className="text-[11px] text-muted">
                Emails will be sent from this HR identity via Message Service.
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  HR Sender Name
                </label>
                <input
                  type="text"
                  placeholder="HR Department"
                  value={emailRules.hrSenderName || ""}
                  onChange={(e) =>
                    setEmailRules((r) => ({ ...r, hrSenderName: e.target.value }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  HR Sender Email (From)
                </label>
                <input
                  type="email"
                  placeholder="hr@company.com"
                  value={emailRules.hrSenderEmail || ""}
                  onChange={(e) =>
                    setEmailRules((r) => ({ ...r, hrSenderEmail: e.target.value }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>
          </div>

          {/* Reply-To: Who handles replies */}
          <div className="rounded-xl border border-border bg-surface-muted/30 p-4 space-y-3">
            <div>
              <div className="text-xs font-bold text-foreground">
                Reply Handler (Who Takes Care of Replies)
              </div>
              <div className="text-[11px] text-muted">
                Employee replies to automated attendance emails will route to this person/inbox.
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  Reply Handler Name
                </label>
                <input
                  type="text"
                  placeholder="HR Operations Lead"
                  value={emailRules.replyHandlerName || ""}
                  onChange={(e) =>
                    setEmailRules((r) => ({ ...r, replyHandlerName: e.target.value }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  Reply-To Email
                </label>
                <input
                  type="email"
                  placeholder="hr-replies@company.com"
                  value={emailRules.replyToEmail}
                  onChange={(e) =>
                    setEmailRules((r) => ({ ...r, replyToEmail: e.target.value }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Digest CC Recipients */}
        <div className="rounded-xl border border-border bg-surface-muted/30 p-4 space-y-2.5">
          <div>
            <div className="text-xs font-bold text-foreground">
              Digest CC Recipients (Daily Summary Digest Only)
            </div>
            <div className="text-[11px] text-muted">
              Employee alerts are sent directly to the employee with no CC. These addresses receive
              copies of the HR Daily Summary Digest only.
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Add CC email and press Enter (e.g. ops@company.com)"
              value={ccDraft}
              onChange={(e) => setCcDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addCcEmails(ccDraft);
                }
              }}
              className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
            <button
              type="button"
              onClick={() => addCcEmails(ccDraft)}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add CC</span>
            </button>
          </div>
          {(emailRules.ccEmails || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(emailRules.ccEmails || []).map((cc) => (
                <span
                  key={cc}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary"
                >
                  <span>{cc}</span>
                  <button
                    type="button"
                    onClick={() => removeCcEmail(cc)}
                    className="hover:text-foreground cursor-pointer"
                    aria-label={`Remove ${cc}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Individual Trigger Rule Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        {RULE_META.map((meta) => {
          const rule = emailRules[meta.key] || DEFAULT_EMAIL_RULES.dailySummaryDigest;
          const isDigest =
            meta.key === "morningSummaryDigest" ||
            meta.key === "eveningSummaryDigest" ||
            meta.key === "dailySummaryDigest";
          return (
            <div
              key={meta.key}
              className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">{meta.title}</h3>
                  <p className="text-[11px] text-muted">{meta.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewRuleKey(meta.key)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted/50 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
                  >
                    <Eye className="h-3 w-3" />
                    <span>Preview</span>
                  </button>
                  <input
                    type="checkbox"
                    checked={Boolean(rule.enabled)}
                    onChange={(e) => updateRule(meta.key, { enabled: e.target.checked })}
                    className="h-4 w-4 rounded border-border cursor-pointer"
                  />
                </div>
              </div>

              {meta.key === "lateArrivalAlert" && (
                <div>
                  <label className="block text-[11px] font-semibold text-muted mb-1">
                    Minimum Late Minutes Before Sending (0 = any late punch)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={rule.minLateMinutes ?? 0}
                    onChange={(e) =>
                      updateRule(meta.key, { minLateMinutes: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                  />
                </div>
              )}

              {isDigest && (
                <div>
                  <label className="block text-[11px] font-semibold text-muted mb-1">
                    Daily Send Time ({workspace?.timezone || "Asia/Kolkata"})
                  </label>
                  <input
                    type="time"
                    value={
                      rule.sendTime ||
                      (meta.key === "morningSummaryDigest" ? "10:30" : "19:30")
                    }
                    onChange={(e) => updateRule(meta.key, { sendTime: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                  />
                </div>
              )}

              <div className="rounded-lg border border-border/70 bg-surface-muted/40 px-3 py-1.5 text-[11px] text-muted">
                {isDigest
                  ? "To: HR (+ Digest CCs) · Includes 6-column Employee Table · Reply-To: HR"
                  : "To: Employee only (No CC) · Reply-To: HR"}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  Subject Template
                </label>
                <input
                  type="text"
                  value={rule.subjectTemplate}
                  onChange={(e) => updateRule(meta.key, { subjectTemplate: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-muted mb-1">
                  Body Template
                </label>
                <textarea
                  rows={3}
                  value={rule.bodyTemplate}
                  onChange={(e) => updateRule(meta.key, { bodyTemplate: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {meta.variables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        updateRule(meta.key, { bodyTemplate: `${rule.bodyTemplate} ${v}`.trim() })
                      }
                      className="rounded-md border border-border bg-surface-muted/50 px-1.5 py-0.5 text-[10px] font-mono text-muted hover:text-foreground cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Email Delivery Logs */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">Email Delivery Logs</h2>
            <p className="text-[11px] text-muted">
              Recent automated and test email dispatches for this workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={() => refetchLogs()}
            disabled={logsFetching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${logsFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-muted py-4 text-center">No email automation logs yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] text-muted">
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Rule</th>
                  <th className="py-2 pr-3 font-semibold">Recipient</th>
                  <th className="py-2 pr-3 font-semibold">Subject</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-muted">{log.date}</td>
                    <td className="py-2 pr-3 font-medium text-foreground">{log.ruleKey}</td>
                    <td className="py-2 pr-3 text-muted">{log.recipientEmail}</td>
                    <td className="py-2 pr-3 text-foreground max-w-xs truncate">{log.subject}</td>
                    <td className="py-2 pr-3">
                      <span
                        title={log.error || ""}
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          log.status === "sent"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : log.status === "skipped"
                            ? "bg-amber-500/15 text-amber-500"
                            : "bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={logPage <= 1}
              onClick={() => setLogPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-border px-2.5 py-1 text-xs disabled:opacity-50 cursor-pointer"
            >
              Prev
            </button>
            <span className="text-xs text-muted">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={logPage >= pagination.totalPages}
              onClick={() => setLogPage((p) => p + 1)}
              className="rounded-lg border border-border px-2.5 py-1 text-xs disabled:opacity-50 cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Company Letterhead Preview Modal */}
      {previewRuleKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Company Template Preview ({emailRules.templateName || "company_letterhead"})
                </h3>
                <p className="text-[11px] text-muted">
                  Dispatched via Message Service with company logo, header &amp; footer
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRuleKey(null)}
                className="rounded-lg p-1.5 text-muted hover:bg-surface-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-100 p-6 max-h-[75vh] overflow-y-auto">
              <div className="mx-auto max-w-xl rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden text-slate-800">
                <div className="px-6 pt-6 pb-4 text-center border-b-2 border-blue-700">
                  <div className="text-base font-extrabold uppercase tracking-tight text-slate-900">
                    {workspace?.organizationProfile?.tradeName ||
                      workspace?.organizationProfile?.legalName ||
                      emailRules.senderName ||
                      workspace?.name ||
                      "Company Name"}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Company Letterhead Header (Logo &amp; Tagline)
                  </div>
                </div>
                <div className="p-6 space-y-3 text-xs leading-relaxed">
                  <div className="font-bold text-slate-900 border-b border-slate-100 pb-2">
                    Subject: {emailRules[previewRuleKey]?.subjectTemplate}
                  </div>
                  <div className="whitespace-pre-line text-slate-700">
                    {emailRules[previewRuleKey]?.bodyTemplate}
                  </div>
                  {(previewRuleKey === "morningSummaryDigest" ||
                    previewRuleKey === "eveningSummaryDigest" ||
                    previewRuleKey === "dailySummaryDigest") && (
                    <div className="overflow-x-auto pt-2">
                      <table className="w-full border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-slate-900 text-white text-left">
                            <th className="border border-slate-800 px-2.5 py-1.5">S.N.</th>
                            <th className="border border-slate-800 px-2.5 py-1.5">Name</th>
                            <th className="border border-slate-800 px-2.5 py-1.5">Check In</th>
                            <th className="border border-slate-800 px-2.5 py-1.5">Check Out</th>
                            <th className="border border-slate-800 px-2.5 py-1.5">Status</th>
                            <th className="border border-slate-800 px-2.5 py-1.5">Remark</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="bg-white">
                            <td className="border border-slate-200 px-2.5 py-1.5">1</td>
                            <td className="border border-slate-200 px-2.5 py-1.5 font-semibold">
                              Alex Morgan
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5">09:42</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">18:35</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">Late</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">27 min late</td>
                          </tr>
                          <tr className="bg-slate-50">
                            <td className="border border-slate-200 px-2.5 py-1.5">2</td>
                            <td className="border border-slate-200 px-2.5 py-1.5 font-semibold">
                              Priya Sharma
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5">09:25</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">—</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">Present</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">On time</td>
                          </tr>
                          <tr className="bg-white">
                            <td className="border border-slate-200 px-2.5 py-1.5">3</td>
                            <td className="border border-slate-200 px-2.5 py-1.5 font-semibold">
                              Rahul Verma
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5">—</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">—</td>
                            <td className="border border-slate-200 px-2.5 py-1.5">
                              {previewRuleKey === "morningSummaryDigest"
                                ? "Not Punched"
                                : "Absent"}
                            </td>
                            <td className="border border-slate-200 px-2.5 py-1.5">
                              {previewRuleKey === "morningSummaryDigest"
                                ? "No punch yet"
                                : "Auto-marked absent"}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 text-center text-[11px] text-slate-500">
                  Company Footer, Address, Contact &amp; Copyright rendered by Message Service
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
