"use client";

import { useEffect, useState } from "react";
import { Building2, FileText, X } from "lucide-react";
import { toast } from "sonner";
import { useCreateWorkspaceMutation } from "@/store/api/workspaceApiSlice";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import type { OrganizationProfile } from "@/types/hrms";

interface CreateWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = "basic" | "organization";

const INITIAL_ORG_PROFILE: OrganizationProfile = {
  legalName: "",
  tradeName: "",
  industry: "",
  companySize: "",
  website: "",
  logoUrl: "",
  taxIds: {
    pan: "",
    tan: "",
    gstin: "",
    cin: "",
    pfNumber: "",
    esiNumber: "",
  },
  registeredAddress: {
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  },
  primaryContact: {
    name: "",
    email: "",
    phone: "",
    designation: "",
  },
  signatory: {
    name: "",
    designation: "",
    signatureUrl: "",
  },
};

type WorkspaceFormState = {
  name: string;
  code: string;
  location: string;
  currency: string;
  timezone: string;
  description: string;
  organizationProfile: OrganizationProfile;
};

function createInitialForm(): WorkspaceFormState {
  return {
    name: "",
    code: "",
    location: "",
    currency: "INR",
    timezone: "Asia/Kolkata",
    description: "",
    organizationProfile: {
      ...INITIAL_ORG_PROFILE,
      taxIds: { ...INITIAL_ORG_PROFILE.taxIds },
      registeredAddress: { ...INITIAL_ORG_PROFILE.registeredAddress },
      primaryContact: { ...INITIAL_ORG_PROFILE.primaryContact },
      signatory: { ...INITIAL_ORG_PROFILE.signatory },
    },
  };
}

const INPUT_CLASS =
  "w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary";
const LABEL_CLASS = "block text-xs font-semibold text-foreground mb-1";

export function CreateWorkspaceModal({ open, onClose }: CreateWorkspaceModalProps) {
  const { selectWorkspace } = useActiveWorkspace();
  const [createWorkspace, { isLoading: creating }] = useCreateWorkspaceMutation();

  const [activeTab, setActiveTab] = useState<ModalTab>("basic");
  const [form, setForm] = useState<WorkspaceFormState>(createInitialForm);

  const handleClose = () => {
    setForm(createInitialForm());
    setActiveTab("basic");
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  const updateOrgField = <K extends keyof OrganizationProfile>(
    key: K,
    value: OrganizationProfile[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      organizationProfile: { ...prev.organizationProfile, [key]: value },
    }));
  };

  const updateNestedOrg = <
    S extends "taxIds" | "registeredAddress" | "primaryContact" | "signatory"
  >(
    section: S,
    field: keyof NonNullable<OrganizationProfile[S]>,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      organizationProfile: {
        ...prev.organizationProfile,
        [section]: {
          ...(prev.organizationProfile[section] || {}),
          [field]: value,
        },
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setActiveTab("basic");
      toast.error("Workspace name is required");
      return;
    }

    try {
      const res = await createWorkspace({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase() || undefined,
        location: form.location.trim(),
        currency: form.currency.trim().toUpperCase() || "INR",
        timezone: form.timezone.trim() || "Asia/Kolkata",
        description: form.description.trim(),
        organizationProfile: form.organizationProfile,
      }).unwrap();

      toast.success(`Workspace "${res.data.name}" created`);
      selectWorkspace(res.data._id);
      handleClose();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to create workspace";
      toast.error(msg);
    }
  };

  const tabs: { id: ModalTab; label: string; icon: typeof Building2 }[] = [
    { id: "basic", label: "Basic Info", icon: Building2 },
    { id: "organization", label: "Organization Profile", icon: FileText },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">Create New Workspace</h2>
              <p className="text-[11px] text-muted">
                Configure basic details and organization profile.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-border px-6 pt-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {activeTab === "basic" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLASS}>Workspace Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. Mumbai HQ"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Code (auto if blank)</label>
                  <input
                    type="text"
                    maxLength={32}
                    placeholder="e.g. MUM-HQ"
                    value={form.code}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Location</label>
                  <input
                    type="text"
                    placeholder="City / Branch"
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Currency</label>
                  <input
                    type="text"
                    placeholder="INR"
                    value={form.currency}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Timezone</label>
                  <input
                    type="text"
                    placeholder="Asia/Kolkata"
                    value={form.timezone}
                    onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>Description</label>
                  <textarea
                    rows={3}
                    placeholder="Optional notes about this workspace"
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            {activeTab === "organization" && (
              <div className="space-y-6">
                {/* General */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    General
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={LABEL_CLASS}>Legal Name</label>
                      <input
                        type="text"
                        placeholder="Registered legal name"
                        value={form.organizationProfile.legalName || ""}
                        onChange={(e) => updateOrgField("legalName", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Trade Name</label>
                      <input
                        type="text"
                        placeholder="Brand / trading name"
                        value={form.organizationProfile.tradeName || ""}
                        onChange={(e) => updateOrgField("tradeName", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Industry</label>
                      <input
                        type="text"
                        placeholder="e.g. Software, Manufacturing"
                        value={form.organizationProfile.industry || ""}
                        onChange={(e) => updateOrgField("industry", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Company Size</label>
                      <input
                        type="text"
                        placeholder="e.g. 50-200"
                        value={form.organizationProfile.companySize || ""}
                        onChange={(e) => updateOrgField("companySize", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Website</label>
                      <input
                        type="url"
                        placeholder="https://example.com"
                        value={form.organizationProfile.website || ""}
                        onChange={(e) => updateOrgField("website", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Logo URL</label>
                      <input
                        type="url"
                        placeholder="https://example.com/logo.png"
                        value={form.organizationProfile.logoUrl || ""}
                        onChange={(e) => updateOrgField("logoUrl", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {/* Tax IDs */}
                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Tax & Statutory IDs
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className={LABEL_CLASS}>PAN</label>
                      <input
                        type="text"
                        placeholder="AAAAA0000A"
                        value={form.organizationProfile.taxIds?.pan || ""}
                        onChange={(e) =>
                          updateNestedOrg("taxIds", "pan", e.target.value.toUpperCase())
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>TAN</label>
                      <input
                        type="text"
                        placeholder="AAAA00000A"
                        value={form.organizationProfile.taxIds?.tan || ""}
                        onChange={(e) =>
                          updateNestedOrg("taxIds", "tan", e.target.value.toUpperCase())
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>GSTIN</label>
                      <input
                        type="text"
                        placeholder="22AAAAA0000A1Z5"
                        value={form.organizationProfile.taxIds?.gstin || ""}
                        onChange={(e) =>
                          updateNestedOrg("taxIds", "gstin", e.target.value.toUpperCase())
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>CIN</label>
                      <input
                        type="text"
                        value={form.organizationProfile.taxIds?.cin || ""}
                        onChange={(e) =>
                          updateNestedOrg("taxIds", "cin", e.target.value.toUpperCase())
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>PF Number</label>
                      <input
                        type="text"
                        value={form.organizationProfile.taxIds?.pfNumber || ""}
                        onChange={(e) =>
                          updateNestedOrg("taxIds", "pfNumber", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>ESI Number</label>
                      <input
                        type="text"
                        value={form.organizationProfile.taxIds?.esiNumber || ""}
                        onChange={(e) =>
                          updateNestedOrg("taxIds", "esiNumber", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {/* Registered Address */}
                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Registered Address
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={LABEL_CLASS}>Address Line 1</label>
                      <input
                        type="text"
                        value={form.organizationProfile.registeredAddress?.line1 || ""}
                        onChange={(e) =>
                          updateNestedOrg("registeredAddress", "line1", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Address Line 2</label>
                      <input
                        type="text"
                        value={form.organizationProfile.registeredAddress?.line2 || ""}
                        onChange={(e) =>
                          updateNestedOrg("registeredAddress", "line2", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>City</label>
                      <input
                        type="text"
                        value={form.organizationProfile.registeredAddress?.city || ""}
                        onChange={(e) =>
                          updateNestedOrg("registeredAddress", "city", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>State</label>
                      <input
                        type="text"
                        value={form.organizationProfile.registeredAddress?.state || ""}
                        onChange={(e) =>
                          updateNestedOrg("registeredAddress", "state", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Postal Code</label>
                      <input
                        type="text"
                        value={form.organizationProfile.registeredAddress?.postalCode || ""}
                        onChange={(e) =>
                          updateNestedOrg("registeredAddress", "postalCode", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Country</label>
                      <input
                        type="text"
                        value={form.organizationProfile.registeredAddress?.country || ""}
                        onChange={(e) =>
                          updateNestedOrg("registeredAddress", "country", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {/* Primary Contact */}
                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Primary Contact
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={LABEL_CLASS}>Contact Name</label>
                      <input
                        type="text"
                        value={form.organizationProfile.primaryContact?.name || ""}
                        onChange={(e) =>
                          updateNestedOrg("primaryContact", "name", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Email</label>
                      <input
                        type="email"
                        value={form.organizationProfile.primaryContact?.email || ""}
                        onChange={(e) =>
                          updateNestedOrg("primaryContact", "email", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Phone</label>
                      <input
                        type="text"
                        value={form.organizationProfile.primaryContact?.phone || ""}
                        onChange={(e) =>
                          updateNestedOrg("primaryContact", "phone", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Designation</label>
                      <input
                        type="text"
                        value={form.organizationProfile.primaryContact?.designation || ""}
                        onChange={(e) =>
                          updateNestedOrg("primaryContact", "designation", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {/* Authorized Signatory */}
                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Authorized Signatory
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className={LABEL_CLASS}>Signatory Name</label>
                      <input
                        type="text"
                        value={form.organizationProfile.signatory?.name || ""}
                        onChange={(e) =>
                          updateNestedOrg("signatory", "name", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Designation</label>
                      <input
                        type="text"
                        value={form.organizationProfile.signatory?.designation || ""}
                        onChange={(e) =>
                          updateNestedOrg("signatory", "designation", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Signature URL</label>
                      <input
                        type="url"
                        value={form.organizationProfile.signatory?.signatureUrl || ""}
                        onChange={(e) =>
                          updateNestedOrg("signatory", "signatureUrl", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-border px-6 py-4">
            <span className="text-[11px] text-muted">
              * Workspace Name is required
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
              >
                {creating ? "Creating..." : "Create Workspace"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
