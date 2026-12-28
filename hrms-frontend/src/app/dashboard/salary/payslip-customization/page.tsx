"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Receipt, Save } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGetPayslipConfigQuery,
  useUpdatePayslipConfigMutation,
} from "@/store/api/salaryApiSlice";
import type { PayslipConfig } from "@/types/hrms";

const DEFAULT_CONFIG: Omit<PayslipConfig, "workspaceId"> = {
  templateStyle: "modern",
  accentColor: "#7c3aed",
  showCompanyLogo: true,
  showCompanyAddress: true,
  showTaxIds: { pan: true, tan: false, gstin: false },
  employeeFields: {
    employeeCode: true,
    department: true,
    designation: true,
    joiningDate: true,
    bankAccount: true,
    pan: true,
    uan: false,
  },
  showAttendanceSummary: true,
  showYtdColumns: false,
  showSignatory: true,
  footerNote: "This is a system-generated payslip and does not require a physical signature.",
};

export default function PayslipCustomizationPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const { data: configRes } = useGetPayslipConfigQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateConfig, { isLoading: saving }] = useUpdatePayslipConfigMutation();

  const [cfg, setCfg] = useState(DEFAULT_CONFIG);

  useEffect(() => {
    const c = configRes?.data;
    if (c) {
      setCfg({
        templateStyle: c.templateStyle || "modern",
        accentColor: c.accentColor || "#7c3aed",
        showCompanyLogo: c.showCompanyLogo ?? true,
        showCompanyAddress: c.showCompanyAddress ?? true,
        showTaxIds: { ...DEFAULT_CONFIG.showTaxIds, ...(c.showTaxIds || {}) },
        employeeFields: { ...DEFAULT_CONFIG.employeeFields, ...(c.employeeFields || {}) },
        showAttendanceSummary: c.showAttendanceSummary ?? true,
        showYtdColumns: c.showYtdColumns ?? false,
        showSignatory: c.showSignatory ?? true,
        footerNote: c.footerNote || DEFAULT_CONFIG.footerNote,
      });
    }
  }, [configRes]);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      await updateConfig({ workspaceId, body: cfg }).unwrap();
      toast.success("Payslip customization saved");
    } catch {
      toast.error("Failed to save payslip customization");
    }
  };

  const org = workspace?.organizationProfile;
  const companyName = org?.legalName || workspace?.name || "Organization Name";
  const currency = workspace?.currency || "INR";

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/payroll"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Payroll</span>
          </Link>
          <h1 className="text-lg font-bold text-foreground">Pay Slip Customization</h1>
          <p className="text-xs text-muted">
            Customize payslip layout, visible employee/tax fields, and preview the output in real
            time.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? "Saving..." : "Save Layout"}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Controls */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5 lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Receipt className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Display Settings</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Template Style
              </label>
              <select
                value={cfg.templateStyle}
                onChange={(e) =>
                  setCfg((c) => ({
                    ...c,
                    templateStyle: e.target.value as PayslipConfig["templateStyle"],
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="modern">Modern</option>
                <option value="classic">Classic</option>
                <option value="compact">Compact</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Accent Color
              </label>
              <input
                type="color"
                value={cfg.accentColor}
                onChange={(e) => setCfg((c) => ({ ...c, accentColor: e.target.value }))}
                className="h-9 w-full rounded-xl border border-border bg-background p-1 cursor-pointer"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-bold text-muted uppercase text-[10px]">Header & Footer</div>
            {(
              [
                ["showCompanyLogo", "Show Company Logo"],
                ["showCompanyAddress", "Show Registered Address"],
                ["showAttendanceSummary", "Show Attendance Days Summary"],
                ["showYtdColumns", "Show Year-to-Date (YTD) Column"],
                ["showSignatory", "Show Authorized Signatory"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={cfg[key]}
                  onChange={(e) => setCfg((c) => ({ ...c, [key]: e.target.checked }))}
                />
              </label>
            ))}
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-bold text-muted uppercase text-[10px]">Employee Fields</div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["employeeCode", "Emp Code"],
                  ["department", "Department"],
                  ["designation", "Designation"],
                  ["joiningDate", "Joining Date"],
                  ["bankAccount", "Bank Account"],
                  ["pan", "Employee PAN"],
                  ["uan", "UAN"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfg.employeeFields[key]}
                    onChange={(e) =>
                      setCfg((c) => ({
                        ...c,
                        employeeFields: { ...c.employeeFields, [key]: e.target.checked },
                      }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Footer Note</label>
            <textarea
              rows={2}
              value={cfg.footerNote}
              onChange={(e) => setCfg((c) => ({ ...c, footerNote: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>
        </div>

        {/* Live Payslip Preview */}
        <div className="rounded-2xl border border-border bg-white text-slate-900 p-6 shadow-sm lg:col-span-3 space-y-5">
          <div
            className="flex items-start justify-between border-b-2 pb-4"
            style={{ borderColor: cfg.accentColor }}
          >
            <div>
              <h3 className="text-base font-bold" style={{ color: cfg.accentColor }}>
                {companyName}
              </h3>
              {cfg.showCompanyAddress && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {org?.registeredAddress?.line1 || workspace?.location || "Registered Office"}
                </p>
              )}
              {cfg.showTaxIds.pan && org?.taxIds?.pan && (
                <p className="text-[10px] text-slate-500">PAN: {org.taxIds.pan}</p>
              )}
            </div>
            <div className="text-right">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Payslip
              </div>
              <div className="text-[11px] text-slate-500">December 2026</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-xl p-3">
            <div>
              <span className="text-slate-500">Employee:</span>{" "}
              <strong>Rahul Sharma</strong>
            </div>
            {cfg.employeeFields.employeeCode && (
              <div>
                <span className="text-slate-500">Code:</span> <strong>EMP-001</strong>
              </div>
            )}
            {cfg.employeeFields.department && (
              <div>
                <span className="text-slate-500">Dept:</span> <strong>Engineering</strong>
              </div>
            )}
            {cfg.employeeFields.designation && (
              <div>
                <span className="text-slate-500">Role:</span> <strong>Senior Engineer</strong>
              </div>
            )}
            {cfg.employeeFields.bankAccount && (
              <div>
                <span className="text-slate-500">Bank:</span> <strong>•••• 4821</strong>
              </div>
            )}
            {cfg.employeeFields.pan && (
              <div>
                <span className="text-slate-500">PAN:</span> <strong>ABCDE1234F</strong>
              </div>
            )}
          </div>

          {cfg.showAttendanceSummary && (
            <div className="flex flex-wrap gap-4 text-[11px] text-slate-600 border-y border-slate-200 py-2">
              <span>Working Days: <strong>26</strong></span>
              <span>Payable Days: <strong>26</strong></span>
              <span>Leaves: <strong>0</strong></span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
              <div className="font-bold text-slate-700 border-b border-slate-200 pb-1">
                Earnings
              </div>
              <div className="flex justify-between">
                <span>Basic Salary</span>
                <span>{currency} 30,000</span>
              </div>
              <div className="flex justify-between">
                <span>HRA</span>
                <span>{currency} 12,000</span>
              </div>
              <div className="flex justify-between">
                <span>Special Allowance</span>
                <span>{currency} 8,000</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
              <div className="font-bold text-slate-700 border-b border-slate-200 pb-1">
                Deductions
              </div>
              <div className="flex justify-between">
                <span>Provident Fund</span>
                <span>{currency} 3,600</span>
              </div>
              <div className="flex justify-between">
                <span>Professional Tax</span>
                <span>{currency} 200</span>
              </div>
            </div>
          </div>

          <div
            className="flex items-center justify-between rounded-xl p-3 text-white text-sm font-bold"
            style={{ backgroundColor: cfg.accentColor }}
          >
            <span>Net Payable</span>
            <span>{currency} 46,200</span>
          </div>

          <div className="flex items-end justify-between pt-2 text-[10px] text-slate-500">
            <p className="max-w-md">{cfg.footerNote}</p>
            {cfg.showSignatory && (
              <div className="text-right">
                <div className="font-bold text-slate-700">
                  {org?.signatory?.name || "Authorized Signatory"}
                </div>
                <div>{org?.signatory?.designation || "HR Department"}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
