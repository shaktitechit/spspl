"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { UserSession } from "@/types/hrms";
import { isHrmsAdmin, readSessionFromStorage } from "@/utils/authStorage";
import { resolvePublicAssetUrl } from "@/lib/env";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

export function Sidebar({
  mobileNavOpen,
  setMobileNavOpen,
  desktopCollapsed,
  setDesktopCollapsed,
  companyInfo,
  session,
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
    : "lg:w-[14.5rem] lg:min-w-[14.5rem]";

  const [activeUser, setActiveUser] = useState(session?.user || null);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    if (session?.user) {
      setActiveUser(session.user);
    } else {
      const s = readSessionFromStorage();
      if (s?.user) setActiveUser(s.user);
    }
  }, [session]);

  const adminRole = isHrmsAdmin(activeUser);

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

  const isDashboardActive = pathname === "/dashboard";
  const isWorkspacesActive = pathname.startsWith("/dashboard/workspaces");
  const isEmployeesActive = pathname.startsWith("/dashboard/employees");
  const isAttendanceActive = pathname.startsWith("/dashboard/attendance");
  const isPayrollActive = pathname.startsWith("/dashboard/payroll");
  const isSettingsActive = pathname.startsWith("/dashboard/settings");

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
          "fixed left-0 top-0 z-[40] flex h-[100vh] max-h-[100vh] min-h-0 w-[min(15rem,85vw)] flex-col overflow-hidden border-r border-border bg-card shadow-2xl transition-[transform,width,min-width] duration-300 ease-out",
          "lg:relative lg:z-0 lg:h-full lg:min-h-0 lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:shadow-none",
          lgW,
          mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        ].join(" ")}
      >
        {/* Company Header with Logo, Company Name & Portal Name */}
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
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <div
            className={`px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted ${
              desktopCollapsed ? "hidden" : "block"
            }`}
          >
            Navigation
          </div>

          <Link
            href="/dashboard"
            onClick={() => setMobileNavOpen(false)}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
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
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
              isWorkspacesActive
                ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
            }`}
            title="Workspaces"
          >
            <Building2 className={`h-4 w-4 shrink-0 ${isWorkspacesActive ? "text-primary" : ""}`} />
            {!desktopCollapsed && <span className="truncate">Workspaces</span>}
          </Link>

          <Link
            href="/dashboard/employees"
            onClick={() => setMobileNavOpen(false)}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
              isEmployeesActive
                ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
            }`}
            title="Employees"
          >
            <Users className={`h-4 w-4 shrink-0 ${isEmployeesActive ? "text-primary" : ""}`} />
            {!desktopCollapsed && <span className="truncate">Employees</span>}
          </Link>

          <Link
            href="/dashboard/attendance"
            onClick={() => setMobileNavOpen(false)}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
              isAttendanceActive
                ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
            }`}
            title="Attendance & Leave"
          >
            <CalendarClock
              className={`h-4 w-4 shrink-0 ${isAttendanceActive ? "text-primary" : ""}`}
            />
            {!desktopCollapsed && <span className="truncate">Attendance & Leave</span>}
          </Link>

          <Link
            href="/dashboard/payroll"
            onClick={() => setMobileNavOpen(false)}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
              isPayrollActive
                ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
            }`}
            title="Payroll"
          >
            <Wallet className={`h-4 w-4 shrink-0 ${isPayrollActive ? "text-primary" : ""}`} />
            {!desktopCollapsed && <span className="truncate">Payroll</span>}
          </Link>

          {adminRole && (
            <Link
              href="/dashboard/settings"
              onClick={() => setMobileNavOpen(false)}
              className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                isSettingsActive
                  ? "bg-primary/15 border border-primary/30 text-primary font-bold shadow-xs"
                  : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
              }`}
              title="Portal Settings"
            >
              <Settings className={`h-4 w-4 shrink-0 ${isSettingsActive ? "text-primary" : ""}`} />
              {!desktopCollapsed && (
                <div className="flex items-center justify-between flex-1 min-w-0">
                  <span className="truncate">Portal Settings</span>
                  <span className="ml-1 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-primary/20 text-primary shrink-0">
                    Admin
                  </span>
                </div>
              )}
            </Link>
          )}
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
