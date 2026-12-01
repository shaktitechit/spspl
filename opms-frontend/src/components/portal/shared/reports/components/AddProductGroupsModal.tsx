"use client";

import React, { useState, useMemo, useEffect } from "react";
import { Search, Layers, Plus, X, Check, Loader2 } from "lucide-react";
import {
  useGetEligiblePartyProductGroupsQuery,
  useAddPartyProjectionProductGroupsMutation,
  useGetEligibleRepProductGroupsQuery,
  useAddRepProjectionProductGroupsMutation,
} from "@/store/api";

interface AddProductGroupsModalProps {
  isOpen: boolean;
  scope: "party" | "rep";
  financialYear: string;
  onClose: () => void;
}

function AddProductGroupsModalContent({
  scope,
  financialYear,
  onClose,
}: Omit<AddProductGroupsModalProps, "isOpen">) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const isPartyScope = scope === "party";

  const partyQuery = useGetEligiblePartyProductGroupsQuery(
    { financialYear },
    { skip: !isPartyScope },
  );
  const repQuery = useGetEligibleRepProductGroupsQuery(
    { financialYear },
    { skip: isPartyScope },
  );

  const [addPartyPgs, { isLoading: isAddingPartyPgs }] =
    useAddPartyProjectionProductGroupsMutation();
  const [addRepPgs, { isLoading: isAddingRepPgs }] =
    useAddRepProjectionProductGroupsMutation();

  const data = isPartyScope ? partyQuery.data : repQuery.data;
  const isFetching = isPartyScope ? partyQuery.isFetching : repQuery.isFetching;
  const isSubmitting = isPartyScope ? isAddingPartyPgs : isAddingRepPgs;

  const productGroups = useMemo(() => data?.productGroups || [], [data]);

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

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return productGroups;
    return productGroups.filter(
      (pg) =>
        pg.name.toLowerCase().includes(q) ||
        (pg.description || "").toLowerCase().includes(q),
    );
  }, [productGroups, search]);

  const selectableFilteredGroups = useMemo(
    () => filteredGroups.filter((pg) => !pg.isAdded),
    [filteredGroups],
  );

  const toggleGroup = (id: string) => {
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
      selectableFilteredGroups.forEach((pg) => next.add(pg.id));
      return next;
    });
  };

  const handleSubmit = async () => {
    if (selectedIds.size === 0) return;
    try {
      const payload = {
        financialYear,
        productGroupIds: Array.from(selectedIds),
      };
      if (isPartyScope) {
        await addPartyPgs(payload).unwrap();
      } else {
        await addRepPgs(payload).unwrap();
      }
      onClose();
    } catch {
      // mutationToastMiddleware surfaces API error toast
    }
  };

  const addedCount = productGroups.filter((pg) => pg.isAdded).length;
  const scopeLabel = isPartyScope
    ? "Party Projections & Party Performance"
    : "Sales Rep Projections & Sales Rep Performance";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border bg-surface-muted/40 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Layers className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Add Product Group Columns
                </h2>
                <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                  FY {financialYear}
                </span>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Selected product groups will appear as columns in {scopeLabel}{" "}
                for FY {financialYear}.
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

        {/* Search + Select Visible */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted" />
            <input
              type="text"
              autoFocus
              placeholder="Search product groups by name or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-surface-muted/60 pl-8 pr-3 text-xs text-slate-900 placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-1 focus:ring-primary dark:text-slate-100"
            />
          </div>

          {selectableFilteredGroups.length > 0 && (
            <button
              type="button"
              onClick={handleSelectAllVisible}
              className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-slate-700 transition hover:bg-surface-muted dark:text-slate-300"
            >
              Select Visible ({selectableFilteredGroups.length})
            </button>
          )}
        </div>

        {/* Product Groups List */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {isFetching ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span>Loading product groups...</span>
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-muted">
              <Layers className="size-7 opacity-40" />
              <span>No product groups match your search.</span>
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-lg border border-border">
              {filteredGroups.map((pg) => {
                const isSelected = selectedIds.has(pg.id);
                return (
                  <label
                    key={pg.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                      pg.isAdded
                        ? "bg-surface-muted/40 opacity-70 cursor-not-allowed"
                        : isSelected
                          ? "bg-primary/5 cursor-pointer"
                          : "hover:bg-surface-muted/50 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        disabled={pg.isAdded || isSubmitting}
                        checked={pg.isAdded || isSelected}
                        onChange={() => toggleGroup(pg.id)}
                        className="size-4 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {pg.name}
                        </div>
                        {pg.description && (
                          <div className="truncate text-[11px] text-muted">
                            {pg.description}
                          </div>
                        )}
                      </div>
                    </div>

                    {pg.isAdded ? (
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
                    {selectedIds.size === 1 ? "Group" : "Groups"}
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

export function AddProductGroupsModal(props: AddProductGroupsModalProps) {
  if (!props.isOpen) return null;
  return (
    <AddProductGroupsModalContent
      scope={props.scope}
      financialYear={props.financialYear}
      onClose={props.onClose}
    />
  );
}
