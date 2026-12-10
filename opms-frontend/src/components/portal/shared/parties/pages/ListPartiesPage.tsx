"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import ListZonePartiesPage from "./ListZonePartiesPage";
import ZonePartiesPage from "./ZonePartiesPage";
import ListPartyCategoriesPage from "./ListPartyCategoriesPage";
import CategoryPartiesPage from "./CategoryPartiesPage";
import ListPartyCountriesPage from "./ListPartyCountriesPage";
import ListPartyStatesPage from "./ListPartyStatesPage";
import ListPartyDistrictsPage from "./ListPartyDistrictsPage";
import ListPartyCitiesPage from "./ListPartyCitiesPage";
import {
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  ExternalLink,
  Trash2,
  RefreshCw,
  LayoutDashboard,
  Plus,
  Upload,
  TableProperties,
  Copy,
  Users,
} from "lucide-react";

import { primaryContactDisplay } from "@/lib/partyContacts";
import { usePartyCategoriesCatalog } from "@/components/portal/shared/parties/components/usePartyCategoriesCatalog";
import { canBulkUploadParties } from "@/lib/permissions";
import { ConfirmDeletePartyModal } from "@/components/portal/shared/parties/modals/ConfirmDeletePartyModal";
import { ConfirmBulkDeletePartiesModal } from "@/components/portal/shared/parties/modals/ConfirmBulkDeletePartiesModal";
import { BulkAssignPartyUsersModal } from "@/components/portal/shared/parties/modals/BulkAssignPartyUsersModal";
import { normalizePortalUsers } from "@/components/portal/shared/parties/components/PartyAssignedUsersField";
import { PartyDetailModal } from "@/components/portal/shared/parties/modals/PartyDetailModal";
import { PortalBusyOverlay } from "@/components/portal/shared/shell/PortalBusyOverlay";
import { BulkUploadPartiesModal } from "@/components/portal/shared/parties/modals/BulkUploadPartiesModal";
import { GoogleSheetPartiesModal } from "@/components/portal/shared/parties/integrations/GoogleSheetPartiesModal";
import {
  mutationRejectedMessage,
  mutationSuccessCopy,
} from "@/lib/mutationMessages";
import { toast } from "@/lib/toast";
import {
  useDeletePartyMutation,
  useListPartiesQuery,
  useBulkDeletePartiesMutation,
  useListUsersQuery,
} from "@/store/api";
import { useAppSelector } from "@/store/hooks";
import { OrderListPaginationBar } from "@/components/portal/shared/orders/list/OrderListPaginationBar";
import { ListEntitySearchPanel } from "@/components/portal/shared/orders/list/ListEntitySearchPanel";
import { OrderListBottomTabStrip } from "@/components/portal/shared/orders/list/OrderListBottomTabStrip";

const btnCompactClass =
  "inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-white/5 cursor-pointer";

const PARTY_TYPE_TABS = [
  { id: "all", label: "All" },
  { id: "customer", label: "Customer" },
  { id: "supplier", label: "Supplier" },
  { id: "both", label: "Both" },
  { id: "leads", label: "Leads" },
  { id: "quotation", label: "Quotation" },
  { id: "visits", label: "Visits" },
] as const;

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;

function pickList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.items)) return o.items;
    if (Array.isArray(o.data)) return o.data;
  }
  return [];
}

type PartyRow = {
  _id?: string;
  id?: string;
  party_name?: string;
  party_type?:
    | "customer"
    | "supplier"
    | "both"
    | "leads"
    | "lead"
    | "quotation"
    | "quotations"
    | "visits"
    | "visit"
    | string;
  contact_person?: string;
  mobile?: string;
  email?: string;
  contacts?: Array<{
    name?: string;
    department?: string;
    phone?: string;
    email?: string;
    alternate_phone?: string;
  }>;
  gst_no?: string;
  drug_license_no?: string;
  district?: string;
  state?: string;
  billing_address?: { city?: string; district?: string; state?: string; country?: string };
  payment_terms?: string;
  is_active?: boolean;
  category_id?: string;
  sra?: boolean;
  sra_from_date?: string;
  sra_to_date?: string;
  shipping_addresses?: any[];
  assigned_users?: Array<
    string | { _id?: string; id?: string; name?: string; email?: string; department?: string }
  >;
};

function rowKey(row: unknown): string {
  if (row && typeof row === "object") {
    const o = row as { _id?: unknown; id?: unknown };
    if (o._id != null) return String(o._id);
    if (o.id != null) return String(o.id);
  }
  return "";
}

function rowLabel(row: PartyRow, fallbackId: string): string {
  if (typeof row.party_name === "string" && row.party_name.trim())
    return row.party_name.trim();
  return fallbackId || "Party";
}

function formatDateShort(v: unknown): string {
  if (v == null || v === "") return "";
  const d = v instanceof Date ? v : new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function renderPartyTypeBadge(type: string) {
  const norm = String(type || "").toLowerCase().trim();
  if (norm === "customer") {
    return (
      <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-2xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-700/10 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-500/20">
        Customer
      </span>
    );
  }
  if (norm === "supplier") {
    return (
      <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-2xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-700/10 dark:bg-indigo-500/10 dark:text-indigo-400 dark:ring-indigo-500/20">
        Supplier
      </span>
    );
  }
  if (norm === "both") {
    return (
      <span className="inline-flex items-center rounded-full bg-purple-50 px-2 py-0.5 text-2xs font-semibold text-purple-700 ring-1 ring-inset ring-purple-700/10 dark:bg-purple-500/10 dark:text-purple-400 dark:ring-purple-500/20">
        Both
      </span>
    );
  }
  if (norm === "leads" || norm === "lead") {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-2xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-700/10 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20">
        Leads
      </span>
    );
  }
  if (norm === "quotation" || norm === "quotations") {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-2xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-700/10 dark:bg-sky-500/10 dark:text-sky-400 dark:ring-sky-500/20">
        Quotation
      </span>
    );
  }
  if (norm === "visits" || norm === "visit") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-2xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-700/10 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20">
        Visits
      </span>
    );
  }
  return norm ? (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold capitalize text-slate-700 ring-1 ring-inset ring-slate-700/10 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/20">
      {norm}
    </span>
  ) : null;
}

function renderActiveBadge(active: boolean) {
  if (active) {
    return (
      <span className="inline-flex items-center gap-1 text-2xs font-semibold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-500/10 px-2 py-0.5 rounded-full ring-1 ring-inset ring-green-600/10 dark:ring-green-500/20">
        <span className="h-1.5 w-1.5 rounded-full bg-green-600 dark:bg-green-400" />
        Active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-2xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-500/10 px-2 py-0.5 rounded-full ring-1 ring-inset ring-slate-500/10 dark:ring-slate-500/20">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Inactive
    </span>
  );
}

export type ListPartiesPageProps = {
  /** Portal home path e.g. `/finance` */
  portalHome: string;
};



export default function ListPartiesPage({ portalHome }: ListPartiesPageProps) {
  const searchParams = useSearchParams();
  const view = searchParams.get("view") || "";

  const user = useAppSelector((s) => s.auth.user);
  const mayBulkUpload = canBulkUploadParties(user);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [assignedUserFilter, setAssignedUserFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 350);

    return () => clearTimeout(handler);
  }, [search]);

  const { categories, resolver: categoryResolver } = usePartyCategoriesCatalog(true, "all");
  const { data: usersRaw } = useListUsersQuery(undefined);
  const portalUsers = useMemo(() => normalizePortalUsers(usersRaw), [usersRaw]);
  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of portalUsers) map.set(u._id, u.name);
    return map;
  }, [portalUsers]);

  const { data, isLoading, isFetching, isError, refetch } = useListPartiesQuery({
    paginate: "true",
    page: currentPage.toString(),
    limit: itemsPerPage.toString(),
    search: debouncedSearch,
    type: typeFilter,
    ...(categoryFilter !== "all" ? { category_id: categoryFilter } : {}),
    ...(assignedUserFilter !== "all" ? { assigned_user: assignedUserFilter } : {}),
    status: statusFilter,
  });

  const parties = useMemo(
    () => pickList(data) as PartyRow[],
    [data],
  );

  const [detailId, setDetailId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [duplicateFromId, setDuplicateFromId] = useState<string | null>(null);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [googleSheetOpen, setGoogleSheetOpen] = useState(false);
  const [bulkAssignTarget, setBulkAssignTarget] = useState<string[] | null>(null);

  const handleSearchChange = useCallback((val: string) => {
    setSearch(val);
    setCurrentPage(1);
  }, []);

  const handleTypeChange = useCallback((val: string) => {
    setTypeFilter(val);
    setCurrentPage(1);
  }, []);

  const handleCategoryChange = useCallback((val: string) => {
    setCategoryFilter(val);
    setCurrentPage(1);
  }, []);

  const handleStatusChange = useCallback((val: string) => {
    setStatusFilter(val);
    setCurrentPage(1);
  }, []);

  const handleAssignedUserChange = useCallback((val: string) => {
    setAssignedUserFilter(val);
    setCurrentPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearch("");
    setTypeFilter("all");
    setCategoryFilter("all");
    setAssignedUserFilter("all");
    setStatusFilter("active");
    setCurrentPage(1);
  }, []);

  const showReset =
    search.trim() !== "" ||
    typeFilter !== "all" ||
    categoryFilter !== "all" ||
    assignedUserFilter !== "all" ||
    statusFilter !== "active";

  const searchPanelFilters = useMemo(
    () => [
      {
        id: "type",
        value: typeFilter,
        onChange: handleTypeChange,
        ariaLabel: "Party type",
        label: "Type",
        options: [
          { value: "all", label: "All Types" },
          { value: "customer", label: "Customer" },
          { value: "supplier", label: "Supplier" },
          { value: "both", label: "Both" },
          { value: "leads", label: "Leads" },
          { value: "quotation", label: "Quotation" },
          { value: "visits", label: "Visits" },
        ],
      },
      {
        id: "category",
        value: categoryFilter,
        onChange: handleCategoryChange,
        ariaLabel: "Party category",
        label: "Category",
        options: [
          { value: "all", label: "All Categories" },
          ...categories.map((c) => ({ value: c._id, label: c.name })),
        ],
      },
      {
        id: "assigned_user",
        value: assignedUserFilter,
        onChange: handleAssignedUserChange,
        ariaLabel: "Assigned user",
        label: "Assigned To",
        options: [
          { value: "all", label: "All Users" },
          { value: "unassigned", label: "Unassigned" },
          ...portalUsers
            .filter((u) => u.is_active)
            .map((u) => ({
              value: u._id,
              label: u.department ? `${u.name} (${u.department})` : u.name,
            })),
        ],
      },
      {
        id: "status",
        value: statusFilter,
        onChange: handleStatusChange,
        ariaLabel: "Party status",
        label: "Status",
        options: [
          { value: "all", label: "All Statuses" },
          { value: "active", label: "Active" },
          { value: "inactive", label: "Inactive" },
        ],
      },
    ],
    [
      assignedUserFilter,
      categories,
      categoryFilter,
      handleAssignedUserChange,
      handleCategoryChange,
      handleStatusChange,
      handleTypeChange,
      portalUsers,
      statusFilter,
      typeFilter,
    ],
  );

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const [deleteParty, { isLoading: isDeletingParty }] =
    useDeletePartyMutation();

  const closePartyModal = useCallback(() => {
    setDetailId(null);
    setCreateOpen(false);
    setDuplicateFromId(null);
  }, []);

  const openCreate = useCallback(() => {
    setDetailId(null);
    setDuplicateFromId(null);
    setCreateOpen(true);
  }, []);

  const openDuplicate = useCallback((id: string) => {
    setDetailId(null);
    setDuplicateFromId(id);
    setCreateOpen(true);
  }, []);

  const closeDeleteModal = useCallback(() => setDeleteTarget(null), []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    try {
      await deleteParty(id).unwrap();
      toast.success(mutationSuccessCopy("deleteParty"));
      if (detailId === id) closePartyModal();
      setSelectedIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setDeleteTarget(null);
    } catch (rejected) {
      toast.error(mutationRejectedMessage(rejected));
    }
  }, [closePartyModal, deleteParty, deleteTarget, detailId]);

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState<string[] | null>(null);

  const [bulkDeleteParties, { isLoading: isBulkDeleting }] = useBulkDeletePartiesMutation();

  const selectedCount = useMemo(() => {
    return Object.keys(selectedIds).filter((id) => selectedIds[id]).length;
  }, [selectedIds]);

  const isAllOnPageSelected = useMemo(() => {
    if (parties.length === 0) return false;
    return parties.every((p) => {
      const id = rowKey(p);
      return id && !!selectedIds[id];
    });
  }, [parties, selectedIds]);

  const toggleSelectAllOnPage = useCallback(() => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (isAllOnPageSelected) {
        parties.forEach((p) => {
          const id = rowKey(p);
          if (id) {
            delete next[id];
          }
        });
      } else {
        parties.forEach((p) => {
          const id = rowKey(p);
          if (id) {
            next[id] = true;
          }
        });
      }
      return next;
    });
  }, [isAllOnPageSelected, parties]);

  const closeBulkDeleteModal = useCallback(() => setBulkDeleteTarget(null), []);

  const confirmBulkDelete = useCallback(async () => {
    if (!bulkDeleteTarget || bulkDeleteTarget.length === 0) return;
    try {
      await bulkDeleteParties(bulkDeleteTarget).unwrap();
      toast.success(`Successfully deleted ${bulkDeleteTarget.length} parties`);
      setSelectedIds((prev) => {
        const next = { ...prev };
        bulkDeleteTarget.forEach((id) => {
          delete next[id];
        });
        return next;
      });
      setBulkDeleteTarget(null);
    } catch (rejected) {
      toast.error(mutationRejectedMessage(rejected));
    }
  }, [bulkDeleteParties, bulkDeleteTarget]);

  const totalMatching = useMemo(() => {
    if (data && typeof data === "object" && "total" in data) {
      return Number((data as { total?: unknown }).total) || 0;
    }
    return parties.length;
  }, [data, parties]);

  const totalPages = useMemo(() => {
    if (data && typeof data === "object" && "pages" in data) {
      return Number((data as { pages?: unknown }).pages) || 1;
    }
    return 1;
  }, [data]);

  const startEntry = totalMatching > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0;
  const endEntry = Math.min(currentPage * itemsPerPage, totalMatching);

  if (view === "zones") {
    return <ListZonePartiesPage portalHome={portalHome} />;
  }
  if (view === "categories") {
    return <ListPartyCategoriesPage portalHome={portalHome} />;
  }
  if (view === "category-parties") {
    return <CategoryPartiesPage portalHome={portalHome} />;
  }
  if (view === "zone-parties") {
    return <ZonePartiesPage portalHome={portalHome} />;
  }
  if (view === "countries") {
    return <ListPartyCountriesPage portalHome={portalHome} />;
  }
  if (view === "states") {
    return <ListPartyStatesPage portalHome={portalHome} />;
  }
  if (view === "districts") {
    return <ListPartyDistrictsPage portalHome={portalHome} />;
  }
  if (view === "cities") {
    return <ListPartyCitiesPage portalHome={portalHome} />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <PortalBusyOverlay active={isLoading} message="Loading parties…" />
      <ConfirmDeletePartyModal
        partyId={deleteTarget?.id ?? null}
        partyLabel={deleteTarget?.label ?? ""}
        isDeleting={isDeletingParty}
        onClose={closeDeleteModal}
        onConfirm={confirmDelete}
      />
      <ConfirmBulkDeletePartiesModal
        isOpen={bulkDeleteTarget !== null}
        selectedCount={bulkDeleteTarget?.length ?? 0}
        isDeleting={isBulkDeleting}
        onClose={closeBulkDeleteModal}
        onConfirm={confirmBulkDelete}
      />
      <BulkAssignPartyUsersModal
        isOpen={bulkAssignTarget !== null}
        selectedPartyIds={bulkAssignTarget ?? []}
        onClose={() => setBulkAssignTarget(null)}
        onSuccess={() => setSelectedIds({})}
      />
      <PartyDetailModal
        partyId={createOpen ? null : detailId}
        create={createOpen}
        duplicateFromId={duplicateFromId}
        portalHome={portalHome}
        onClose={closePartyModal}
      />
      <BulkUploadPartiesModal
        open={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        onSuccess={() => refetch()}
      />
      <GoogleSheetPartiesModal
        isOpen={googleSheetOpen}
        onClose={() => setGoogleSheetOpen(false)}
        onSuccess={() => refetch()}
      />

      <div className="relative shrink-0 overflow-hidden rounded-xl border border-blue-500/10 bg-gradient-to-r from-blue-600/5 to-indigo-600/10 px-4 py-2.5 shadow-sm dark:from-blue-500/5 dark:to-indigo-500/5">
        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Parties Directory
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 max-w-xl">
              Manage customers and suppliers for order clearance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className={btnCompactClass}
              title="Reload database table"
            >
              <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href={portalHome} className={btnCompactClass}>
              <LayoutDashboard className="h-3 w-3" />
              Dashboard
            </Link>
            {mayBulkUpload && (
              <button type="button" onClick={() => setBulkUploadOpen(true)} className={btnCompactClass}>
                <Upload className="h-3 w-3" />
                Bulk Upload
              </button>
            )}
            <button
              type="button"
              onClick={() => setGoogleSheetOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
            >
              <TableProperties className="h-3 w-3" />
              Sheet
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
            >
              <Plus className="h-3 w-3" />
              Add Party
            </button>
          </div>
        </div>
      </div>

      <ListEntitySearchPanel
        searchQuery={search}
        onSearchChange={handleSearchChange}
        desktopPlaceholder="Search by name, contact, phone, email, GSTIN..."
        mobilePlaceholder="Search parties…"
        filters={searchPanelFilters}
        compact
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900">
        {isError && (
          <div className="text-center py-16 px-4">
            <span className="text-2xl">⚠️</span>
            <h3 className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Failed to load parties
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Please check your database connection and try again.
            </p>
          </div>
        )}

        {!isLoading && !isError && totalMatching === 0 && (
          <div className="text-center py-16 px-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-950 text-xl text-slate-400">
              👥
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-950 dark:text-slate-100">
              No parties found
            </h3>
            <p className="mt-1.5 text-xs text-slate-500 max-w-xs mx-auto">
              {parties.length === 0
                ? "Get started by adding your first party profile or importing from a template."
                : "No profiles match your active filters. Try adjusting your search query."}
            </p>
            {parties.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 transition"
              >
                ＋ Add Party
              </button>
            )}
          </div>
        )}

        {!isLoading && !isError && totalMatching > 0 && (
          <>
            {selectedCount > 0 && (
              <div className="flex items-center justify-between px-5 py-3.5 bg-blue-500/5 dark:bg-blue-500/10 border-b border-blue-100 dark:border-blue-500/20 text-sm">
                <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
                  <span className="font-semibold">{selectedCount}</span>
                  <span>parties selected</span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds({})}
                    className="text-xs text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200 underline font-medium"
                  >
                    Clear selection
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkAssignTarget(Object.keys(selectedIds).filter((id) => selectedIds[id]))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white dark:bg-blue-500 dark:hover:bg-blue-600 text-xs font-semibold shadow-sm transition active:scale-[0.98] cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Assign Users ({selectedCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkDeleteTarget(Object.keys(selectedIds).filter((id) => selectedIds[id]))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white dark:bg-rose-500 dark:hover:bg-rose-600 text-xs font-semibold shadow-sm transition active:scale-[0.98] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Selected ({selectedCount})</span>
                  </button>
                </div>
              </div>
            )}

            <OrderListPaginationBar
              startEntry={startEntry}
              endEntry={endEntry}
              totalEntries={totalMatching}
              itemsPerPage={itemsPerPage}
              onItemsPerPageChange={(value) => {
                setItemsPerPage(value);
                setCurrentPage(1);
              }}
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50 dark:border-white/5 dark:bg-slate-900/50">
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={isAllOnPageSelected}
                        onChange={toggleSelectAllOnPage}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950 cursor-pointer"
                        aria-label="Select all on page"
                      />
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Party</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Contact</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Phone</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Location</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">Assigned Users</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {parties.map((p) => {
                    const id = rowKey(p);
                    const label = rowLabel(p, id);
                    const name = p.party_name || "—";
                    const type = p.party_type || "customer";
                    const primaryContact = primaryContactDisplay(p);
                    const contact = primaryContact.name;
                    const department = primaryContact.department;
                    const mob = primaryContact.phone;
                    const email = primaryContact.email;
                    const extraContacts =
                      primaryContact.total > 1 ? ` (+${primaryContact.total - 1} more)` : "";
                    const gst = p.gst_no?.trim() || "";
                    const categoryName = p.category_id
                      ? categoryResolver.resolveFromId(String(p.category_id))?.name || ""
                      : "";

                    const cityPart = p.billing_address?.city?.trim() || "";
                    const distPart = p.district?.trim() || p.billing_address?.district?.trim() || "";
                    const statePart = p.state?.trim() || p.billing_address?.state?.trim() || "";
                    const dedupedLoc = [cityPart, distPart, statePart].filter(
                      (v, idx, arr) =>
                        Boolean(v) &&
                        arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
                    );
                    const locationText = dedupedLoc.join(", ") || "—";

                    const active = p.is_active !== false;

                    return (
                      <tr
                        key={id || label}
                        className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors"
                      >
                        <td className="px-4 py-3 align-top">
                          <input
                            type="checkbox"
                            checked={!!(id && selectedIds[id])}
                            onChange={(e) => {
                              if (id) {
                                setSelectedIds((prev) => ({
                                  ...prev,
                                  [id]: e.target.checked,
                                }));
                              }
                            }}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950 cursor-pointer"
                            aria-label={`Select ${name}`}
                          />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex items-start gap-2 min-w-0">
                            <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:bg-blue-500/5 dark:text-blue-400 shrink-0">
                              <Building2 className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-slate-50 break-words">
                                {name}
                              </div>
                              {gst ? (
                                <p className="mt-1 flex items-center gap-1 font-mono text-2xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                                  <span>GSTIN: {gst}</span>
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            {renderPartyTypeBadge(type)}
                            {categoryName ? (
                              <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/15 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-500/20">
                                {categoryName}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderActiveBadge(active)}
                            {p.sra ? (
                              <span
                                className="inline-flex items-center text-2xs text-emerald-700 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full ring-1 ring-inset ring-emerald-600/10 dark:ring-emerald-500/20"
                                title={`Special Rate Approval Enabled${p.sra_from_date || p.sra_to_date ? ` (${formatDateShort(p.sra_from_date)} - ${formatDateShort(p.sra_to_date)})` : ""}`}
                              >
                                SRA{p.sra_from_date || p.sra_to_date ? ` (${formatDateShort(p.sra_from_date)} - ${formatDateShort(p.sra_to_date)})` : ""}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-400 min-w-0">
                            <User className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                            <span className="break-words" title={contact}>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {contact}
                                {extraContacts ? (
                                  <span className="font-normal text-slate-500">{extraContacts}</span>
                                ) : null}
                              </span>
                              {department ? (
                                <span className="ml-1.5 inline-flex rounded-full bg-slate-100 px-1.5 py-0.5 text-2xs font-semibold text-slate-600 dark:bg-white/5 dark:text-slate-400">
                                  {department}
                                </span>
                              ) : null}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="font-medium text-slate-800 dark:text-slate-200">{mob}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-slate-600 dark:text-slate-400">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate font-mono text-slate-800 dark:text-slate-200" title={email}>
                              {email}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-slate-600 dark:text-slate-400">
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="truncate font-medium text-slate-800 dark:text-slate-200" title={locationText}>
                                {locationText}
                              </span>
                            </div>
                            {Array.isArray(p.shipping_addresses) && p.shipping_addresses.length > 0 && (
                              <span className="text-3xs text-blue-600 dark:text-blue-400 font-semibold pl-5">
                                {p.shipping_addresses.length} delivery location{p.shipping_addresses.length > 1 ? "s" : ""}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          {(() => {
                            const assigned = Array.isArray(p.assigned_users) ? p.assigned_users : [];
                            if (assigned.length === 0) {
                              return <span className="text-slate-400 dark:text-slate-500">—</span>;
                            }
                            const resolvedNames = assigned.map((item) => {
                              if (typeof item === "string") return userNameById.get(item) || item;
                              const uid = String(item?._id ?? item?.id ?? "");
                              return item?.name || userNameById.get(uid) || uid;
                            });
                            const visible = resolvedNames.slice(0, 2);
                            const remaining = resolvedNames.length - visible.length;
                            return (
                              <div
                                className="flex flex-wrap items-center gap-1 max-w-[180px]"
                                title={resolvedNames.join(", ")}
                              >
                                {visible.map((uname, idx) => (
                                  <span
                                    key={`${uname}-${idx}`}
                                    className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-inset ring-blue-600/15 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/20 truncate max-w-[130px]"
                                  >
                                    {uname}
                                  </span>
                                ))}
                                {remaining > 0 ? (
                                  <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                                    +{remaining}
                                  </span>
                                ) : null}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3 align-top whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={id ? `${portalHome}/parties/${id}` : "#"}
                              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-1 text-blue-600 hover:bg-blue-50/50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-blue-500/10 text-xs font-semibold transition shadow-sm"
                            >
                              <span>View</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                            <button
                              type="button"
                              className="inline-flex items-center justify-center rounded border border-slate-200 p-1 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-white/10 dark:text-slate-300 dark:hover:bg-blue-950/30 dark:hover:text-blue-300 transition cursor-pointer disabled:opacity-50"
                              onClick={() => id && openDuplicate(id)}
                              disabled={!id}
                              title="Duplicate party"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              className="inline-flex items-center justify-center rounded border border-slate-200 hover:border-rose-300 p-1 text-rose-600 hover:bg-rose-50 dark:border-white/10 dark:text-rose-400 dark:hover:bg-rose-950/30 transition cursor-pointer disabled:opacity-50"
                              onClick={() => id && setDeleteTarget({ id, label })}
                              disabled={!id || isDeletingParty}
                              title="Delete party"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <OrderListBottomTabStrip
        tabs={PARTY_TYPE_TABS}
        activeTab={typeFilter}
        onTabChange={handleTypeChange}
        filteredCount={totalMatching}
        isFetching={isFetching}
        searchQuery={search}
        onClearSearch={() => handleSearchChange("")}
        priorityFilter={statusFilter}
        onPriorityFilterChange={handleStatusChange}
        filterLabel="Status"
        filterOptions={STATUS_FILTER_OPTIONS}
        showReset={showReset}
        onReset={handleResetFilters}
        compact
      />
    </div>
  );
}
