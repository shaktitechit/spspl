"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Check,
  Copy,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import {
  useGetLeadQuery,
  useListLeadsQuery,
  type LeadQuotationRecord,
  type LeadRecord,
  type QuotationRecord,
} from "@/store/api";
import { CreateLeadFormModal } from "@/components/leads/shared/modals/CreateLeadFormModal";
import { canCreateQuotation, formatCurrencyINR } from "@/components/quotations/quotationUtils";
import { toast } from "@/lib/toast";

type Props = {
  open: boolean;
  quotation: QuotationRecord | LeadQuotationRecord | null;
  portalHome?: string;
  onClose: () => void;
  onConfirm: (targetLead: LeadRecord) => void;
};

/**
 * Prompts the user to select (or create) a target Lead before copying a quotation.
 * Standalone / direct quotations are intentionally disallowed.
 */
export function CopyQuotationLeadModal({
  open,
  quotation,
  portalHome = "/dashboard",
  onClose,
  onConfirm,
}: Props) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [createdLeadCache, setCreatedLeadCache] = useState<LeadRecord | null>(null);
  const [createLeadOpen, setCreateLeadOpen] = useState(false);

  const sourceLeadObj = useMemo(() => {
    if (!quotation?.lead || typeof quotation.lead !== "object") return null;
    return quotation.lead as LeadRecord;
  }, [quotation]);

  const sourceLeadId = useMemo(() => {
    if (!quotation?.lead) return "";
    return typeof quotation.lead === "object"
      ? String((quotation.lead as LeadRecord)._id || "")
      : String(quotation.lead || "");
  }, [quotation]);

  // Reset state whenever modal opens for a quotation
  useEffect(() => {
    if (!open) return;
    setSearch("");
    setDebouncedSearch("");
    setSelectedLeadId("");
    setCreatedLeadCache(null);
    setCreateLeadOpen(false);
  }, [open, quotation?._id]);

  // Debounce search input for server-side lead query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: leadsData, isFetching: loadingLeads, refetch: refetchLeads } = useListLeadsQuery(
    {
      search: debouncedSearch || undefined,
      limit: 50,
    },
    { skip: !open }
  );

  const leadsList = useMemo(() => {
    const raw = Array.isArray(leadsData)
      ? leadsData
      : (leadsData as { items?: LeadRecord[]; leads?: LeadRecord[] })?.items ||
        (leadsData as { leads?: LeadRecord[] })?.leads ||
        [];
    if (createdLeadCache && !raw.some((l) => String(l._id) === String(createdLeadCache._id))) {
      return [createdLeadCache, ...raw];
    }
    return raw;
  }, [leadsData, createdLeadCache]);

  const { data: fullSelectedLead, isFetching: loadingSelectedLead } = useGetLeadQuery(
    selectedLeadId,
    { skip: !open || !selectedLeadId }
  );

  const selectedLeadPreview = useMemo(() => {
    if (!selectedLeadId) return null;
    return (
      fullSelectedLead ||
      (createdLeadCache && String(createdLeadCache._id) === String(selectedLeadId)
        ? createdLeadCache
        : null) ||
      leadsList.find((l) => String(l._id) === String(selectedLeadId)) ||
      null
    );
  }, [selectedLeadId, fullSelectedLead, createdLeadCache, leadsList]);

  useEffect(() => {
    if (!open || createLeadOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, createLeadOpen, onClose]);

  if (!open || !quotation) return null;

  const handleSelectLead = (lead: LeadRecord) => {
    if (!canCreateQuotation(lead.status)) {
      toast.error(`Quotations cannot be created for leads in '${lead.status}' status.`);
      return;
    }
    setSelectedLeadId(String(lead._id));
  };

  const handleConfirm = () => {
    const resolved = fullSelectedLead || selectedLeadPreview;
    if (!resolved?._id) {
      toast.error("Please select or create a Lead to copy this quotation.");
      return;
    }
    if (!canCreateQuotation(resolved.status)) {
      toast.error(`Quotations cannot be created for leads in '${resolved.status}' status.`);
      return;
    }
    onConfirm(resolved);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Select Target Lead for Copied Quotation"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <Copy className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Copy Quotation #{quotation.quotation_no || quotation.ref_no}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select an existing Lead or create a new Lead for this quotation
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {/* Source Quotation Summary */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3.5 dark:border-indigo-900/40 dark:bg-indigo-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200 truncate">
                    {quotation.subject || "Quotation Proposal"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                    {quotation.items?.length || 0} line item{(quotation.items?.length || 0) === 1 ? "" : "s"} •{" "}
                    {formatCurrencyINR(Number(quotation.grand_total || 0))} •{" "}
                    {sourceLeadObj
                      ? `Current Lead: ${sourceLeadObj.company_name || sourceLeadObj.name} (${sourceLeadObj.lead_no || "Linked"})`
                      : quotation.customer_name
                        ? `Customer: ${quotation.customer_name}`
                        : "Standalone"}
                  </div>
                </div>
                {sourceLeadId && sourceLeadObj && canCreateQuotation(sourceLeadObj.status) && (
                  <button
                    type="button"
                    onClick={() => handleSelectLead(sourceLeadObj)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      selectedLeadId === sourceLeadId
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-300"
                    }`}
                  >
                    {selectedLeadId === sourceLeadId && <Check className="h-3 w-3" />}
                    Keep Original Lead
                  </button>
                )}
              </div>
            </div>

            {/* Search + Create New Lead Row */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search leads by Lead #, company, contact, mobile, email..."
                  autoFocus
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-sm text-slate-800 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-white/10 dark:bg-slate-800 dark:text-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCreateLeadOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Create New Lead
              </button>
            </div>

            {/* Leads List */}
            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 dark:border-white/10 dark:divide-white/5">
              {loadingLeads ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Searching leads...
                </div>
              ) : leadsList.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 px-4 text-center">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    No matching leads found{debouncedSearch ? ` for "${debouncedSearch}"` : ""}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreateLeadOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create New Lead
                  </button>
                </div>
              ) : (
                leadsList.map((lead) => {
                  const id = String(lead._id);
                  const isSelected = selectedLeadId === id;
                  const isLost = !canCreateQuotation(lead.status);
                  const orgName =
                    lead.company_name ||
                    (lead as { organization_name?: string }).organization_name ||
                    lead.party_id?.party_name ||
                    lead.name ||
                    "Unnamed Lead";

                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={isLost}
                      onClick={() => handleSelectLead(lead)}
                      className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition ${
                        isLost
                          ? "cursor-not-allowed bg-slate-50/70 opacity-55 dark:bg-slate-900/50"
                          : isSelected
                            ? "bg-primary/10 dark:bg-primary/20 cursor-pointer"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {lead.lead_no || "LEAD"}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {orgName}
                          </span>
                          {lead.status && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                isLost
                                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {lead.status}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {lead.name && (
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3 w-3" /> {lead.name}
                            </span>
                          )}
                          {lead.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {lead.phone}
                            </span>
                          )}
                          {lead.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" /> {lead.email}
                            </span>
                          )}
                          {lead.billing_address?.city && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" /> {lead.billing_address.city}
                              {lead.billing_address.state ? `, ${lead.billing_address.state}` : ""}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 shrink-0">
                        {isSelected ? (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 dark:border-slate-600" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Lead Preview */}
            {selectedLeadPreview && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/30">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <Building2 className="h-4 w-4 shrink-0" />
                    <span>
                      Target Lead: {selectedLeadPreview.company_name || selectedLeadPreview.name} (
                      {selectedLeadPreview.lead_no || "Selected"})
                    </span>
                  </div>
                  {loadingSelectedLead && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      <Loader2 className="h-3 w-3 animate-spin" /> Loading details...
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-emerald-700/90 dark:text-emerald-300/80">
                  Customer details, billing address, GSTIN, departments, and sales representative will be loaded from this Lead. Line items, pricing, terms, branch, and signatory will be copied from #{quotation.quotation_no || quotation.ref_no}.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-white/10 dark:bg-slate-900/60">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              A Lead is required for every copied quotation.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedLeadId || loadingSelectedLead}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {loadingSelectedLead && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Continue to Quotation
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Create Lead Modal */}
      <CreateLeadFormModal
        open={createLeadOpen}
        portalHome={portalHome}
        onClose={() => setCreateLeadOpen(false)}
        onSuccess={(createdLead) => {
          setCreateLeadOpen(false);
          setCreatedLeadCache(createdLead);
          setSelectedLeadId(String(createdLead._id));
          refetchLeads();
        }}
      />
    </>
  );
}
