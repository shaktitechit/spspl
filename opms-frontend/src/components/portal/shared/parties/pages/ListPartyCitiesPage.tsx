"use client";

import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";
import { useCallback, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { mutationRejectedMessage } from "@/lib/mutationMessages";
import { canBulkManagePartyGeo } from "@/lib/permissions";
import { useAppSelector } from "@/store/hooks";
import {
  type PartyCityRecord,
  type GeoBulkDeleteResult,
  useListPartyCitiesQuery,
  useListPartyCountriesQuery,
  useListPartyStatesQuery,
  useListPartyDistrictsQuery,
  useDeletePartyCityMutation,
  useBulkDeletePartyCitiesMutation,
} from "@/store/api";
import { PortalBusyOverlay } from "@/components/portal/shared/shell/PortalBusyOverlay";
import { ListEntitySearchPanel } from "@/components/portal/shared/orders/list/ListEntitySearchPanel";
import { OrderListPaginationBar } from "@/components/portal/shared/orders/list/OrderListPaginationBar";
import { RefreshCw, Plus, Edit, Trash2, Building2, Upload } from "lucide-react";
import PartyCityDetailModal from "../modals/PartyCityDetailModal";
import { BulkUploadPartyGeoModal } from "../modals/BulkUploadPartyGeoModal";
import { ConfirmBulkDeletePartyGeoModal } from "../modals/ConfirmBulkDeletePartyGeoModal";
import { useTableSelection } from "../components/useTableSelection";

export type ListPartyCitiesPageProps = {
  portalHome?: string;
};

function districtLabel(row: PartyCityRecord): string {
  const d = row.district;
  if (d && typeof d === "object" && "name" in d) return String(d.name);
  return "—";
}

function stateLabel(row: PartyCityRecord): string {
  const s = row.state;
  if (s && typeof s === "object" && "name" in s) return String(s.name);
  return "—";
}

function countryLabelFromCity(row: PartyCityRecord): string {
  const s = row.state;
  if (
    s &&
    typeof s === "object" &&
    s.country &&
    typeof s.country === "object" &&
    "name" in s.country
  ) {
    return String(s.country.name);
  }
  return "—";
}

export default function ListPartyCitiesPage({
  portalHome: _portalHome = "/admin",
}: ListPartyCitiesPageProps) {
  const user = useAppSelector((s) => s.auth.user);
  const mayBulkManage = canBulkManagePartyGeo(user);

  const { data: countriesData } = useListPartyCountriesQuery({ limit: 1000 });
  const countries = useMemo(
    () => (Array.isArray(countriesData?.data) ? countriesData.data : []),
    [countriesData],
  );

  const [countryFilter, setCountryFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  const { data: statesData } = useListPartyStatesQuery(
    countryFilter !== "all" ? { limit: 1000, country_id: countryFilter } : { limit: 1000 },
  );
  const states = useMemo(
    () => (Array.isArray(statesData?.data) ? statesData.data : []),
    [statesData],
  );

  const { data: districtsData } = useListPartyDistrictsQuery(
    stateFilter !== "all"
      ? { limit: 1000, state_id: stateFilter }
      : countryFilter !== "all"
        ? { limit: 1000, country_id: countryFilter }
        : { limit: 1000 },
  );
  const districts = useMemo(
    () => (Array.isArray(districtsData?.data) ? districtsData.data : []),
    [districtsData],
  );

  const listParams = useMemo(
    () => ({
      limit: 5000,
      ...(unassignedOnly
        ? { unassigned_district: "true" }
        : districtFilter !== "all"
          ? { district_id: districtFilter }
          : {}),
      ...(stateFilter !== "all"
        ? { state_id: stateFilter }
        : countryFilter !== "all"
          ? { country_id: countryFilter }
          : {}),
    }),
    [countryFilter, stateFilter, districtFilter, unassignedOnly],
  );

  const { data, isLoading, isFetching, isError, refetch } = useListPartyCitiesQuery(listParams);
  const rows = useMemo(
    () => (Array.isArray(data?.data) ? (data.data as PartyCityRecord[]) : []),
    [data],
  );

  const [deleteCity] = useDeletePartyCityMutation();
  const [bulkDeleteCities, { isLoading: isBulkDeleting }] = useBulkDeletePartyCitiesMutation();

  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [editTarget, setEditTarget] = useState<PartyCityRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PartyCityRecord | null>(null);

  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteResult, setBulkDeleteResult] = useState<GeoBulkDeleteResult | null>(null);
  const selection = useTableSelection();

  const handleSearchChange = useCallback((val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (!q) return true;
      return [r.name, districtLabel(r), stateLabel(r), countryLabelFromCity(r), r.description]
        .map((v) => String(v || "").toLowerCase())
        .some((v) => v.includes(q));
    });
  }, [rows, searchQuery]);

  const paged = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filtered.slice(start, start + itemsPerPage);
  }, [filtered, currentPage, itemsPerPage]);

  const pageIds = useMemo(() => paged.map((r) => r._id), [paged]);
  const filteredIds = useMemo(() => filtered.map((r) => r._id), [filtered]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
  const startEntry = filtered.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0;
  const endEntry = Math.min(currentPage * itemsPerPage, filtered.length);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCity(deleteTarget._id).unwrap();
      selection.pruneIds([deleteTarget._id]);
      toast.success("City / Town deleted");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selection.selectedIds.length === 0) return;
    try {
      const res = await bulkDeleteCities(selection.selectedIds).unwrap();
      selection.pruneIds([...res.deletedIds, ...res.notFoundIds]);
      if (res.blockedCount === 0) {
        toast.success(
          `Deleted ${res.deletedCount} ${res.deletedCount === 1 ? "city / town" : "cities / towns"}`,
        );
        setBulkDeleteOpen(false);
        setBulkDeleteResult(null);
      } else {
        setBulkDeleteResult(res);
        if (res.deletedCount > 0) {
          toast.success(
            `Deleted ${res.deletedCount} ${res.deletedCount === 1 ? "city / town" : "cities / towns"}; ${res.blockedCount} skipped (in use)`,
          );
        } else {
          toast.error("Selected cities / towns could not be deleted because they are in use.");
        }
      }
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <PortalBusyOverlay active={isLoading} message="Loading cities & towns…" />

      <div className="relative shrink-0 overflow-hidden rounded-xl border border-blue-500/10 bg-gradient-to-r from-blue-600/5 to-indigo-600/10 px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Party Cities / Towns
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Cities and towns linked to districts, states, and countries.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center gap-1 rounded-lg border bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 cursor-pointer"
            >
              <RefreshCw className={`size-3 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {mayBulkManage && (
              <button
                type="button"
                onClick={() => setBulkUploadOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-white/5 cursor-pointer"
              >
                <Upload className="size-3" />
                Bulk Upload
              </button>
            )}
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="size-3" />
              Add City / Town
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={countryFilter}
          onChange={(e) => {
            setCountryFilter(e.target.value);
            setStateFilter("all");
            setDistrictFilter("all");
            setCurrentPage(1);
            selection.clearSelection();
          }}
          className="rounded-lg border px-2 py-1 text-xs dark:border-white/10 dark:bg-slate-900"
        >
          <option value="all">All countries</option>
          {countries.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setDistrictFilter("all");
            setCurrentPage(1);
            selection.clearSelection();
          }}
          className="rounded-lg border px-2 py-1 text-xs dark:border-white/10 dark:bg-slate-900"
        >
          <option value="all">All states</option>
          {states.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={districtFilter}
          onChange={(e) => {
            setDistrictFilter(e.target.value);
            setUnassignedOnly(false);
            setCurrentPage(1);
            selection.clearSelection();
          }}
          disabled={unassignedOnly}
          className="rounded-lg border px-2 py-1 text-xs dark:border-white/10 dark:bg-slate-900 disabled:opacity-50"
        >
          <option value="all">All districts</option>
          {districts.map((d) => (
            <option key={d._id} value={d._id}>
              {d.name}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={unassignedOnly}
            onChange={(e) => {
              setUnassignedOnly(e.target.checked);
              if (e.target.checked) setDistrictFilter("all");
              setCurrentPage(1);
              selection.clearSelection();
            }}
            className="h-3.5 w-3.5 rounded"
          />
          Unassigned district only
        </label>
      </div>

      <ListEntitySearchPanel
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        desktopPlaceholder="Search cities / towns, districts, states…"
        mobilePlaceholder="Search…"
        compact
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-white shadow-sm dark:border-white/10 dark:bg-slate-900">
        {isError && (
          <div className="py-16 text-center text-xs text-slate-500">
            Failed to load cities / towns.
          </div>
        )}
        {!isLoading && !isError && filtered.length === 0 && (
          <div className="py-16 text-center">
            <Building2 className="mx-auto size-10 text-slate-400" />
            <p className="mt-2 text-xs text-slate-500">No cities or towns found.</p>
          </div>
        )}
        {!isLoading && !isError && filtered.length > 0 && (
          <>
            {mayBulkManage && selection.selectedCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-500/5 px-4 py-2.5 text-xs dark:border-blue-500/20 dark:bg-blue-500/10">
                <div className="flex flex-wrap items-center gap-2 text-blue-700 dark:text-blue-300">
                  <span className="font-semibold">{selection.selectedCount}</span>
                  <span>
                    {selection.selectedCount === 1 ? "city / town" : "cities / towns"} selected
                  </span>
                  {filtered.length > selection.selectedCount && (
                    <>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <button
                        type="button"
                        onClick={() => selection.selectMany(filteredIds)}
                        className="font-medium text-blue-600 underline hover:text-blue-800 dark:text-blue-400 cursor-pointer"
                      >
                        Select all {filtered.length} matching
                      </button>
                    </>
                  )}
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={selection.clearSelection}
                    className="font-medium text-blue-600 underline hover:text-blue-800 dark:text-blue-400 cursor-pointer"
                  >
                    Clear selection
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBulkDeleteResult(null);
                    setBulkDeleteOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                  Delete Selected ({selection.selectedCount})
                </button>
              </div>
            )}

            <OrderListPaginationBar
              startEntry={startEntry}
              endEntry={endEntry}
              totalEntries={filtered.length}
              itemsPerPage={itemsPerPage}
              onItemsPerPageChange={(v) => {
                setItemsPerPage(v);
                setCurrentPage(1);
              }}
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-slate-50/50 dark:border-white/5 dark:bg-slate-900/50">
                    {mayBulkManage && (
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all cities/towns on page"
                          checked={selection.isAllSelected(pageIds)}
                          ref={(el) => {
                            if (el) el.indeterminate = selection.isSomeSelected(pageIds);
                          }}
                          onChange={() => selection.toggleMany(pageIds)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase">
                      City / Town
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase">Type</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase">District</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase">State</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase">Country</th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-white/5">
                  {paged.map((row) => (
                    <tr key={row._id} className="hover:bg-slate-50/50 dark:hover:bg-white/5">
                      {mayBulkManage && (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${row.name}`}
                            checked={selection.isSelected(row._id)}
                            onChange={() => selection.toggleOne(row._id)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 font-semibold">{row.name}</td>
                      <td className="px-4 py-3 capitalize text-slate-500">
                        {row.locality_type || "city"}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {districtLabel(row) === "—" ? (
                          <span className="text-amber-600 dark:text-amber-400">Unassigned</span>
                        ) : (
                          districtLabel(row)
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{stateLabel(row)}</td>
                      <td className="px-4 py-3 text-slate-500">{countryLabelFromCity(row)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditTarget(row)}
                            className="rounded border p-1 dark:border-white/10 cursor-pointer"
                          >
                            <Edit className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(row)}
                            className="rounded border p-1 text-rose-600 dark:border-white/10 cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {(createOpen || editTarget) && (
        <PartyCityDetailModal
          cityId={editTarget?._id ?? null}
          create={createOpen}
          defaultCountryId={countryFilter !== "all" ? countryFilter : ""}
          defaultStateId={stateFilter !== "all" ? stateFilter : ""}
          defaultDistrictId={districtFilter !== "all" ? districtFilter : ""}
          onClose={() => {
            setCreateOpen(false);
            setEditTarget(null);
          }}
          onSuccess={() => refetch()}
        />
      )}

      <BulkUploadPartyGeoModal
        entity="city"
        open={bulkUploadOpen}
        defaultCountryId={countryFilter !== "all" ? countryFilter : ""}
        defaultStateId={stateFilter !== "all" ? stateFilter : ""}
        defaultDistrictId={districtFilter !== "all" ? districtFilter : ""}
        onClose={() => setBulkUploadOpen(false)}
        onSuccess={() => refetch()}
      />

      <ConfirmBulkDeletePartyGeoModal
        isOpen={bulkDeleteOpen}
        entityLabelPlural="cities / towns"
        dependencyNote="Any assigned parties will have their city/town link cleared while preserving their address text."
        selectedCount={selection.selectedCount}
        isDeleting={isBulkDeleting}
        result={bulkDeleteResult}
        onClose={() => {
          setBulkDeleteOpen(false);
          setBulkDeleteResult(null);
        }}
        onConfirm={() => void handleBulkDeleteConfirm()}
      />

      {deleteTarget && (
        <LargeModalPortal>
          <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="max-w-md rounded-xl border bg-white p-6 dark:border-white/10 dark:bg-slate-900">
              <h3 className="text-sm font-bold">Delete city / town?</h3>
              <p className="mt-2 text-xs text-slate-500">
                Remove <strong>{deleteTarget.name}</strong>? Any assigned parties will have their
                city/town link cleared while preserving their address text.
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-lg border px-4 py-2 text-xs dark:border-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs text-white cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </LargeModalPortal>
      )}
    </div>
  );
}
