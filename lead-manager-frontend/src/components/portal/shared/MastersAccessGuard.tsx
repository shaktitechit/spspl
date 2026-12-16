"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Lock } from "lucide-react";
import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";

export function MastersAccessGuard({ children }: { children: React.ReactNode }) {
  const { isAdmin, isManager, loading } = useLeadManagerRole();

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-muted">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-xs font-medium">Checking access permissions…</p>
        </div>
      </div>
    );
  }

  if (!isAdmin && !isManager) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/10 text-rose-500">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-foreground">Access Restricted</h2>
        <p className="mt-1.5 text-xs text-muted">
          Party Master and Product Master are only accessible to Admin and Manager roles.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-primary-hover"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
