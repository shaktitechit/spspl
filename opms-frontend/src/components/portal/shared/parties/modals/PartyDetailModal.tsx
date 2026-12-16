"use client";

import { useCallback, useEffect, useState } from "react";

import {
  mutationRejectedMessage,
  mutationSuccessCopy,
} from "@/lib/mutationMessages";
import { toast } from "@/lib/toast";
import { PartyContactsEditor } from "@/components/portal/shared/parties/components/PartyContactsEditor";
import {
  contactsEqual,
  contactsFromParty,
  emptyPartyContact,
  findDuplicatePartyContacts,
  sanitizePartyContacts,
  type PartyContact,
} from "@/lib/partyContacts";
import { Plus, Trash2, MapPin, Building, Star, Check, AlertTriangle, ExternalLink, RotateCcw } from "lucide-react";
import {
  useCheckPartyDuplicateMutation,
  useCreatePartyMutation,
  useGetPartyQuery,
  usePatchPartyMutation,
  useRestorePartyMutation,
  type PartyDuplicateCheckResult,
  type PartyDuplicateMatch,
  type PartyShippingAddress,
} from "@/store/api";
import { PartyGeoFields } from "@/components/portal/shared/parties/components/PartyGeoFields";
import { PartyZoneField } from "@/components/portal/shared/parties/components/PartyZoneField";
import { PartyCategoryField } from "@/components/portal/shared/parties/components/PartyCategoryField";
import {
  PartyAssignedUsersField,
  extractAssignedUserIds,
} from "@/components/portal/shared/parties/components/PartyAssignedUsersField";
import { resolvePortalPresentation } from "@/components/portal/shared/shell/portalPresentation";
import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";

export type PartyDetailModalProps = {
  partyId: string | null;
  create?: boolean;
  open?: boolean;
  initialName?: string;
  /** When creating, load this party's fields into the form (new record on save). */
  duplicateFromId?: string | null;
  portalHome?: string;
  initialTab?: "details" | "contacts" | "address" | "users";
  onSuccess?: (party: Record<string, unknown>) => void;
  onClose: () => void;
};

const inputClass =
  "w-full rounded-lg border border-slate-200/95 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50";
const labelClass = "text-xs font-medium text-slate-700 dark:text-slate-300";
const btnSecondaryClass =
  "rounded-lg border border-slate-200/95 px-3 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/5";

const PARTY_TYPE_OPTIONS = [
  "customer",
  "supplier",
  "both",
  "leads",
  "quotation",
  "visits",
] as const;

function stringField(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function valsEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    (a === null || a === undefined || a === "") &&
    (b === null || b === undefined || b === "")
  )
    return true;
  return false;
}

function shippingAddressesEqual(a: PartyShippingAddress[], b: PartyShippingAddress[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.label !== y.label ||
      x.recipient_name !== y.recipient_name ||
      x.phone !== y.phone ||
      x.gst_no !== y.gst_no ||
      x.address_line_1 !== y.address_line_1 ||
      x.address_line_2 !== y.address_line_2 ||
      x.city !== y.city ||
      x.district !== y.district ||
      x.state !== y.state ||
      x.pincode !== y.pincode ||
      x.country !== y.country ||
      Boolean(x.is_default) !== Boolean(y.is_default)
    ) {
      return false;
    }
  }
  return true;
}

type PartyState = {
  party_name: string;
  party_type: (typeof PARTY_TYPE_OPTIONS)[number];
  contacts: PartyContact[];
  gst_no: string;
  drug_license_no: string;
  district: string;
  state: string;
  country_id: string;
  state_id: string;
  district_id: string;
  city_id: string;
  zone_id: string;
  category_id: string;
  assigned_users: string[];
  payment_terms: string;
  is_active: boolean;
  is_featured: boolean;
  sra: boolean;
  sra_from_date: string;
  sra_to_date: string;
  billing_address: {
    address_line_1: string;
    address_line_2: string;
    city: string;
    district: string;
    state: string;
    pincode: string;
    country: string;
  };
  shipping_address: {
    address_line_1: string;
    address_line_2: string;
    city: string;
    district: string;
    state: string;
    pincode: string;
    country: string;
  };
  shipping_addresses: PartyShippingAddress[];
};

const defaultPartyState = (): PartyState => ({
  party_name: "",
  party_type: "customer",
  contacts: [emptyPartyContact()],
  gst_no: "",
  drug_license_no: "",
  district: "",
  state: "",
  country_id: "",
  state_id: "",
  district_id: "",
  city_id: "",
  zone_id: "",
  category_id: "",
  assigned_users: [],
  payment_terms: "",
  is_active: true,
  is_featured: false,
  sra: false,
  sra_from_date: "",
  sra_to_date: "",
  billing_address: {
    address_line_1: "",
    address_line_2: "",
    city: "",
    district: "",
    state: "",
    pincode: "",
    country: "India",
  },
  shipping_address: {
    address_line_1: "",
    address_line_2: "",
    city: "",
    district: "",
    state: "",
    pincode: "",
    country: "India",
  },
  shipping_addresses: [],
});

function toDateString(v: unknown): string {
  if (v == null || v === "") return "";
  const d = new Date(String(v));
  if (isNaN(d.getTime())) return "";
  return d.toISOString().split("T")[0];
}

function partyToFormState(p: Record<string, unknown>, opts?: { asCopy?: boolean }): PartyState {
  const bAddr = (p.billing_address || {}) as Record<string, unknown>;
  const sAddr = (p.shipping_address || {}) as Record<string, unknown>;
  const loadedContacts = contactsFromParty(p);
  const baseName = stringField(p.party_name);
  return {
    party_name: opts?.asCopy && baseName ? `${baseName} (Copy)` : baseName,
    party_type: (function () {
      const t = String(p.party_type || "").toLowerCase().trim();
      if (t === "lead") return "leads";
      if (t === "quotations") return "quotation";
      if (t === "visit") return "visits";
      return (PARTY_TYPE_OPTIONS as readonly string[]).includes(t)
        ? (t as PartyState["party_type"])
        : "customer";
    })(),
    contacts: loadedContacts.length > 0 ? loadedContacts : [emptyPartyContact()],
    gst_no: opts?.asCopy ? "" : stringField(p.gst_no),
    drug_license_no: stringField(p.drug_license_no),
    district: stringField(p.district),
    state: stringField(p.state),
    country_id: p.country_id != null ? String(p.country_id) : "",
    state_id: p.state_id != null ? String(p.state_id) : "",
    district_id: p.district_id != null ? String(p.district_id) : "",
    city_id: p.city_id != null ? String(p.city_id) : "",
    zone_id: p.zone_id != null ? String(p.zone_id) : "",
    category_id: p.category_id != null ? String(p.category_id) : "",
    assigned_users: extractAssignedUserIds(p.assigned_users),
    payment_terms: stringField(p.payment_terms),
    is_active: p.is_active !== false,
    is_featured: p.is_featured === true,
    sra: p.sra === true,
    sra_from_date: toDateString(p.sra_from_date),
    sra_to_date: toDateString(p.sra_to_date),
    billing_address: {
      address_line_1: stringField(bAddr.address_line_1),
      address_line_2: stringField(bAddr.address_line_2),
      city: stringField(bAddr.city),
      district: stringField(bAddr.district) || stringField(p.district),
      state: stringField(bAddr.state),
      pincode: stringField(bAddr.pincode),
      country: stringField(bAddr.country) || "India",
    },
    shipping_address: {
      address_line_1: stringField(sAddr.address_line_1),
      address_line_2: stringField(sAddr.address_line_2),
      city: stringField(sAddr.city),
      district: stringField(sAddr.district),
      state: stringField(sAddr.state),
      pincode: stringField(sAddr.pincode),
      country: stringField(sAddr.country) || "India",
    },
    shipping_addresses: Array.isArray(p.shipping_addresses)
      ? (p.shipping_addresses as PartyShippingAddress[]).map((a) => ({
        _id: a._id ? String(a._id) : undefined,
        id: a.id ? String(a.id) : undefined,
        label: stringField(a.label),
        recipient_name: stringField(a.recipient_name),
        phone: stringField(a.phone),
        gst_no: stringField(a.gst_no),
        address_line_1: stringField(a.address_line_1),
        address_line_2: stringField(a.address_line_2),
        city: stringField(a.city),
        district: stringField(a.district),
        state: stringField(a.state),
        pincode: stringField(a.pincode),
        country: stringField(a.country) || "India",
        is_default: a.is_default === true,
      }))
      : [],
  };
}

export function PartyDetailModal({
  partyId,
  create = false,
  open,
  initialName,
  duplicateFromId = null,
  portalHome,
  initialTab = "details",
  onSuccess,
  onClose,
}: PartyDetailModalProps) {
  const isEditing = !create && partyId != null && partyId !== "";
  const isDuplicating = create && !!duplicateFromId;
  const show = (open ?? true) && (create || isEditing);
  const sourcePartyId = isEditing ? (partyId ?? "") : isDuplicating ? (duplicateFromId ?? "") : "";
  const portal = portalHome?.replace("/", "") ?? "";
  const { portalName } = resolvePortalPresentation(portal || "admin");

  // Queries — edit loads partyId; duplicate create loads the source party for prefills
  const { data: rawParty, isFetching } = useGetPartyQuery(sourcePartyId, {
    skip: !sourcePartyId,
  });

  const [createParty, { isLoading: isCreating }] = useCreatePartyMutation();
  const [patchParty, { isLoading: isPatching }] = usePatchPartyMutation();
  const [checkPartyDuplicate] = useCheckPartyDuplicateMutation();
  const [restoreParty, { isLoading: isRestoring }] = useRestorePartyMutation();
  const isSaving = isCreating || isPatching || isRestoring;

  // Local Form state
  const [form, setForm] = useState<PartyState>(defaultPartyState());
  const [activeTab, setActiveTab] = useState<"details" | "contacts" | "address" | "users">(initialTab);
  const [dupState, setDupState] = useState<PartyDuplicateCheckResult | null>(null);
  const filledContactCount = sanitizePartyContacts(form.contacts).length;

  const syncGeoToBilling = useCallback(
    (names: { country?: string; state?: string; district?: string; city?: string }) => {
      setForm((f) => ({
        ...f,
        billing_address: {
          ...f.billing_address,
          ...(names.country !== undefined ? { country: names.country } : {}),
          ...(names.state !== undefined ? { state: names.state } : {}),
          ...(names.district !== undefined ? { district: names.district } : {}),
          ...(names.city !== undefined ? { city: names.city } : {}),
        },
      }));
    },
    []
  );

  // Sync loaded party into form (edit or duplicate-create)
  useEffect(() => {
    if (rawParty && typeof rawParty === "object" && sourcePartyId) {
      setForm(
        partyToFormState(rawParty as Record<string, unknown>, {
          asCopy: isDuplicating,
        }),
      );
    } else if (create && !isDuplicating) {
      setForm({
        ...defaultPartyState(),
        ...(initialName ? { party_name: initialName } : {}),
      });
    }
  }, [rawParty, create, isDuplicating, sourcePartyId, initialName]);

  // Clean form when modal closes or prefill initialName on open
  useEffect(() => {
    if (!show) {
      setForm(defaultPartyState());
      setActiveTab("details");
      setDupState(null);
    } else {
      setActiveTab(initialTab);
      if (create && !isDuplicating && initialName) {
        setForm((prev) => ({
          ...prev,
          party_name: prev.party_name || initialName,
        }));
      }
    }
  }, [show, initialTab, create, isDuplicating, initialName]);

  // Debounced live duplicate check
  const contactPhonesKey = sanitizePartyContacts(form.contacts)
    .map((c) => c.phone)
    .filter(Boolean)
    .join(",");

  useEffect(() => {
    if (!show) return;

    const hasName = Boolean(form.party_name.trim());
    const hasGst = Boolean(form.gst_no.trim());
    const hasPhone = Boolean(contactPhonesKey);
    if (!hasName && !hasGst && !hasPhone) {
      setDupState(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void checkPartyDuplicate({
        excludeId: isEditing ? partyId : null,
        party_name: form.party_name.trim(),
        gst_no: form.gst_no.trim(),
        contacts: sanitizePartyContacts(form.contacts),
        state_id: form.state_id || null,
        city_id: form.city_id || null,
        state: form.state,
        billing_address: form.billing_address,
      })
        .unwrap()
        .then((res) => {
          if (!cancelled) setDupState(res);
        })
        .catch(() => {
          // Non-fatal pre-flight check failure; server still enforces on submit
        });
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    show,
    isEditing,
    partyId,
    form.party_name,
    form.gst_no,
    contactPhonesKey,
    form.state_id,
    form.city_id,
    form.state,
    checkPartyDuplicate,
  ]);

  // Keyboard shortcut (Escape to close)
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [show, isSaving, onClose]);

  // Submit Handler
  const handleSave = useCallback(async () => {
    if (!form.party_name.trim()) {
      toast.error("Party Name is required");
      return;
    }

    const contacts = sanitizePartyContacts(form.contacts);
    if (!contacts.some((c) => c.phone)) {
      toast.error("At least one contact must have a phone number");
      return;
    }

    const dupContacts = findDuplicatePartyContacts(contacts);
    if (dupContacts.length > 0) {
      toast.error(`Duplicate contact in party: ${dupContacts[0].reason} is already listed.`);
      setActiveTab("contacts");
      return;
    }

    if (dupState && (dupState.hasHardBlock || dupState.hasDeletedMatch)) {
      toast.error("Duplicate party found. Update the party details to make it unique before saving.");
      return;
    }

    const payload = {
      ...form,
      contacts,
      contact_person: contacts[0]?.name ?? "",
      mobile: contacts[0]?.phone ?? "",
      email: contacts[0]?.email ?? "",
      country_id: form.country_id || null,
      state_id: form.state_id || null,
      district_id: form.district_id || null,
      city_id: form.city_id || null,
      zone_id: form.zone_id || null,
      category_id: form.category_id || null,
      sra_from_date: form.sra ? (form.sra_from_date || null) : null,
      sra_to_date: form.sra ? (form.sra_to_date || null) : null,
      shipping_addresses: form.shipping_addresses,
    };

    try {
      if (create) {
        const createdRes = (await createParty(payload as any).unwrap()) as Record<string, unknown>;
        toast.success(mutationSuccessCopy("createParty"));
        onSuccess?.(createdRes);
        onClose();
      } else if (partyId) {
        // Calculate minimal diff payload
        const patch: Record<string, any> = {};
        const pObj = rawParty as any;
        const bAddr = pObj.billing_address || {};
        const sAddr = pObj.shipping_address || {};

        if (!valsEqual(form.party_name, pObj.party_name)) patch.party_name = form.party_name;
        if (!valsEqual(form.party_type, pObj.party_type)) patch.party_type = form.party_type;
        if (!contactsEqual(contacts, contactsFromParty(pObj))) {
          patch.contacts = contacts;
          patch.contact_person = contacts[0]?.name ?? "";
          patch.mobile = contacts[0]?.phone ?? "";
          patch.email = contacts[0]?.email ?? "";
        }
        if (!valsEqual(form.gst_no, pObj.gst_no)) patch.gst_no = form.gst_no;
        if (!valsEqual(form.drug_license_no, pObj.drug_license_no)) patch.drug_license_no = form.drug_license_no;
        if (!valsEqual(form.district, pObj.district)) patch.district = form.district;
        if (!valsEqual(form.state, pObj.state)) patch.state = form.state;
        if (!valsEqual(form.country_id || null, pObj.country_id ? String(pObj.country_id) : null)) {
          patch.country_id = form.country_id || null;
        }
        if (!valsEqual(form.state_id || null, pObj.state_id ? String(pObj.state_id) : null)) {
          patch.state_id = form.state_id || null;
        }
        if (!valsEqual(form.district_id || null, pObj.district_id ? String(pObj.district_id) : null)) {
          patch.district_id = form.district_id || null;
        }
        if (!valsEqual(form.city_id || null, pObj.city_id ? String(pObj.city_id) : null)) {
          patch.city_id = form.city_id || null;
        }
        if (!valsEqual(form.zone_id || null, pObj.zone_id ? String(pObj.zone_id) : null)) {
          patch.zone_id = form.zone_id || null;
        }
        if (!valsEqual(form.category_id || null, pObj.category_id ? String(pObj.category_id) : null)) {
          patch.category_id = form.category_id || null;
        }
        const prevAssigned = extractAssignedUserIds(pObj.assigned_users);
        const assignedChanged =
          form.assigned_users.length !== prevAssigned.length ||
          form.assigned_users.some((id, idx) => id !== prevAssigned[idx]);
        if (assignedChanged) {
          patch.assigned_users = form.assigned_users;
        }
        if (!valsEqual(form.payment_terms, pObj.payment_terms)) patch.payment_terms = form.payment_terms;
        if (form.is_active !== (pObj.is_active !== false)) patch.is_active = form.is_active;
        if (form.is_featured !== (pObj.is_featured === true)) patch.is_featured = form.is_featured;
        if (form.sra !== pObj.sra) patch.sra = form.sra;
        const nextFromDate = form.sra ? (form.sra_from_date || null) : null;
        if (!valsEqual(nextFromDate, pObj.sra_from_date ? toDateString(pObj.sra_from_date) : null)) {
          patch.sra_from_date = nextFromDate;
        }
        const nextToDate = form.sra ? (form.sra_to_date || null) : null;
        if (!valsEqual(nextToDate, pObj.sra_to_date ? toDateString(pObj.sra_to_date) : null)) {
          patch.sra_to_date = nextToDate;
        }

        // Address diff
        const billingDiff: Record<string, any> = {};
        for (const [k, v] of Object.entries(form.billing_address)) {
          if (!valsEqual(v, bAddr[k])) billingDiff[k] = v;
        }
        if (Object.keys(billingDiff).length > 0) {
          patch.billing_address = { ...bAddr, ...billingDiff };
        }

        const shippingDiff: Record<string, any> = {};
        for (const [k, v] of Object.entries(form.shipping_address)) {
          if (!valsEqual(v, sAddr[k])) shippingDiff[k] = v;
        }
        if (Object.keys(shippingDiff).length > 0) {
          patch.shipping_address = { ...sAddr, ...shippingDiff };
        }

        if (
          !shippingAddressesEqual(
            form.shipping_addresses,
            Array.isArray(pObj.shipping_addresses) ? pObj.shipping_addresses : [],
          )
        ) {
          patch.shipping_addresses = form.shipping_addresses;
        }

        if (Object.keys(patch).length === 0) {
          toast.info("No modifications detected");
          onClose();
          return;
        }

        await patchParty({ id: partyId, patch }).unwrap();
        toast.success(mutationSuccessCopy("patchParty"));
        onClose();
      }
    } catch (rejected: unknown) {
      const errObj = rejected as { status?: number; data?: { details?: { code?: string; matches?: PartyDuplicateMatch[] } } };
      if (errObj?.status === 409 && Array.isArray(errObj?.data?.details?.matches)) {
        const matches = errObj.data.details.matches;
        setDupState({
          hasHardBlock: matches.some((m) => m.severity === "block"),
          hasDeletedMatch: matches.some((m) => m.severity === "deleted"),
          hasWarning: matches.some((m) => m.severity === "warn"),
          matches,
        });
      }
      toast.error(mutationRejectedMessage(rejected));
    }
  }, [form, create, partyId, rawParty, createParty, patchParty, onClose, onSuccess, dupState]);

  const handleRestoreMatch = useCallback(
    async (matchId: string) => {
      try {
        const restored = (await restoreParty(matchId).unwrap()) as Record<string, unknown>;
        toast.success("Deleted party restored successfully!");
        onSuccess?.(restored);
        onClose();
      } catch (err) {
        toast.error(mutationRejectedMessage(err));
      }
    },
    [restoreParty, onSuccess, onClose]
  );

  const copyBillingToShipping = () => {
    setForm((f) => ({
      ...f,
      shipping_address: { ...f.billing_address },
    }));
    toast.success("Billing address copied to shipping!");
  };

  if (!show) return null;

  return (
    <LargeModalPortal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        role="presentation"
        onClick={() => !isSaving && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          className="flex max-h-[min(90dvh,750px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xl dark:border-white/10 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200/90 px-5 py-4 dark:border-white/10">
            <div>
              {portalHome ? (
                <span className="mb-1 inline-flex rounded bg-slate-900 px-2 py-0.5 text-2xs font-bold uppercase tracking-widest text-white dark:bg-white dark:text-slate-900">
                  {portalName}
                </span>
              ) : null}
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                {create
                  ? isDuplicating
                    ? isFetching
                      ? "Loading…"
                      : "Duplicate Party"
                    : "Add Party"
                  : isFetching
                    ? "Loading Details..."
                    : form.party_name || "Party Detail"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {create
                  ? isDuplicating
                    ? "Review the copied details, then save as a new party"
                    : "Create customer or supplier profile"
                  : "View or edit contact and location records"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          {/* Duplicate Detection Banner */}
          {dupState && dupState.matches.length > 0 ? (
            <div
              className={`border-b px-5 py-3 text-xs ${
                dupState.hasHardBlock
                  ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-100"
                  : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="font-semibold">
                    {dupState.hasHardBlock || dupState.hasDeletedMatch
                      ? "Duplicate party detected — make details unique to continue"
                      : "Shared contact phone detected — verify this is a different party before saving"}
                  </div>
                  <ul className="space-y-1">
                    {dupState.matches.slice(0, 3).map((m) => {
                      const reasonLabels = m.matchReasons
                        .map((r) =>
                          r === "gst_exact"
                            ? "Same GSTIN"
                            : r === "name_geo"
                              ? "Same name & location"
                              : r === "name_exact"
                                ? "Same name"
                                : "Same phone"
                        )
                        .join(", ");
                      const partyUrl = `${portalHome || "/admin"}/parties/${m._id}`;
                      return (
                        <li
                          key={m._id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/60"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold">{m.party_name}</span>
                            {m.gst_no ? <span className="ml-1.5 font-mono opacity-80">({m.gst_no})</span> : null}
                            {m.mobile ? <span className="ml-1.5 opacity-80">• {m.mobile}</span> : null}
                            {m.state || m.city ? (
                              <span className="ml-1.5 opacity-75">
                                • {[m.city, m.state].filter(Boolean).join(", ")}
                              </span>
                            ) : null}
                            <span className="ml-1.5 rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-medium dark:bg-white/10">
                              {m.deletedAt ? `Deleted • ${reasonLabels}` : reasonLabels}
                            </span>
                          </div>
                          {m.deletedAt ? (
                            <button
                              type="button"
                              onClick={() => void handleRestoreMatch(m._id)}
                              disabled={isSaving}
                              className="inline-flex items-center gap-1 rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restore
                            </button>
                          ) : (
                            <a
                              href={partyUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80"
                            >
                              Open <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          ) : null}

          {/* Tabs */}
          <div className="flex border-b border-slate-200/90 px-5 dark:border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab("details")}
              className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${activeTab === "details"
                ? "border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-500"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
            >
              Basic Info & Licenses
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("contacts")}
              className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${activeTab === "contacts"
                ? "border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-500"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
            >
              Contacts
              {filledContactCount > 0 ? (
                <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-2xs font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                  {filledContactCount}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("address")}
              className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${activeTab === "address"
                ? "border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-500"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
            >
              Addresses
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${activeTab === "users"
                ? "border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-500"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
            >
              Assigned Users
              {form.assigned_users.length > 0 ? (
                <span className="ml-1 rounded-full bg-blue-50 px-1.5 py-0.5 text-2xs font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                  {form.assigned_users.length}
                </span>
              ) : null}
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6 min-h-0">
            {isFetching && !create ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Loading profile data...</p>
            ) : activeTab === "users" ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Assign one or more portal users to manage or own this party. You can filter parties by assigned user in the directory.
                </p>
                <PartyAssignedUsersField
                  value={form.assigned_users}
                  onChange={(assigned_users) => setForm((f) => ({ ...f, assigned_users }))}
                  labelClass={labelClass}
                  disabled={isSaving}
                  enabled={show}
                />
              </div>
            ) : activeTab === "contacts" ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add department contacts with phone, email, and alternate numbers. The first contact is used as the primary contact across the directory.
                </p>
                <PartyContactsEditor
                  contacts={form.contacts}
                  onChange={(contacts) => setForm((f) => ({ ...f, contacts }))}
                  disabled={isSaving}
                />
              </div>
            ) : activeTab === "details" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1 md:col-span-2">
                  <label className={labelClass}>Party Name *</label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. Apollo Pharmacy / Cipla Ltd"
                    value={form.party_name}
                    onChange={(e) => setForm((f) => ({ ...f, party_name: e.target.value }))}
                    disabled={isSaving}
                  />
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Party Type</label>
                  <select
                    className={inputClass}
                    value={form.party_type}
                    onChange={(e) => setForm((f) => ({ ...f, party_type: e.target.value as any }))}
                    disabled={isSaving}
                  >
                    <option value="customer">Customer (Hospital / Retailer)</option>
                    <option value="supplier">Supplier (Distributor / Manufacturer)</option>
                    <option value="both">Both (Customer & Supplier)</option>
                    <option value="leads">Leads</option>
                    <option value="quotation">Quotation</option>
                    <option value="visits">Visits</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>GSTIN</label>
                  <input
                    type="text"
                    className={`${inputClass} uppercase`}
                    placeholder="e.g. 07AAAAA1111A1Z1"
                    value={form.gst_no}
                    onChange={(e) => setForm((f) => ({ ...f, gst_no: e.target.value.toUpperCase() }))}
                    disabled={isSaving}
                  />
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Drug License No</label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. DL-12345/6789"
                    value={form.drug_license_no}
                    onChange={(e) => setForm((f) => ({ ...f, drug_license_no: e.target.value }))}
                    disabled={isSaving}
                  />
                </div>

                <PartyGeoFields
                  value={{
                    country_id: form.country_id,
                    state_id: form.state_id,
                    district_id: form.district_id,
                    city_id: form.city_id,
                    state: form.state,
                    district: form.district,
                  }}
                  onChange={(geo) =>
                    setForm((f) => ({
                      ...f,
                      country_id: geo.country_id,
                      state_id: geo.state_id,
                      district_id: geo.district_id ?? "",
                      city_id: geo.city_id,
                      state: geo.state,
                      district: geo.district ?? "",
                    }))
                  }
                  onSyncAddressNames={syncGeoToBilling}
                  inputClass={inputClass}
                  labelClass={labelClass}
                  disabled={isSaving}
                />

                <PartyZoneField
                  zoneId={form.zone_id}
                  onChange={(zone_id) => setForm((f) => ({ ...f, zone_id }))}
                  inputClass={inputClass}
                  labelClass={labelClass}
                  disabled={isSaving}
                />

                <PartyCategoryField
                  categoryId={form.category_id}
                  onChange={(category_id) => setForm((f) => ({ ...f, category_id }))}
                  inputClass={inputClass}
                  labelClass={labelClass}
                  disabled={isSaving}
                />

                <div className="space-y-1">
                  <label className={labelClass}>Payment Terms (Days / Type)</label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. Net 30, Cash on Delivery"
                    value={form.payment_terms}
                    onChange={(e) => setForm((f) => ({ ...f, payment_terms: e.target.value }))}
                    disabled={isSaving}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6 mt-7 md:col-span-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="party-active"
                      className="h-4 w-4 rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950 cursor-pointer"
                      checked={form.is_active}
                      onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                      disabled={isSaving}
                    />
                    <label htmlFor="party-active" className="text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                      Is Active Profile
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="party-featured"
                      className="h-4 w-4 rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950 cursor-pointer"
                      checked={form.is_featured}
                      onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
                      disabled={isSaving}
                    />
                    <label htmlFor="party-featured" className="text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                      Featured Party
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="party-sra"
                      className="h-4 w-4 rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950 cursor-pointer"
                      checked={form.sra}
                      onChange={(e) => setForm((f) => ({ ...f, sra: e.target.checked }))}
                      disabled={isSaving}
                    />
                    <label htmlFor="party-sra" className="text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                      SRA (Special Rate Approval)
                    </label>
                  </div>
                </div>

                {form.sra && (
                  <div className="grid grid-cols-2 gap-4 w-full md:col-span-2 pt-3 border-t border-slate-100 dark:border-white/5">
                    <div className="space-y-1">
                      <label className={labelClass}>SRA From Date</label>
                      <input
                        type="date"
                        className={inputClass}
                        value={form.sra_from_date}
                        onChange={(e) => setForm((f) => ({ ...f, sra_from_date: e.target.value }))}
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>SRA To Date</label>
                      <input
                        type="date"
                        className={inputClass}
                        value={form.sra_to_date}
                        onChange={(e) => setForm((f) => ({ ...f, sra_to_date: e.target.value }))}
                        disabled={isSaving}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                <div className="space-y-4 rounded-xl border border-slate-200/90 p-4 dark:border-white/10 dark:bg-slate-950/20">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Geography</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <PartyGeoFields
                      value={{
                        country_id: form.country_id,
                        state_id: form.state_id,
                        district_id: form.district_id,
                        city_id: form.city_id,
                        state: form.state,
                        district: form.district,
                      }}
                      onChange={(geo) =>
                        setForm((f) => ({
                          ...f,
                          country_id: geo.country_id,
                          state_id: geo.state_id,
                          district_id: geo.district_id ?? "",
                          city_id: geo.city_id,
                          state: geo.state,
                          district: geo.district ?? "",
                        }))
                      }
                      onSyncAddressNames={(names) => {
                        setForm((f) => ({
                          ...f,
                          billing_address: {
                            ...f.billing_address,
                            ...(names.country !== undefined ? { country: names.country } : {}),
                            ...(names.state !== undefined ? { state: names.state } : {}),
                            ...(names.district !== undefined ? { district: names.district } : {}),
                            ...(names.city !== undefined ? { city: names.city } : {}),
                          },
                          shipping_address: {
                            ...f.shipping_address,
                            ...(names.country !== undefined ? { country: names.country } : {}),
                            ...(names.state !== undefined ? { state: names.state } : {}),
                            ...(names.district !== undefined ? { district: names.district } : {}),
                            ...(names.city !== undefined ? { city: names.city } : {}),
                          },
                        }));
                      }}
                      inputClass={inputClass}
                      labelClass={labelClass}
                      disabled={isSaving}
                    />
                    <PartyZoneField
                      zoneId={form.zone_id}
                      onChange={(zone_id) => setForm((f) => ({ ...f, zone_id }))}
                      inputClass={inputClass}
                      labelClass={labelClass}
                      disabled={isSaving}
                    />
                    <PartyCategoryField
                      categoryId={form.category_id}
                      onChange={(category_id) => setForm((f) => ({ ...f, category_id }))}
                      inputClass={inputClass}
                      labelClass={labelClass}
                      disabled={isSaving}
                    />
                  </div>
                </div>
                {/* Billing address */}
                <div className="space-y-4 rounded-xl border border-slate-200/90 p-4 dark:border-white/10 dark:bg-slate-950/20">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Billing Address</h3>
                  <p className="text-2xs text-slate-500">City/town, district, state, and country follow geography selections above.</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1 md:col-span-2">
                      <label className={labelClass}>Address Line 1</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.billing_address.address_line_1}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            billing_address: { ...f.billing_address, address_line_1: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <label className={labelClass}>Address Line 2</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.billing_address.address_line_2}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            billing_address: { ...f.billing_address, address_line_2: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>City / Town</label>
                      <input type="text" className={inputClass} value={form.billing_address.city} readOnly disabled />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>District</label>
                      <input type="text" className={inputClass} value={form.billing_address.district} readOnly disabled />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>State</label>
                      <input type="text" className={inputClass} value={form.billing_address.state} readOnly disabled />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Pincode</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.billing_address.pincode}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            billing_address: { ...f.billing_address, pincode: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Country</label>
                      <input type="text" className={inputClass} value={form.billing_address.country} readOnly disabled />
                    </div>
                  </div>
                </div>

                {/* Action trigger copy */}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={copyBillingToShipping}
                    className="rounded bg-blue-50/50 border border-blue-200 text-blue-700 px-3 py-1.5 text-xs font-semibold hover:bg-blue-50 dark:bg-blue-950/20 dark:border-blue-900/30 dark:text-blue-400"
                  >
                    Copy to Shipping Address ↓
                  </button>
                </div>

                {/* Shipping address */}
                <div className="space-y-4 rounded-xl border border-slate-200/90 p-4 dark:border-white/10 dark:bg-slate-950/20">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Shipping Address</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1 md:col-span-2">
                      <label className={labelClass}>Address Line 1</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.shipping_address.address_line_1}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            shipping_address: { ...f.shipping_address, address_line_1: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <label className={labelClass}>Address Line 2</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.shipping_address.address_line_2}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            shipping_address: { ...f.shipping_address, address_line_2: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>City</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.shipping_address.city}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            shipping_address: { ...f.shipping_address, city: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>State</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.shipping_address.state}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            shipping_address: { ...f.shipping_address, state: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Pincode</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.shipping_address.pincode}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            shipping_address: { ...f.shipping_address, pincode: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={labelClass}>Country</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={form.shipping_address.country}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            shipping_address: { ...f.shipping_address, country: e.target.value },
                          }))
                        }
                        disabled={isSaving}
                      />
                    </div>
                  </div>
                </div>

                {/* Multiple Delivery Locations / Warehouses */}
                <div className="space-y-4 rounded-xl border border-slate-200/90 p-4 dark:border-white/10 dark:bg-slate-950/20">
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 dark:border-white/10">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-blue-500" />
                        Additional Delivery Locations / Warehouses ({form.shipping_addresses.length})
                      </h3>
                      <p className="text-2xs text-slate-500 dark:text-slate-400">
                        Save branch clinics, warehouses, and drop points to select quickly on orders.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setForm((f) => ({
                          ...f,
                          shipping_addresses: [
                            ...f.shipping_addresses,
                            {
                              label: `Location #${f.shipping_addresses.length + 1}`,
                              recipient_name: "",
                              phone: "",
                              gst_no: "",
                              address_line_1: "",
                              address_line_2: "",
                              city: "",
                              state: "",
                              pincode: "",
                              country: "India",
                              is_default: f.shipping_addresses.length === 0,
                            },
                          ],
                        }));
                      }}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Delivery Location</span>
                    </button>
                  </div>

                  {form.shipping_addresses.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                      No additional delivery locations configured yet. Click above to add warehouses, branch offices, or clinics.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {form.shipping_addresses.map((loc, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-white/10 dark:bg-slate-900/50 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-white/5">
                            <div className="flex items-center gap-2 flex-1 max-w-sm">
                              <input
                                type="text"
                                placeholder="Location Label (e.g. South Delhi Clinic)"
                                className={`${inputClass} font-semibold text-xs`}
                                value={loc.label || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], label: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setForm((f) => {
                                    const updated = f.shipping_addresses.map((item, i) => ({
                                      ...item,
                                      is_default: i === idx,
                                    }));
                                    return {
                                      ...f,
                                      shipping_addresses: updated,
                                      shipping_address: {
                                        address_line_1: loc.address_line_1 || "",
                                        address_line_2: loc.address_line_2 || "",
                                        city: loc.city || "",
                                        district: loc.district || "",
                                        state: loc.state || "",
                                        pincode: loc.pincode || "",
                                        country: loc.country || "India",
                                      },
                                    };
                                  });
                                  toast.success(`Set "${loc.label || `Location #${idx + 1}`}" as primary shipping address`);
                                }}
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-2xs font-semibold transition cursor-pointer ${loc.is_default
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  : "border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5"
                                  }`}
                              >
                                <Star className={`h-3 w-3 ${loc.is_default ? "fill-amber-500 text-amber-500" : ""}`} />
                                <span>{loc.is_default ? "Default Location" : "Set as Default"}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setForm((f) => ({
                                    ...f,
                                    shipping_addresses: f.shipping_addresses.filter((_, i) => i !== idx),
                                  }));
                                }}
                                disabled={isSaving}
                                className="rounded-md p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                title="Delete location"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className={labelClass}>Contact Person</label>
                              <input
                                type="text"
                                placeholder="Name"
                                className={inputClass}
                                value={loc.recipient_name || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], recipient_name: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="space-y-1">
                              <label className={labelClass}>Contact Phone</label>
                              <input
                                type="text"
                                placeholder="Mobile"
                                className={inputClass}
                                value={loc.phone || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], phone: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="space-y-1">
                              <label className={labelClass}>State-Specific GSTIN</label>
                              <input
                                type="text"
                                placeholder="e.g. 27ABCDE1234F1Z5"
                                className={`${inputClass} font-mono uppercase`}
                                value={loc.gst_no || ""}
                                onChange={(e) => {
                                  const val = e.target.value.toUpperCase();
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], gst_no: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="space-y-1 md:col-span-2">
                              <label className={labelClass}>Address Line 1</label>
                              <input
                                type="text"
                                placeholder="Street / Building / Plot"
                                className={inputClass}
                                value={loc.address_line_1 || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], address_line_1: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="space-y-1 md:col-span-2">
                              <label className={labelClass}>Address Line 2</label>
                              <input
                                type="text"
                                placeholder="Area / Landmark"
                                className={inputClass}
                                value={loc.address_line_2 || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], address_line_2: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="space-y-1">
                              <label className={labelClass}>City</label>
                              <input
                                type="text"
                                placeholder="City"
                                className={inputClass}
                                value={loc.city || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], city: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="space-y-1">
                              <label className={labelClass}>State</label>
                              <input
                                type="text"
                                placeholder="State"
                                className={inputClass}
                                value={loc.state || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], state: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="space-y-1">
                              <label className={labelClass}>Pincode</label>
                              <input
                                type="text"
                                placeholder="Pincode"
                                className={inputClass}
                                value={loc.pincode || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], pincode: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>

                            <div className="space-y-1">
                              <label className={labelClass}>Country</label>
                              <input
                                type="text"
                                placeholder="Country"
                                className={inputClass}
                                value={loc.country || "India"}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setForm((f) => {
                                    const updated = [...f.shipping_addresses];
                                    updated[idx] = { ...updated[idx], country: val };
                                    return { ...f, shipping_addresses: updated };
                                  });
                                }}
                                disabled={isSaving}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="flex justify-end gap-2 border-t border-slate-200/90 px-5 py-3.5 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving || (isDuplicating && isFetching) || Boolean(dupState && (dupState.hasHardBlock || dupState.hasDeletedMatch))}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400"
            >
              {isSaving
                ? "Saving..."
                : create
                  ? isDuplicating
                    ? "Create Duplicate"
                    : "Add Party"
                  : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </LargeModalPortal>
  );
}
