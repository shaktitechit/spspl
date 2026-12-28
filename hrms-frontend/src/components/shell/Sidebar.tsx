"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercent,
  Building,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileCheck2,
  FileSpreadsheet,
  LayoutGrid,
  Layers,
  MapPin,
  Receipt,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { UserSession } from "@/types/hrms";
import { resolvePublicAssetUrl } from "@/lib/env";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
};

const ORG_ITEMS: NavItem[] = [
  { href: "/dashboard/organisations/profile", label: "Workspace Profile", icon: Building },
  { href: "/dashboard/employees", label: "Employees", icon: Users },
];

const ATTENDANCE_ITEMS: NavItem[] = [
  { href: "/dashboard/attendance", label: "Daily Attendance", icon: CalendarClock, exact: true },
  { href: "/dashboard/attendance/approvals", label: "Pending Approvals", icon: FileCheck2 },
  { href: "/dashboard/attendance/regularisation", label: "Regularisation", icon: Users },
  { href: "/dashboard/attendance/leaves", label: "Leave Requests", icon: CalendarDays },
  { href: "/dashboard/attendance/templates", label: "Attendance Templates", icon: Layers },
  { href: "/dashboard/attendance/shifts-rosters", label: "Shifts / Rosters", icon: CalendarRange },
  { href: "/dashboard/attendance/automation-rules", label: "Automation Rules", icon: Cpu },
  { href: "/dashboard/attendance/holiday-policy", label: "Holiday Policy", icon: CalendarDays },
  { href: "/dashboard/attendance/leave-policy", label: "Leave Policy", icon: CalendarCheck },
  { href: "/dashboard/attendance/weekly-holiday", label: "Weekly Holiday", icon: FileCheck2 },
  { href: "/dashboard/attendance/geofence", label: "Geofence Settings", icon: MapPin },
];

const SALARY_ITEMS: NavItem[] = [
  { href: "/dashboard/payroll", label: "Payroll Runs", icon: Wallet, exact: true },
  { href: "/dashboard/salary/components", label: "Salary Components", icon: Layers },
  { href: "/dashboard/salary/revision-policy", label: "Revision Approval", icon: BadgePercent },
  { href: "/dashboard/salary/template-builder", label: "Template Builder", icon: FileSpreadsheet },
  { href: "/dashboard/salary/payslip-customization", label: "Pay Slip Design", icon: Receipt },
];

export function Sidebar({
  mobileNavOpen,
  setMobileNavOpen,
  desktopCollapsed,
  setDesktopCollapsed,
  companyInfo,
}: {
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  desktopCollapsed: boolean;
  setDesktopCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  companyInfo?: Record<string, unknown> | null;
  session?: UserSession | null;
}) {
  const pathname = usePathname();
  const lgW = desktopCollapsed
    ? "lg:w-[64px] lg:min-w-[64px]"
    : "lg:w-[15rem] lg:min-w-[15rem]";

  const [logoError, setLogoError] = useState(false);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    organisations: true,
    attendance: true,
    salary: true,
  });

  const rawLogo =
    (typeof companyInfo?.logo_url === "string" && companyInfo.logo_url) ||
    process.env.NEXT_PUBLIC_COMPANY_LOGO_URL ||
    "";
  const companyLogoUrl = rawLogo ? resolvePublicAssetUrl(rawLogo) : "";

  useEffect(() => {
    setLogoError(false);
  }, [companyLogoUrl]);

  const companyTitle = String(
    companyInfo?.trade_name ||
      companyInfo?.legal_name ||
      process.env.NEXT_PUBLIC_COMPANY_NAME ||
      "Portal"
  );

  const isItemActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const renderNavGroup = (key: string, title: string, items: NavItem[]) => {
    const isOpen = openGroups[key] ?? true;
    return (
      <div className="pt-2">
        {!desktopCollapsed && (
          <button
            type="button"
            onClick={() => toggleGroup(key)}
            className="flex w-full items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted hover:text-foreground transition cursor-pointer"
          >
            <span>{title}</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${isOpen ? "rotate-0" : "-rotate-90"}`}
            />
          </button>
        )}
        {(isOpen || desktopCollapsed) && (
          <div className="mt-1 space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  title={item.label}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                      : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : ""}`} />
                  {!desktopCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const isDashboardActive = pathname === "/dashboard";
  const isWorkspacesActive = pathname.startsWith("/dashboard/workspaces");

  return (
    <>
      {/* Mobile Nav Overlay */}
      <div
        aria-hidden={!mobileNavOpen}
        className={[
          "fixed inset-0 z-[35] bg-black/60 backdrop-blur-sm transition-opacity duration-300 lg:hidden",
          mobileNavOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        ].join(" ")}
        onClick={() => setMobileNavOpen(false)}
      />

      <aside
        id="app-sidebar"
        className={[
          "fixed left-0 top-0 z-[40] flex h-[100vh] max-h-[100vh] min-h-0 w-[min(15.5rem,85vw)] flex-col overflow-hidden border-r border-border bg-card shadow-2xl transition-[transform,width,min-width] duration-300 ease-out",
          "lg:relative lg:z-0 lg:h-full lg:min-h-0 lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:shadow-none",
          lgW,
          mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        ].join(" ")}
      >
        {/* Company Header */}
        <div className="relative flex shrink-0 flex-col gap-1 border-b border-border p-3.5">
          <div className="flex items-center justify-between gap-2">
            <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
              {companyLogoUrl && !logoError ? (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-muted shadow-xs">
                  <img
                    src={companyLogoUrl}
                    alt={companyTitle}
                    className="h-full w-full object-contain p-1"
                    onError={() => setLogoError(true)}
                  />
                </div>
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
                  <Users className="h-5 w-5" />
                </div>
              )}

              {!desktopCollapsed && (
                <div className="flex flex-col min-w-0 leading-tight">
                  <span className="text-xs font-black tracking-tight text-foreground uppercase truncate">
                    {companyTitle}
                  </span>
                  <span className="text-[10px] font-bold text-primary tracking-wider uppercase truncate mt-0.5">
                    HRMS Portal
                  </span>
                </div>
              )}
            </Link>

            <button
              type="button"
              className="rounded-lg p-1.5 text-muted hover:bg-surface-muted lg:hidden"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Workspace Switcher */}
        <WorkspaceSwitcher
          desktopCollapsed={desktopCollapsed}
          onNavigate={() => setMobileNavOpen(false)}
        />

        {/* Navigation Items */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {!desktopCollapsed && (
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted">
              Overview
            </div>
          )}

          <Link
            href="/dashboard"
            onClick={() => setMobileNavOpen(false)}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition ${
              isDashboardActive
                ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
            }`}
            title="Dashboard Overview"
          >
            <LayoutGrid className={`h-4 w-4 shrink-0 ${isDashboardActive ? "text-primary" : ""}`} />
            {!desktopCollapsed && <span>Dashboard</span>}
          </Link>

          <Link
            href="/dashboard/workspaces"
            onClick={() => setMobileNavOpen(false)}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition ${
              isWorkspacesActive
                ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
            }`}
            title="Workspaces"
          >
            <Building2 className={`h-4 w-4 shrink-0 ${isWorkspacesActive ? "text-primary" : ""}`} />
            {!desktopCollapsed && <span className="truncate">Workspaces</span>}
          </Link>

          {renderNavGroup("organisations", "Organisations", ORG_ITEMS)}
          {renderNavGroup("attendance", "Attendance", ATTENDANCE_ITEMS)}
          {renderNavGroup("salary", "Salary", SALARY_ITEMS)}
        </div>

        {/* Footer Collapse Toggle */}
        <div className="mt-auto hidden border-t border-border p-2 lg:flex">
          <button
            type="button"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-muted hover:bg-surface-muted hover:text-foreground transition"
            onClick={() => setDesktopCollapsed((c) => !c)}
            title={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {desktopCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4 text-muted" />
            )}
            {!desktopCollapsed && <span className="text-xs font-medium">Collapse Menu</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
