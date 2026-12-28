"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Clock, Mail, ShieldAlert } from "lucide-react";

const TABS = [
  {
    href: "/dashboard/attendance/automation-rules/punctuality",
    label: "Punctuality & Cutoff Rules",
    icon: Clock,
  },
  {
    href: "/dashboard/attendance/automation-rules/breaks-overtime",
    label: "Breaks, Overtime & Fine Rates",
    icon: ShieldAlert,
  },
  {
    href: "/dashboard/attendance/automation-rules/emails",
    label: "Emails",
    icon: Mail,
  },
];

export function AutomationRulesHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-foreground mb-1"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Attendance</span>
          </Link>
          <h1 className="text-lg font-bold text-foreground">{title}</h1>
          <p className="text-xs text-muted">{description}</p>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>

      {/* Separated Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition border ${
                active
                  ? "bg-primary/15 border-primary/30 text-primary shadow-xs"
                  : "bg-card border-border text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? "text-primary" : ""}`} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
