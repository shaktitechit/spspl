"use client";

import Link from "next/link";
import { Building2, Plus } from "lucide-react";

export function NoWorkspaceState({
  title = "No Workspace Selected",
  description = "Create your first workspace to start managing employees, attendance, leaves, and payroll.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-10 text-center shadow-sm">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Building2 className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-base font-bold text-foreground">{title}</h2>
      <p className="mt-1.5 max-w-md text-xs text-muted">{description}</p>
      <Link
        href="/dashboard/workspaces"
        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition"
      >
        <Plus className="h-4 w-4" />
        <span>Create Workspace</span>
      </Link>
    </div>
  );
}
