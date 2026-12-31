"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarCheck,
  CalendarClock,
  FileSpreadsheet,
  FileText,
  History,
  Laptop,
  Layers,
  MapPin,
  User,
  Wallet,
} from "lucide-react";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { ShiftWorkspaceModal } from "@/components/hrms/ShiftWorkspaceModal";
import {
  useGetEmployeeAssetsQuery,
  useGetEmployeeAttendanceQuery,
  useGetEmployeeLeavesQuery,
  useGetEmployeeQuery,
} from "@/store/api/employeeApiSlice";
import { EmployeeProfileTab } from "@/components/hrms/employee-details/EmployeeProfileTab";
import { EmployeeAttendanceTab } from "@/components/hrms/employee-details/EmployeeAttendanceTab";
import { EmployeeSalaryOverviewTab } from "@/components/hrms/employee-details/EmployeeSalaryOverviewTab";
import { EmployeeYtdStatementTab } from "@/components/hrms/employee-details/EmployeeYtdStatementTab";
import { EmployeeSalaryStructureTab } from "@/components/hrms/employee-details/EmployeeSalaryStructureTab";
import { EmployeeLeavesTab } from "@/components/hrms/employee-details/EmployeeLeavesTab";
import { EmployeeDocumentsTab } from "@/components/hrms/employee-details/EmployeeDocumentsTab";
import { EmployeeAssetsTab } from "@/components/hrms/employee-details/EmployeeAssetsTab";
import { EmployeeLiveLocationTab } from "@/components/hrms/employee-details/EmployeeLiveLocationTab";
import { EmployeeAuditLogsTab } from "@/components/hrms/employee-details/EmployeeAuditLogsTab";

type TabKey =
  | "profile"
  | "attendance"
  | "salary_overview"
  | "ytd_statement"
  | "salary_structure"
  | "leaves"
  | "documents"
  | "assets"
  | "live_location"
  | "audit_logs";

const TABS: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "profile", label: "Profile", icon: User },
  { key: "attendance", label: "Attendance", icon: CalendarClock },
  { key: "salary_overview", label: "Salary Overview", icon: Wallet },
  { key: "ytd_statement", label: "YTD Statement", icon: FileSpreadsheet },
  { key: "salary_structure", label: "Salary Structure", icon: Layers },
  { key: "leaves", label: "Leaves", icon: CalendarCheck },
  { key: "documents", label: "Documents", icon: FileText },
  { key: "assets", label: "Assets", icon: Laptop },
  { key: "live_location", label: "Live Location", icon: MapPin },
  { key: "audit_logs", label: "Audit Logs", icon: History },
];

export default function EmployeeDetailsPage() {
  const params = useParams<{ employeeId: string }>();
  const router = useRouter();
  const employeeId = params?.employeeId || "";
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [activeTab, setActiveTab] = useState<TabKey>("profile");
  const [showShiftModal, setShowShiftModal] = useState(false);

  const { data: empRes, isLoading, isError } = useGetEmployeeQuery(
    { workspaceId: workspaceId || "", employeeId },
    { skip: !workspaceId || !employeeId }
  );
  const { data: attRes } = useGetEmployeeAttendanceQuery(
    { workspaceId: workspaceId || "", employeeId },
    { skip: !workspaceId || !employeeId }
  );
  const { data: leavesRes } = useGetEmployeeLeavesQuery(
    { workspaceId: workspaceId || "", employeeId },
    { skip: !workspaceId || !employeeId }
  );
  const { data: assetsRes } = useGetEmployeeAssetsQuery(
    { workspaceId: workspaceId || "", employeeId },
    { skip: !workspaceId || !employeeId }
  );

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl bg-card border border-border" />
        <div className="h-64 animate-pulse rounded-2xl bg-card border border-border" />
      </div>
    );
  }

  const emp = empRes?.data;
  if (isError || !emp) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <User className="mx-auto h-10 w-10 text-muted" />
        <h2 className="mt-3 text-base font-bold text-foreground">Employee not found</h2>
        <Link
          href="/dashboard/employees"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Employees</span>
        </Link>
      </div>
    );
  }

  const currency = workspace?.currency || "INR";
  const netPay =
    (emp.salaryStructure?.basic || 0) +
    (emp.salaryStructure?.hra || 0) +
    (emp.salaryStructure?.allowances || 0) -
    (emp.salaryStructure?.deductions || 0);
  const totalRemainingLeaves = (leavesRes?.data.balances ?? []).reduce(
    (s, b) => s + b.remaining,
    0
  );
  const activeAssets = (assetsRes?.data ?? []).filter((a) => a.status === "assigned").length;
  const initials = `${emp.firstName?.[0] || ""}${emp.lastName?.[0] || ""}`.toUpperCase() || "E";

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/employees"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Employees</span>
      </Link>

      {/* Hero Header */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-lg font-black text-primary">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-foreground truncate">
                  {emp.firstName} {emp.lastName}
                </h1>
                <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-bold text-primary">
                  {emp.employeeCode}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    emp.status === "active"
                      ? "bg-emerald-500/15 text-emerald-500"
                      : "bg-slate-500/15 text-slate-400"
                  }`}
                >
                  {emp.status}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {emp.designation || "Role not set"} • {emp.department || "No Department"} •{" "}
                {emp.email || "No email"}
              </p>
            </div>
          </div>
          {emp.status === "active" && (
            <button
              type="button"
              onClick={() => setShowShiftModal(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>Shift Workspace</span>
            </button>
          )}
        </div>
      </div>

      <ShiftWorkspaceModal
        employee={showShiftModal ? emp : null}
        onClose={() => setShowShiftModal(false)}
        onShifted={() => router.push("/dashboard/employees")}
      />

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">Present (This Month)</div>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {attRes?.data.summary.present ?? 0}{" "}
            <span className="text-xs font-normal text-muted">days</span>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">Leave Balance</div>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {totalRemainingLeaves} <span className="text-xs font-normal text-muted">days</span>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">Monthly Net Salary</div>
          <p className="mt-1.5 text-2xl font-bold text-primary">
            {currency} {netPay.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-xs text-muted">Assigned Assets</div>
          <p className="mt-1.5 text-2xl font-bold text-foreground">{activeAssets}</p>
        </div>
      </div>

      {/* Dashboard Tabs */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-card p-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                active
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {workspaceId && (
        <div>
          {activeTab === "profile" && (
            <EmployeeProfileTab workspaceId={workspaceId} employee={emp} />
          )}
          {activeTab === "attendance" && (
            <EmployeeAttendanceTab workspaceId={workspaceId} employeeId={emp._id} />
          )}
          {activeTab === "salary_overview" && (
            <EmployeeSalaryOverviewTab
              workspaceId={workspaceId}
              employeeId={emp._id}
              currency={currency}
            />
          )}
          {activeTab === "ytd_statement" && (
            <EmployeeYtdStatementTab
              workspaceId={workspaceId}
              employeeId={emp._id}
              currency={currency}
            />
          )}
          {activeTab === "salary_structure" && (
            <EmployeeSalaryStructureTab
              workspaceId={workspaceId}
              employee={emp}
              currency={currency}
            />
          )}
          {activeTab === "leaves" && (
            <EmployeeLeavesTab workspaceId={workspaceId} employeeId={emp._id} />
          )}
          {activeTab === "documents" && (
            <EmployeeDocumentsTab workspaceId={workspaceId} employeeId={emp._id} />
          )}
          {activeTab === "assets" && (
            <EmployeeAssetsTab
              workspaceId={workspaceId}
              employeeId={emp._id}
              employee={emp}
            />
          )}
          {activeTab === "live_location" && (
            <EmployeeLiveLocationTab workspaceId={workspaceId} employeeId={emp._id} />
          )}
          {activeTab === "audit_logs" && (
            <EmployeeAuditLogsTab workspaceId={workspaceId} employeeId={emp._id} />
          )}
        </div>
      )}
    </div>
  );
}
