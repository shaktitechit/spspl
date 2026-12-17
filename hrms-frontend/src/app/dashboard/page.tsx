"use client";

import Link from "next/link";
import {
  Activity,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileCheck2,
  Users,
  Wallet,
} from "lucide-react";
import { usePingHrmsQuery, useGetHrmsMeQuery } from "@/store/api/hrmsApiSlice";
import { useGetWorkspaceSummaryQuery } from "@/store/api/workspaceApiSlice";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";

export default function DashboardPage() {
  const { data: pingData, isLoading: pingLoading } = usePingHrmsQuery();
  const { data: meData } = useGetHrmsMeQuery();
  const { workspace, workspaceId, workspaces, isLoading: wsLoading } = useActiveWorkspace();

  const { data: summaryRes, isLoading: summaryLoading } = useGetWorkspaceSummaryQuery(
    workspaceId || "",
    { skip: !workspaceId },
  );
  const summary = summaryRes?.data;

  const cards = [
    {
      label: "Active Employees",
      value: summaryLoading ? "…" : String(summary?.activeEmployees ?? 0),
      sub: `${summary?.departmentCount ?? 0} departments`,
      icon: Users,
      href: "/dashboard/employees",
    },
    {
      label: "Present Today",
      value: summaryLoading ? "…" : String(summary?.attendanceToday.presentCount ?? 0),
      sub: `${summary?.attendanceToday.marked ?? 0} marked today`,
      icon: CheckCircle2,
      href: "/dashboard/attendance",
    },
    {
      label: "Pending Leaves",
      value: summaryLoading ? "…" : String(summary?.pendingLeaves ?? 0),
      sub: "Awaiting review",
      icon: Clock,
      href: "/dashboard/attendance",
    },
    {
      label: "Backend Status",
      value: pingLoading ? "Checking…" : pingData?.success ? "Connected" : "Offline",
      sub: `${workspaces.length} workspace(s)`,
      icon: Activity,
      href: "/dashboard/workspaces",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">HRMS Dashboard</h1>
          <p className="mt-1 text-sm text-muted">
            Welcome{meData?.data?.name ? `, ${meData.data.name}` : ""}.
            {workspace ? (
              <>
                {" "}
                Active workspace:{" "}
                <span className="font-semibold text-foreground">{workspace.name}</span> (
                <code className="rounded bg-surface-muted px-1.5 py-0.5 text-xs">
                  {workspace.code}
                </code>
                )
              </>
            ) : null}
          </p>
        </div>

        <Link
          href="/dashboard/workspaces"
          className="inline-flex items-center gap-2 self-start rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
        >
          <Building2 className="h-4 w-4 text-primary" />
          <span>Manage Workspaces</span>
        </Link>
      </div>

      {!wsLoading && !workspace ? (
        <NoWorkspaceState />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.label}
                  href={card.href}
                  className="rounded-xl border border-border bg-card p-5 shadow-sm hover:border-primary/40 transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">{card.label}</span>
                    <Icon className="h-4 w-4 text-primary" />
                  </div>
                  <p className="mt-3 text-2xl font-bold text-foreground">{card.value}</p>
                  <p className="mt-1 text-[11px] text-muted">{card.sub}</p>
                </Link>
              );
            })}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Link
              href="/dashboard/employees"
              className="rounded-xl border border-border bg-card p-5 shadow-sm hover:border-primary/40 transition"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Employee Directory</h3>
                  <p className="text-xs text-muted">
                    Add employees, assign departments & salary structures
                  </p>
                </div>
              </div>
            </Link>

            <Link
              href="/dashboard/attendance"
              className="rounded-xl border border-border bg-card p-5 shadow-sm hover:border-primary/40 transition"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Daily Attendance</h3>
                  <p className="text-xs text-muted">
                    Mark daily attendance, shifts, holidays & leave approvals
                  </p>
                </div>
              </div>
            </Link>

            <Link
              href="/dashboard/payroll"
              className="rounded-xl border border-border bg-card p-5 shadow-sm hover:border-primary/40 transition"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Wallet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Monthly Payroll</h3>
                  <p className="text-xs text-muted">
                    Generate payslips from attendance & salary structures
                  </p>
                </div>
              </div>
            </Link>
          </div>

          {summary && (
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
                <FileCheck2 className="h-4 w-4 text-primary" />
                <span>Today&apos;s Attendance Breakdown ({summary.date})</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: "Present", value: summary.attendanceToday.present },
                  { label: "Late", value: summary.attendanceToday.late },
                  { label: "Half Day", value: summary.attendanceToday.half_day },
                  { label: "On Leave", value: summary.attendanceToday.on_leave },
                  { label: "Absent", value: summary.attendanceToday.absent },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-border bg-surface-muted/50 p-3"
                  >
                    <div className="text-[11px] font-medium text-muted">{item.label}</div>
                    <div className="mt-1 text-lg font-bold text-foreground">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
