"use client";

import React, { useMemo } from "react";
import {
  Edit3,
  Check,
  X,
  Loader2,
  Trash2,
  Building2,
  Plus,
} from "lucide-react";
import type {
  ProductGroupColumn,
  ProjectionMode,
  GridDensity,
  CellMetric,
} from "../types/projectionsAchievements.types";
import type {
  Party3DProjectionMatrix,
  SelectedPlannerCellInfo,
} from "../types/projectionsPlanner.types";
import { ProjectionsPlannerCell } from "./ProjectionsPlannerCell";

interface ProjectionsPlannerTableProps {
  matrices: Party3DProjectionMatrix[];
  productGroups: readonly ProductGroupColumn[];
  projectionMode: ProjectionMode;
  density: GridDensity;
  editingPartyId: string | null;
  draftValues: Record<string, Record<string, number>>;
  dirtyCellKeys: Set<string>;
  isSavingBlock: boolean;
  removingPartyId?: string | null;
  removingPgId?: string | null;
  financialYear?: string;
  hasActiveFilters?: boolean;
  selectedCell: SelectedPlannerCellInfo | null;
  onSelectCell: (info: SelectedPlannerCellInfo) => void;
  onStartEditBlock: (partyMat: Party3DProjectionMatrix) => void;
  onDraftCellChange: (monthKey: string, productGroupId: string, newAmount: number) => void;
  onSaveBlock: () => void;
  onCancelEditBlock: () => void;
  onRemoveParty?: (partyMat: Party3DProjectionMatrix) => void;
  onRemoveProductGroup?: (pg: ProductGroupColumn) => void;
  onOpenAddParties?: () => void;
  onOpenAddProductGroups?: () => void;
}

export function ProjectionsPlannerTable({
  matrices,
  productGroups,
  projectionMode,
  density,
  editingPartyId,
  draftValues,
  dirtyCellKeys,
  isSavingBlock,
  removingPartyId = null,
  removingPgId = null,
  financialYear,
  hasActiveFilters = false,
  selectedCell,
  onSelectCell,
  onStartEditBlock,
  onDraftCellChange,
  onSaveBlock,
  onCancelEditBlock,
  onRemoveParty,
  onRemoveProductGroup,
  onOpenAddParties,
  onOpenAddProductGroups,
}: ProjectionsPlannerTableProps) {
  const isCompact = density === "compact";

  // Overlay active block draft onto saved matrices for accurate live totals
  const effectiveMatrices = useMemo(() => {
    if (!editingPartyId) return matrices;

    return matrices.map((mat) => {
      if (mat.partyId !== editingPartyId) return mat;

      const pgDeltas: Record<string, number> = {};
      let annualDelta = 0;

      const updatedMonths = mat.months.map((mRow) => {
        const monthDraft = draftValues[mRow.monthKey];
        if (!monthDraft) return mRow;

        let monthDelta = 0;
        const updatedPgs: Record<string, CellMetric> = { ...mRow.productGroups };

        Object.entries(monthDraft).forEach(([pgId, draftAmount]) => {
          const existing = mRow.productGroups[pgId] || { quantity: 0, value: 0 };
          const savedAmount =
            projectionMode === "value" ? existing.value : existing.quantity;
          const delta = draftAmount - savedAmount;
          monthDelta += delta;
          pgDeltas[pgId] = (pgDeltas[pgId] || 0) + delta;

          updatedPgs[pgId] =
            projectionMode === "value"
              ? { ...existing, value: draftAmount }
              : { ...existing, quantity: draftAmount };
        });

        annualDelta += monthDelta;

        return {
          ...mRow,
          productGroups: updatedPgs,
          totalQuantity:
            projectionMode === "quantity"
              ? mRow.totalQuantity + monthDelta
              : mRow.totalQuantity,
          totalValue:
            projectionMode === "value"
              ? mRow.totalValue + monthDelta
              : mRow.totalValue,
        };
      });

      const updatedAnnualPgs: Record<string, CellMetric> = {
        ...mat.annualTotal.productGroups,
      };
      Object.entries(pgDeltas).forEach(([pgId, delta]) => {
        const existing = updatedAnnualPgs[pgId] || { quantity: 0, value: 0 };
        updatedAnnualPgs[pgId] =
          projectionMode === "value"
            ? { ...existing, value: existing.value + delta }
            : { ...existing, quantity: existing.quantity + delta };
      });

      return {
        ...mat,
        months: updatedMonths,
        annualTotal: {
          ...mat.annualTotal,
          productGroups: updatedAnnualPgs,
          totalQuantity:
            projectionMode === "quantity"
              ? mat.annualTotal.totalQuantity + annualDelta
              : mat.annualTotal.totalQuantity,
          totalValue:
            projectionMode === "value"
              ? mat.annualTotal.totalValue + annualDelta
              : mat.annualTotal.totalValue,
        },
      };
    });
  }, [matrices, editingPartyId, draftValues, projectionMode]);

  // Compute Grand Totals across all parties for each Product Group and Month
  const grandTotal = useMemo(() => {
    const pgGrand: Record<string, CellMetric> = {};
    let totalQty = 0;
    let totalVal = 0;

    productGroups.forEach((pg) => {
      pgGrand[pg.id] = { quantity: 0, value: 0 };
    });

    effectiveMatrices.forEach((mat) => {
      productGroups.forEach((pg) => {
        const met = mat.annualTotal.productGroups[pg.id];
        if (met) {
          pgGrand[pg.id].quantity += met.quantity;
          pgGrand[pg.id].value += met.value;
        }
      });
      totalQty += mat.annualTotal.totalQuantity;
      totalVal += mat.annualTotal.totalValue;
    });

    return {
      productGroups: pgGrand,
      totalQuantity: totalQty,
      totalValue: totalVal,
    };
  }, [effectiveMatrices, productGroups]);

  // Width classes (aligned with SheetTable for full Product Group names)
  const colPartyWidth = "w-[220px] min-w-[220px] max-w-[220px]";
  const colCityWidth = "w-[110px] min-w-[110px] max-w-[110px]";
  const colMonthWidth = "w-[120px] min-w-[120px] max-w-[120px]";
  const colPgWidth = isCompact
    ? "w-[155px] min-w-[155px]"
    : "w-[175px] min-w-[175px]";
  const colTotalWidth = isCompact
    ? "w-[130px] min-w-[130px]"
    : "w-[150px] min-w-[150px]";

  const isCellSelected = (
    partyId: string,
    monthKey: string,
    productGroupId: string,
  ) => {
    return (
      selectedCell?.partyId === partyId &&
      selectedCell?.monthKey === monthKey &&
      selectedCell?.productGroupId === productGroupId
    );
  };

  return (
    <div className="relative overflow-x-auto overflow-y-auto border-x border-border bg-card max-h-[calc(100vh-14rem)] shadow-inner">
      <table className="w-max min-w-full border-collapse text-left text-xs">
        {/* Table Sticky Headers */}
        <thead className="sticky top-0 z-30 select-none bg-slate-100/95 font-semibold text-slate-800 shadow-xs backdrop-blur-xs dark:bg-slate-900/95 dark:text-slate-200">
          {/* Header Row 1: Section Grouping Banners */}
          <tr className="border-b border-border/80 text-[11px] uppercase tracking-wider text-muted">
            <th
              colSpan={3}
              className="sticky left-0 z-40 border-r border-border bg-slate-200/90 px-3 py-1.5 text-center dark:bg-slate-800/90"
            >
              Account &amp; Month (Block-Wise Edit)
            </th>
            <th
              colSpan={Math.max(1, productGroups.length)}
              className="border-r border-border bg-purple-100/70 dark:bg-purple-950/40 px-3 py-1.5 text-center text-purple-800 dark:text-purple-200"
            >
              <div className="flex items-center justify-center gap-2">
                <span>
                  Product Groups Projection Columns (
                  {projectionMode === "value" ? "Value in ₹" : "Quantity"})
                </span>
                {onOpenAddProductGroups && (
                  <button
                    type="button"
                    disabled={Boolean(editingPartyId) || isSavingBlock}
                    onClick={onOpenAddProductGroups}
                    className="inline-flex items-center gap-1 rounded bg-purple-600/15 hover:bg-purple-600 hover:text-white px-1.5 py-0.5 text-[10px] font-bold text-purple-800 dark:text-purple-200 transition disabled:opacity-50"
                    title="Add product group columns horizontally"
                  >
                    <Plus className="size-3" />
                    <span>Add PG</span>
                  </button>
                )}
                {editingPartyId && (
                  <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase tracking-wider">
                    Editing 1 Block
                  </span>
                )}
              </div>
            </th>
            <th
              colSpan={1}
              className="bg-emerald-100/70 dark:bg-emerald-950/40 px-3 py-1.5 text-center text-emerald-800 dark:text-emerald-200"
            >
              Monthly Total
            </th>
          </tr>

          {/* Header Row 2: Detailed Column Titles */}
          <tr className="border-b-2 border-border text-2xs">
            {/* Frozen Col 1: Party Name */}
            <th
              scope="col"
              className={`sticky left-0 z-40 border-r border-border bg-slate-100 dark:bg-slate-900 px-3 py-2 ${colPartyWidth}`}
            >
              1. Party Name
            </th>

            {/* Frozen Col 2: City */}
            <th
              scope="col"
              className={`sticky left-[220px] z-40 border-r border-border bg-slate-100 dark:bg-slate-900 px-3 py-2 ${colCityWidth}`}
            >
              2. City
            </th>

            {/* Frozen Col 3: Month */}
            <th
              scope="col"
              className={`sticky left-[330px] z-40 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
            >
              3. Month (12 Lines)
            </th>

            {/* Product Groups Columns - FULL NAME MULTI-LINE HEADER */}
            {productGroups.length === 0 ? (
              <th
                scope="col"
                className="border-r border-border/80 bg-purple-50/40 dark:bg-purple-950/20 px-3 py-2 text-center min-w-[220px]"
              >
                <div className="flex items-center justify-center gap-2 text-xs text-muted font-medium">
                  <span>No Product Groups added</span>
                  {onOpenAddProductGroups && (
                    <button
                      type="button"
                      onClick={onOpenAddProductGroups}
                      className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white transition"
                    >
                      <Plus className="size-3" />
                      <span>Add</span>
                    </button>
                  )}
                </div>
              </th>
            ) : (
              productGroups.map((pg) => (
                <th
                  key={pg.id}
                  scope="col"
                  className={`group border-r border-border/80 bg-purple-50/60 dark:bg-purple-950/30 text-purple-950 dark:text-purple-200 px-2.5 py-2 text-center transition-colors ${colPgWidth}`}
                  title={pg.label}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="flex-1 whitespace-normal break-words leading-tight text-center font-medium text-xs">
                      {pg.label}
                    </span>
                    {onRemoveProductGroup && (
                      <button
                        type="button"
                        disabled={
                          Boolean(editingPartyId) ||
                          isSavingBlock ||
                          Boolean(removingPgId)
                        }
                        onClick={() => onRemoveProductGroup(pg)}
                        className="shrink-0 rounded p-0.5 text-muted opacity-60 transition hover:bg-rose-100 hover:text-rose-600 hover:opacity-100 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 group-hover:opacity-100 disabled:opacity-30"
                        title={`Remove "${pg.label}" column from Party Projections`}
                        aria-label={`Remove ${pg.label}`}
                      >
                        {removingPgId === pg.id ? (
                          <Loader2 className="size-3 animate-spin text-rose-500" />
                        ) : (
                          <X className="size-3" />
                        )}
                      </button>
                    )}
                  </div>
                </th>
              ))
            )}

            {/* Monthly Total Across All Groups */}
            <th
              scope="col"
              className={`border-r border-border bg-emerald-50/50 dark:bg-emerald-950/30 px-3 py-2 text-right ${colTotalWidth}`}
            >
              Month Total
            </th>
          </tr>
        </thead>

        {/* Table Body: Each Party has 12 Months + 1 Party Subtotal Row = 13 Rows */}
        <tbody className="divide-y divide-border/60">
          {effectiveMatrices.length === 0 ? (
            <tr>
              <td
                colSpan={3 + Math.max(1, productGroups.length) + 1}
                className="py-12 text-center text-muted"
              >
                {hasActiveFilters ? (
                  <span>No added parties match your filter.</span>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        No parties added for{" "}
                        {financialYear ? `FY ${financialYear}` : "this Financial Year"}{" "}
                        yet
                      </p>
                      <p className="text-xs text-muted">
                        Add parties here to set their monthly projections and show
                        their reports in Party Performance.
                      </p>
                    </div>
                    {onOpenAddParties && (
                      <button
                        type="button"
                        onClick={onOpenAddParties}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-primary/90"
                      >
                        <Building2 className="size-3.5" />
                        <span>Add Parties</span>
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ) : (
            effectiveMatrices.map((partyMat, pIdx) => {
              const totalLines = partyMat.months.length + 1;
              const isBlockEditing = editingPartyId === partyMat.partyId;
              const isEven = pIdx % 2 === 0;
              const partyBg = isBlockEditing
                ? "bg-primary/5 dark:bg-primary/10"
                : isEven
                  ? "bg-card hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
                  : "bg-surface-muted/30 hover:bg-slate-50/50 dark:hover:bg-slate-800/20";

              return (
                <React.Fragment key={partyMat.partyId}>
                  {/* 12 Month Lines for this Party */}
                  {partyMat.months.map((mRow, mIdx) => {
                    const isFirst = mIdx === 0;

                    return (
                      <tr
                        key={`${partyMat.partyId}-${mRow.monthKey}`}
                        className={`transition-colors ${partyBg}`}
                      >
                        {/* Column 1: Party Name + Block Edit/Update Controls (RowSpan = 13) */}
                        {isFirst && (
                          <td
                            rowSpan={totalLines}
                            className={`sticky left-0 z-20 border-r border-b-2 border-border px-3 py-2 font-semibold text-slate-900 dark:text-slate-100 align-top ${colPartyWidth} ${
                              isBlockEditing
                                ? "bg-emerald-50/90 dark:bg-emerald-950/40 border-l-4 border-l-emerald-600"
                                : "bg-card dark:bg-card"
                            }`}
                          >
                            <div className="sticky top-[78px] flex flex-col gap-2">
                              <div className="flex flex-col gap-0.5">
                                <span
                                  className="line-clamp-2"
                                  title={partyMat.partyName}
                                >
                                  {partyMat.partyName}
                                </span>
                                <span className="text-[10px] text-muted font-normal">
                                  12 Months Projection Plan
                                </span>
                              </div>

                              {/* Block-wise Edit / Update / Cancel Controls */}
                              {isBlockEditing ? (
                                <div className="flex flex-col gap-1.5 pt-1 border-t border-emerald-200 dark:border-emerald-800">
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="rounded bg-emerald-600/15 px-1.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300 uppercase">
                                      Editing
                                    </span>
                                    {dirtyCellKeys.size > 0 && (
                                      <span className="font-mono text-amber-700 dark:text-amber-400 font-semibold">
                                        {dirtyCellKeys.size} modified
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isSavingBlock || dirtyCellKeys.size === 0}
                                      onClick={onSaveBlock}
                                      className="flex flex-1 items-center justify-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      {isSavingBlock ? (
                                        <>
                                          <Loader2 className="size-3 animate-spin" />
                                          <span>Saving...</span>
                                        </>
                                      ) : (
                                        <>
                                          <Check className="size-3" />
                                          <span>Update</span>
                                        </>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSavingBlock}
                                      onClick={onCancelEditBlock}
                                      className="flex items-center justify-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition hover:bg-surface-muted disabled:opacity-50"
                                      title="Discard changes"
                                    >
                                      <X className="size-3" />
                                      <span>Cancel</span>
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    disabled={
                                      isSavingBlock ||
                                      Boolean(removingPartyId) ||
                                      productGroups.length === 0
                                    }
                                    onClick={() => onStartEditBlock(partyMat)}
                                    className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary-muted/70 px-2 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                                    title={
                                      productGroups.length === 0
                                        ? "Add at least one Product Group column first"
                                        : `Edit 12-month projections for ${partyMat.partyName}`
                                    }
                                  >
                                    <Edit3 className="size-3" />
                                    <span>Edit Block</span>
                                  </button>
                                  {onRemoveParty && (
                                    <button
                                      type="button"
                                      disabled={isSavingBlock || Boolean(removingPartyId)}
                                      onClick={() => onRemoveParty(partyMat)}
                                      className="inline-flex items-center justify-center rounded-md border border-border bg-card p-1 text-muted transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 disabled:opacity-50"
                                      title={`Remove ${partyMat.partyName} from ${financialYear ? `FY ${financialYear}` : "this FY"} projections & performance`}
                                      aria-label={`Remove ${partyMat.partyName}`}
                                    >
                                      {removingPartyId === partyMat.partyId ? (
                                        <Loader2 className="size-3.5 animate-spin text-rose-500" />
                                      ) : (
                                        <Trash2 className="size-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        )}

                        {/* Column 2: City (RowSpan = 13) */}
                        {isFirst && (
                          <td
                            rowSpan={totalLines}
                            className={`sticky left-[220px] z-20 border-r border-b-2 border-border px-3 py-2 text-muted align-top text-xs ${colCityWidth} ${
                              isBlockEditing
                                ? "bg-emerald-50/70 dark:bg-emerald-950/30"
                                : "bg-card dark:bg-card"
                            }`}
                          >
                            <span className="truncate block sticky top-[78px]" title={partyMat.city}>
                              {partyMat.city}
                            </span>
                          </td>
                        )}

                        {/* Column 3: Month Line */}
                        <td
                          className={`sticky left-[330px] z-20 border-r-2 border-border/90 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth} ${
                            isBlockEditing
                              ? "bg-emerald-50/60 dark:bg-emerald-950/30"
                              : "bg-card dark:bg-card"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {mRow.monthLabel}
                            </span>
                            <span className="rounded bg-muted/20 px-1 text-[9px] font-mono text-muted">
                              {mRow.quarter}
                            </span>
                          </div>
                        </td>

                        {/* Product Group Projection Columns */}
                        {productGroups.length === 0 ? (
                          <td className="border-r border-border/60 px-3 py-1 text-center text-muted text-[11px]">
                            —
                          </td>
                        ) : (
                          productGroups.map((pg) => {
                            const met = mRow.productGroups[pg.id] || {
                              quantity: 0,
                              value: 0,
                            };
                            const selected = isCellSelected(
                              partyMat.partyId,
                              mRow.monthKey,
                              pg.id,
                            );
                            const cellKey = `${mRow.monthKey}::${pg.id}`;
                            const isDirty = isBlockEditing && dirtyCellKeys.has(cellKey);
                            const draftAmt = isBlockEditing
                              ? draftValues[mRow.monthKey]?.[pg.id]
                              : undefined;

                            return (
                              <td
                                key={pg.id}
                                className={`border-r border-border/60 p-0 ${colPgWidth}`}
                              >
                                <ProjectionsPlannerCell
                                  metric={met}
                                  projectionMode={projectionMode}
                                  density={density}
                                  isEditing={isBlockEditing}
                                  isDirty={isDirty}
                                  draftValue={draftAmt}
                                  disabled={isSavingBlock}
                                  isSelected={selected}
                                  onDraftChange={(newAmt) =>
                                    onDraftCellChange(mRow.monthKey, pg.id, newAmt)
                                  }
                                  onClick={() =>
                                    onSelectCell({
                                      partyName: partyMat.partyName,
                                      city: partyMat.city,
                                      monthLabel: mRow.monthLabel,
                                      productGroupLabel: pg.label,
                                      partyId: partyMat.partyId,
                                      monthKey: mRow.monthKey,
                                      productGroupId: pg.id,
                                      metric: met,
                                    })
                                  }
                                />
                              </td>
                            );
                          })
                        )}

                        {/* Month Total Across All Product Groups */}
                        <td
                          className={`border-r border-border p-0 bg-slate-50/40 dark:bg-slate-900/40 ${colTotalWidth}`}
                        >
                          <ProjectionsPlannerCell
                            metric={{
                              quantity: mRow.totalQuantity,
                              value: mRow.totalValue,
                            }}
                            projectionMode={projectionMode}
                            density={density}
                            isTotal
                            isSelected={isCellSelected(
                              partyMat.partyId,
                              mRow.monthKey,
                              "month-total",
                            )}
                            onClick={() =>
                              onSelectCell({
                                partyName: partyMat.partyName,
                                city: partyMat.city,
                                monthLabel: mRow.monthLabel,
                                productGroupLabel: "Month Total",
                                partyId: partyMat.partyId,
                                monthKey: mRow.monthKey,
                                productGroupId: "month-total",
                                metric: {
                                  quantity: mRow.totalQuantity,
                                  value: mRow.totalValue,
                                },
                              })
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}

                  {/* Party Annual Total Row */}
                  <tr
                    className={`border-b-2 border-border/80 font-semibold ${
                      isBlockEditing
                        ? "bg-emerald-100/60 dark:bg-emerald-950/40"
                        : "bg-slate-100/70 dark:bg-slate-800/40"
                    }`}
                  >
                    <td
                      className={`sticky left-[330px] z-20 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-1 text-2xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
                    >
                      <span className="text-primary font-bold">Party Total</span>
                    </td>

                    {/* Product Groups Party Annual Total */}
                    {productGroups.length === 0 ? (
                      <td className="border-r border-border/60 px-3 py-1 text-center text-muted text-[11px] bg-purple-50/20 dark:bg-purple-950/20">
                        —
                      </td>
                    ) : (
                      productGroups.map((pg) => {
                        const met = partyMat.annualTotal.productGroups[pg.id] || {
                          quantity: 0,
                          value: 0,
                        };
                        const selected = isCellSelected(
                          partyMat.partyId,
                          "annual",
                          pg.id,
                        );

                        return (
                          <td
                            key={pg.id}
                            className={`border-r border-border/60 p-0 bg-purple-50/20 dark:bg-purple-950/20 ${colPgWidth}`}
                          >
                            <ProjectionsPlannerCell
                              metric={met}
                              projectionMode={projectionMode}
                              density={density}
                              isTotal
                              isSelected={selected}
                              onClick={() =>
                                onSelectCell({
                                  partyName: partyMat.partyName,
                                  city: partyMat.city,
                                  monthLabel: "Annual Total",
                                  productGroupLabel: pg.label,
                                  partyId: partyMat.partyId,
                                  monthKey: "annual",
                                  productGroupId: pg.id,
                                  metric: met,
                                })
                              }
                            />
                          </td>
                        );
                      })
                    )}

                    {/* Party Grand Annual Total */}
                    <td
                      className={`border-r border-border p-0 bg-primary-muted/30 ${colTotalWidth}`}
                    >
                      <ProjectionsPlannerCell
                        metric={{
                          quantity: partyMat.annualTotal.totalQuantity,
                          value: partyMat.annualTotal.totalValue,
                        }}
                        projectionMode={projectionMode}
                        density={density}
                        isTotal
                        isSelected={isCellSelected(
                          partyMat.partyId,
                          "annual",
                          "grand-annual",
                        )}
                        onClick={() =>
                          onSelectCell({
                            partyName: partyMat.partyName,
                            city: partyMat.city,
                            monthLabel: "Annual Total",
                            productGroupLabel: "All Groups Total",
                            partyId: partyMat.partyId,
                            monthKey: "annual",
                            productGroupId: "grand-annual",
                            metric: {
                              quantity: partyMat.annualTotal.totalQuantity,
                              value: partyMat.annualTotal.totalValue,
                            },
                          })
                        }
                      />
                    </td>
                  </tr>
                </React.Fragment>
              );
            })
          )}
        </tbody>

        {/* Sticky Grand Total Footer */}
        {effectiveMatrices.length > 0 && (
          <tfoot className="sticky bottom-0 z-30 select-none border-t-2 border-border bg-slate-200/95 dark:bg-slate-900/95 font-bold shadow-lg backdrop-blur-xs">
            <tr className="text-xs">
              <td
                className={`sticky left-0 z-40 border-r border-border bg-slate-200 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100 ${colPartyWidth}`}
              >
                GRAND TOTAL
              </td>
              <td
                className={`sticky left-[220px] z-40 border-r border-border bg-slate-200 dark:bg-slate-900 px-3 py-2 text-muted ${colCityWidth}`}
              >
                All Cities
              </td>
              <td
                className={`sticky left-[330px] z-40 border-r-2 border-border/90 bg-slate-200 dark:bg-slate-900 px-3 py-2 text-primary shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
              >
                All 12 Months
              </td>

              {/* Product Groups Grand Totals */}
              {productGroups.length === 0 ? (
                <td className="border-r border-border/80 px-3 py-2 text-center text-muted text-[11px] bg-purple-100/30 dark:bg-purple-950/30">
                  —
                </td>
              ) : (
                productGroups.map((pg) => (
                  <td
                    key={pg.id}
                    className={`border-r border-border/80 p-0 bg-purple-100/30 dark:bg-purple-950/30 ${colPgWidth}`}
                  >
                    <ProjectionsPlannerCell
                      metric={grandTotal.productGroups[pg.id]}
                      projectionMode={projectionMode}
                      density={density}
                      isTotal
                    />
                  </td>
                ))
              )}

              {/* Final Annual Grand Total */}
              <td
                className={`border-r border-border p-0 bg-emerald-100/50 dark:bg-emerald-950/50 ${colTotalWidth}`}
              >
                <ProjectionsPlannerCell
                  metric={{
                    quantity: grandTotal.totalQuantity,
                    value: grandTotal.totalValue,
                  }}
                  projectionMode={projectionMode}
                  density={density}
                  isTotal
                />
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
