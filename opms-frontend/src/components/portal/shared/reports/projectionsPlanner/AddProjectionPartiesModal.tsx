"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  Building2,
  Plus,
  X,
  Check,
  Loader2,
  MapPin,
} from "lucide-react";
import {
  useGetEligibleProjectionPartiesQuery,
  useAddPartyProjectionPartiesMutation,
} from "@/store/api";

interface AddProjectionPartiesModalProps {
  isOpen: boolean;
  financialYear: string;
  onClose: () => void;
}

function AddProjectionPartiesModalContent({
  financialYear,
  onClose,
}: Omit<AddProjectionPartiesModalProps, "isOpen">) {
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const { data, isFetching } = useGetEligibleProjectionPartiesQuery({
    financialYear,
  });
  const [addParties, { isLoading: isSubmitting }] =
    useAddPartyProjectionPartiesMutation();

  const parties = useMemo(() => data?.parties || [], [data]);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSubmitting, onClose]);

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    parties.forEach((p) => {
      const city = (p.city || "").trim();
      if (city && city !== "-") {
        counts.set(city, (counts.get(city) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 12);
  }, [parties]);

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parties.filter((p) => {
      if (cityFilter !== "all" && (p.city || "").trim() !== cityFilter) {
        return false;
      }
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchCity = (p.city || "").toLowerCase().includes(q);
        const matchState = (p.state || "").toLowerCase().includes(q);
        const matchType = (p.partyType || "").toLowerCase().includes(q);
        const matchGst = (p.gstNo || "").toLowerCase().includes(q);
        if (
          !matchName &&
          !matchCity &&
          !matchState &&
          !matchType &&
          !matchGst
        ) {
          return false;
        }
      }
      return true;
    });
  }, [parties, search, cityFilter]);

  const selectableFilteredParties = useMemo(
    () => filteredParties.filter((p) => !p.isAdded),
    [filteredParties],
  );

  const toggleParty = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      selectableFilteredParties.forEach((p) => next.add(p.id));
      return next;
    });
  };

  const handleSubmit = async () => {
    if (selectedIds.size === 0) return;
    try {
      await addParties({
        financialYear,
        partyIds: Array.from(selectedIds),
      }).unwrap();
      onClose();
    } catch {
      // mutationToastMiddleware surfaces API error toast
    }
  };

  const addedCount = parties.filter((p) => p.isAdded).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border bg-surface-muted/40 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Add Parties to Party Projections
                </h2>
                <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                  FY {financialYear}
                </span>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Selected parties will appear in both Party Projections and Party
                Performance for FY {financialYear}.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted transition hover:bg-surface-muted hover:text-slate-900 dark:hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Search + City Filters */}
        <div className="flex flex-col gap-2.5 border-b border-border px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted" />
              <input
                type="text"
                autoFocus
                placeholder="Search parties by name, city, state, or GST..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface-muted/60 pl-8 pr-3 text-xs text-slate-900 placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-1 focus:ring-primary dark:text-slate-100"
              />
            </div>

            {selectableFilteredParties.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-slate-700 transition hover:bg-surface-muted dark:text-slate-300"
              >
                Select Visible ({selectableFilteredParties.length})
              </button>
            )}
          </div>

          {/* City filter pills */}
          {cities.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCityFilter("all")}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  cityFilter === "all"
                    ? "bg-primary text-white"
                    : "bg-surface-muted text-muted hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                All Cities ({parties.length})
              </button>
              {cities.map(([city, count]) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => setCityFilter(city)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                    cityFilter === city
                      ? "bg-primary text-white"
                      : "bg-surface-muted text-muted hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  {city} ({count})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Parties List */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {isFetching ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span>Loading parties...</span>
            </div>
          ) : filteredParties.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-muted">
              <Building2 className="size-7 opacity-40" />
              <span>No parties match your filter.</span>
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-lg border border-border">
              {filteredParties.map((party) => {
                const isSelected = selectedIds.has(party.id);
                const location = [party.city, party.state]
                  .filter((v) => v && v !== "-")
                  .join(", ");
                return (
                  <label
                    key={party.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                      party.isAdded
                        ? "bg-surface-muted/40 opacity-70 cursor-not-allowed"
                        : isSelected
                          ? "bg-primary/5 cursor-pointer"
                          : "hover:bg-surface-muted/50 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        disabled={party.isAdded || isSubmitting}
                        checked={party.isAdded || isSelected}
                        onChange={() => toggleParty(party.id)}
                        className="size-4 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {party.name}
                          </span>
                          {party.partyType && (
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-600 dark:text-slate-300 shrink-0">
                              {party.partyType}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-muted">
                          {location && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="size-2.5 shrink-0" />
                              {location}
                            </span>
                          )}
                          {party.gstNo && (
                            <span className="truncate font-mono text-[10px] opacity-80">
                              GST: {party.gstNo}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {party.isAdded ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                        <Check className="size-3" />
                        Already Added
                      </span>
                    ) : isSelected ? (
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary shrink-0">
                        Selected
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-muted/40 px-5 py-3">
          <div className="flex items-center gap-3 text-xs text-muted">
            <span>
              <strong className="text-slate-900 dark:text-slate-100">
                {selectedIds.size}
              </strong>{" "}
              to add
            </span>
            <span>•</span>
            <span>
              {addedCount} already in FY {financialYear}
            </span>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-primary underline hover:opacity-80"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-8 rounded-lg border border-border bg-card px-3 text-xs font-medium text-slate-700 transition hover:bg-surface-muted dark:text-slate-300 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmitting || selectedIds.size === 0}
              onClick={handleSubmit}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Adding...</span>
                </>
              ) : (
                <>
                  <Plus className="size-3.5" />
                  <span>
                    Add {selectedIds.size > 0 ? `${selectedIds.size} ` : ""}
                    {selectedIds.size === 1 ? "Party" : "Parties"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AddProjectionPartiesModal(
  props: AddProjectionPartiesModalProps,
) {
  if (!props.isOpen) return null;
  return (
    <AddProjectionPartiesModalContent
      financialYear={props.financialYear}
      onClose={props.onClose}
    />
  );
}
