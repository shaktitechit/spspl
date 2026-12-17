"use client";

import { useEffect, useState } from "react";
import { Building2, Globe, Loader2, Mail, ShieldCheck, User } from "lucide-react";
import { isHrmsAdmin, readSessionFromStorage } from "@/utils/authStorage";
import { useGetMeQuery } from "@/store/api/authApiSlice";
import type { AuthUser, UserSession } from "@/types/hrms";

export default function ProfilePage() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);

  useEffect(() => {
    setSession(readSessionFromStorage());
    setSessionLoading(false);
  }, []);

  const sessionUser = session?.user || null;
  const { data } = useGetMeQuery(undefined, { skip: !sessionUser });
  const user = (data?.user || sessionUser) as AuthUser | null;

  if (sessionLoading || !user) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card p-16 text-muted gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-xs font-semibold">Loading profile…</p>
      </div>
    );
  }

  const portals = Array.isArray(user.portals) ? user.portals : [];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-10">
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/10 border border-primary/20 text-2xl font-black text-primary shadow-sm">
            {(user.name || user.email || "H").charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-foreground tracking-tight">
              {user.name || "Unnamed User"}
            </h1>
            <p className="text-xs text-muted mt-1">{user.email || "No email"}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {user.department && (
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary uppercase">
                  {user.department}
                </span>
              )}
              {isHrmsAdmin(user) && (
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold text-muted uppercase">
                  HRMS Admin
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-2">
            <User className="h-3.5 w-3.5 text-primary" />
            Account Details
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-border/60">
              <span className="text-muted flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" /> Email
              </span>
              <span className="font-semibold text-foreground">{user.email}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-muted flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" /> Department
              </span>
              <span className="font-semibold text-foreground">{user.department || "—"}</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Portal Access
          </h3>
          <div className="space-y-2">
            {portals.length === 0 ? (
              <p className="text-xs text-muted">No portal assignments found.</p>
            ) : (
              portals.map((p, idx) => (
                <div
                  key={`${p.portal_code}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-foreground flex items-center gap-1.5 uppercase">
                    <Globe className="h-3.5 w-3.5 text-primary" />
                    {p.portal_code}
                  </span>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary uppercase">
                    {(p.access_roles || []).join(", ") || "—"}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
