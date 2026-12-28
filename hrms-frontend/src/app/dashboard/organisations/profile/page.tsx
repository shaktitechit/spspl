"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building,
  Building2,
  FileCheck2,
  Globe,
  Mail,
  MapPin,
  PenTool,
  Save,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import {
  useGetWorkspaceSummaryQuery,
  useUpdateWorkspaceMutation,
} from "@/store/api/workspaceApiSlice";
import type { OrganizationProfile } from "@/types/hrms";

const EMPTY_PROFILE: OrganizationProfile = {
  legalName: "",
  tradeName: "",
  industry: "",
  companySize: "",
  website: "",
  logoUrl: "",
  taxIds: { pan: "", tan: "", gstin: "", cin: "", pfNumber: "", esiNumber: "" },
  registeredAddress: {
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  },
  primaryContact: { name: "", email: "", phone: "", designation: "" },
  signatory: { name: "", designation: "", signatureUrl: "" },
};

export default function OrganizationProfilePage() {
  const { workspace, workspaceId, isLoading } = useActiveWorkspace();
  const { data: summaryRes } = useGetWorkspaceSummaryQuery(workspaceId || "", {
    skip: !workspaceId,
  });
  const [updateWorkspace, { isLoading: saving }] = useUpdateWorkspaceMutation();

  const [profile, setProfile] = useState<OrganizationProfile>(EMPTY_PROFILE);

  useEffect(() => {
    if (workspace) {
      const p = workspace.organizationProfile || {};
      setProfile({
        legalName: p.legalName || workspace.name || "",
        tradeName: p.tradeName || "",
        industry: p.industry || "",
        companySize: p.companySize || "",
        website: p.website || "",
        logoUrl: p.logoUrl || "",
        taxIds: { ...EMPTY_PROFILE.taxIds, ...(p.taxIds || {}) },
        registeredAddress: {
          ...EMPTY_PROFILE.registeredAddress,
          ...(p.registeredAddress || {}),
        },
        primaryContact: { ...EMPTY_PROFILE.primaryContact, ...(p.primaryContact || {}) },
        signatory: { ...EMPTY_PROFILE.signatory, ...(p.signatory || {}) },
      });
    }
  }, [workspace]);

  if (!isLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const summary = summaryRes?.data;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    try {
      await updateWorkspace({
        workspaceId,
        body: { organizationProfile: profile },
      }).unwrap();
      toast.success("Workspace profile saved");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to save workspace profile";
      toast.error(msg);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-foreground">Workspace Profile</h1>
            {workspace && (
              <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-bold text-primary">
                {workspace.code}
              </span>
            )}
          </div>
          <p className="text-xs text-muted">
            Manage legal entity details, statutory tax registrations, registered address, and
            authorized signatory for {workspace?.name || "this workspace"}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/employees"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
          >
            <Users className="h-3.5 w-3.5 text-primary" />
            <span>Employees</span>
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save Profile"}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Legal Entity</span>
            <Building className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 truncate text-base font-bold text-foreground">
            {profile.legalName || workspace?.name || "—"}
          </p>
          <p className="mt-1 text-[11px] text-muted">{profile.industry || "Industry not set"}</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Active Employees</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {summary?.activeEmployees ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {summary?.departmentCount ?? 0} departments
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Tax Compliance</span>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 truncate text-base font-bold text-foreground">
            {profile.taxIds?.gstin || profile.taxIds?.pan || "Pending"}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {profile.taxIds?.pfNumber ? `PF: ${profile.taxIds.pfNumber}` : "PAN / GSTIN / PF"}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">Timezone & Currency</span>
            <Globe className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-base font-bold text-foreground">
            {workspace?.currency || "INR"}
          </p>
          <p className="mt-1 truncate text-[11px] text-muted">
            {workspace?.timezone || "Asia/Kolkata"}
          </p>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Company Identity */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Building2 className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Company Identity</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Legal Name
              </label>
              <input
                type="text"
                value={profile.legalName || ""}
                onChange={(e) => setProfile((p) => ({ ...p, legalName: e.target.value }))}
                placeholder="e.g. Acme Technologies Pvt. Ltd."
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Trade / Brand Name
              </label>
              <input
                type="text"
                value={profile.tradeName || ""}
                onChange={(e) => setProfile((p) => ({ ...p, tradeName: e.target.value }))}
                placeholder="e.g. Acme Corp"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Industry</label>
              <input
                type="text"
                value={profile.industry || ""}
                onChange={(e) => setProfile((p) => ({ ...p, industry: e.target.value }))}
                placeholder="e.g. Software & IT Services"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Company Size
              </label>
              <select
                value={profile.companySize || ""}
                onChange={(e) => setProfile((p) => ({ ...p, companySize: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="">Select size...</option>
                <option value="1-20">1–20 employees</option>
                <option value="21-50">21–50 employees</option>
                <option value="51-200">51–200 employees</option>
                <option value="201-500">201–500 employees</option>
                <option value="500+">500+ employees</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Website</label>
              <input
                type="url"
                value={profile.website || ""}
                onChange={(e) => setProfile((p) => ({ ...p, website: e.target.value }))}
                placeholder="https://company.com"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Logo URL</label>
              <input
                type="text"
                value={profile.logoUrl || ""}
                onChange={(e) => setProfile((p) => ({ ...p, logoUrl: e.target.value }))}
                placeholder="https://.../logo.png"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>
        </div>

        {/* Statutory & Tax IDs */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <FileCheck2 className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Statutory & Tax Registrations</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["pan", "Company PAN", "AAAAA0000A"],
                ["tan", "TAN Number", "AAAA00000A"],
                ["gstin", "GSTIN", "27AAAAA0000A1Z5"],
                ["cin", "CIN", "U72900MH2020PTC000000"],
                ["pfNumber", "EPF Establishment Code", "MHBAN0000000000"],
                ["esiNumber", "ESI Employer Code", "31000000000000000"],
              ] as const
            ).map(([key, label, placeholder]) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-foreground mb-1">{label}</label>
                <input
                  type="text"
                  value={profile.taxIds?.[key] || ""}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      taxIds: { ...(p.taxIds || {}), [key]: e.target.value },
                    }))
                  }
                  placeholder={placeholder}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground uppercase"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Registered Address */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <MapPin className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Registered Address</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-foreground mb-1">
                Address Line 1
              </label>
              <input
                type="text"
                value={profile.registeredAddress?.line1 || ""}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    registeredAddress: { ...(p.registeredAddress || {}), line1: e.target.value },
                  }))
                }
                placeholder="Building, Street, Area"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-foreground mb-1">
                Address Line 2
              </label>
              <input
                type="text"
                value={profile.registeredAddress?.line2 || ""}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    registeredAddress: { ...(p.registeredAddress || {}), line2: e.target.value },
                  }))
                }
                placeholder="Landmark / Suite"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            {(
              [
                ["city", "City"],
                ["state", "State"],
                ["postalCode", "Postal Code"],
                ["country", "Country"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-foreground mb-1">{label}</label>
                <input
                  type="text"
                  value={profile.registeredAddress?.[key] || ""}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      registeredAddress: { ...(p.registeredAddress || {}), [key]: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Primary Contact & Authorized Signatory */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <Mail className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold text-foreground">HR / Primary Contact</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ["name", "Contact Name", "text"],
                  ["designation", "Designation", "text"],
                  ["email", "Email", "email"],
                  ["phone", "Phone", "text"],
                ] as const
              ).map(([key, label, type]) => (
                <div key={key}>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    {label}
                  </label>
                  <input
                    type={type}
                    value={profile.primaryContact?.[key] || ""}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        primaryContact: { ...(p.primaryContact || {}), [key]: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <PenTool className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold text-foreground">
                Authorized Signatory (Payslips)
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Signatory Name
                </label>
                <input
                  type="text"
                  value={profile.signatory?.name || ""}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      signatory: { ...(p.signatory || {}), name: e.target.value },
                    }))
                  }
                  placeholder="e.g. Director / HR Head"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Signatory Designation
                </label>
                <input
                  type="text"
                  value={profile.signatory?.designation || ""}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      signatory: { ...(p.signatory || {}), designation: e.target.value },
                    }))
                  }
                  placeholder="e.g. Head of People"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
