"use client";

import React, { useMemo } from "react";
import { Building2 } from "lucide-react";
import type {
  PartyReportRow,
  MonthColumn,
  ProductGroupColumn,
  MetricViewMode,
  GridDensity,
  SelectedCellInfo,
  CellMetric,
} from "../types/projectionsAchievements.types";
import { SheetCell } from "./SheetCell";

interface SheetTableProps {
  rows: PartyReportRow[];
  months: readonly MonthColumn[];
  productGroups: readonly ProductGroupColumn[];
  viewMode: MetricViewMode;
  density: GridDensity;
  selectedCell: SelectedCellInfo | null;
  onSelectCell: (info: SelectedCellInfo) => void;
  activeMonthKey: string;
  onSelectMonth: (monthKey: string) => void;
  financialYear?: string;
  hasActiveFilters?: boolean;
  onGoToAddParties?: () => void;
}

export function SheetTable({
  rows,
  months,
  productGroups,
  viewMode,
  density,
  selectedCell,
  onSelectCell,
  activeMonthKey,
  onSelectMonth,
  financialYear,
  hasActiveFilters = false,
  onGoToAddParties,
}: SheetTableProps) {
  const isCompact = density === "compact";

  const activeMonthObj = useMemo(
    () => months.find((m) => m.key === activeMonthKey),
    [months, activeMonthKey],
  );
  const activeMonthLabel = activeMonthObj ? activeMonthObj.label : "Full Year";

  // Calculate Grand Totals across all filtered rows (Both Achieved and Projected)
  const grandTotal = useMemo(() => {
    const monthlyGrand: Record<string, CellMetric> = {};
    const productGroupsGrand: Record<string, CellMetric> = {};
    let totalQty = 0;
    let totalVal = 0;
    let totalProjQty = 0;
    let totalProjVal = 0;

    months.forEach((m) => {
      monthlyGrand[m.key] = {
        quantity: 0,
        value: 0,
        projectedQuantity: 0,
        projectedValue: 0,
      };
    });
    productGroups.forEach((pg) => {
      productGroupsGrand[pg.id] = {
        quantity: 0,
        value: 0,
        projectedQuantity: 0,
        projectedValue: 0,
      };
    });

    rows.forEach((r) => {
      months.forEach((m) => {
        const met = r.partyTotal.monthly[m.key];
        if (met) {
          monthlyGrand[m.key].quantity += met.quantity;
          monthlyGrand[m.key].value += met.value;
          monthlyGrand[m.key].projectedQuantity =
            (monthlyGrand[m.key].projectedQuantity || 0) + (met.projectedQuantity || 0);
          monthlyGrand[m.key].projectedValue =
            (monthlyGrand[m.key].projectedValue || 0) + (met.projectedValue || 0);
        }
      });
      productGroups.forEach((pg) => {
        const met =
          activeMonthKey === "all"
            ? r.partyTotal.productGroups[pg.id]
            : r.partyTotal.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
              r.partyTotal.productGroups[pg.id];
        if (met) {
          productGroupsGrand[pg.id].quantity += met.quantity;
          productGroupsGrand[pg.id].value += met.value;
          productGroupsGrand[pg.id].projectedQuantity =
            (productGroupsGrand[pg.id].projectedQuantity || 0) + (met.projectedQuantity || 0);
          productGroupsGrand[pg.id].projectedValue =
            (productGroupsGrand[pg.id].projectedValue || 0) + (met.projectedValue || 0);
        }
      });
      totalQty += r.partyTotal.totalQuantity;
      totalVal += r.partyTotal.totalValue;
      totalProjQty += r.partyTotal.projectedTotalQuantity || 0;
      totalProjVal += r.partyTotal.projectedTotalValue || 0;
    });

    return {
      monthly: monthlyGrand,
      productGroups: productGroupsGrand,
      totalQuantity: totalQty,
      totalValue: totalVal,
      totalProjectedQuantity: totalProjQty,
      totalProjectedValue: totalProjVal,
    };
  }, [rows, months, productGroups, activeMonthKey]);

  // Width classes
  const colPartyWidth = "w-[220px] min-w-[220px] max-w-[220px]";
  const colCityWidth = "w-[110px] min-w-[110px] max-w-[110px]";
  const colRepWidth = "w-[150px] min-w-[150px] max-w-[150px]";
  const colMonthWidth = isCompact
    ? "w-[110px] min-w-[110px]"
    : "w-[125px] min-w-[125px]";
  // Expanded Product Group width to accommodate longer names without clipping
  const colPgWidth = isCompact
    ? "w-[155px] min-w-[155px]"
    : "w-[175px] min-w-[175px]";
  const colTotalWidth = isCompact
    ? "w-[130px] min-w-[130px]"
    : "w-[150px] min-w-[150px]";

  // Cell selection checker
  const isCellSelected = (
    partyName: string,
    salesPersonName: string,
    colKey: string,
  ) => {
    return (
      selectedCell?.partyName === partyName &&
      selectedCell?.salesPersonName === salesPersonName &&
      selectedCell?.columnLabel === colKey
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
              Party &amp; Sales Assignment (Cols 1–3)
            </th>
            <th
              colSpan={months.length}
              className="border-r border-border bg-blue-100/70 dark:bg-blue-950/40 px-3 py-1.5 text-center text-blue-800 dark:text-blue-200"
            >
              <div className="flex items-center justify-center gap-2">
                <span>12 Months Performance (Financial Year)</span>
                <span className="text-[10px] lowercase font-normal opacity-75">
                  (Click any month to view its Product Groups)
                </span>
              </div>
            </th>
            {productGroups.length > 0 && (
              <th
                colSpan={productGroups.length}
                className="border-r border-border bg-purple-100/70 dark:bg-purple-950/40 px-3 py-1.5 text-center text-purple-800 dark:text-purple-200"
              >
                <div className="flex items-center justify-center gap-2">
                  <span>Product Groups Breakdown</span>
                  <span className="rounded-full bg-purple-200/90 dark:bg-purple-900/90 px-2 py-0.5 text-2xs font-bold text-purple-900 dark:text-purple-100">
                    Showing: {activeMonthLabel}
                  </span>
                  {activeMonthKey !== "all" && (
                    <button
                      type="button"
                      onClick={() => onSelectMonth("all")}
                      className="underline text-[10px] text-purple-700 dark:text-purple-300 hover:text-purple-950 cursor-pointer"
                      title="Switch to full-year product group data"
                    >
                      View All Months
                    </button>
                  )}
                </div>
              </th>
            )}
            <th
              colSpan={1}
              className="bg-emerald-100/70 dark:bg-emerald-950/40 px-3 py-1.5 text-center text-emerald-800 dark:text-emerald-200"
            >
              Annual Summary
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

            {/* Frozen Col 3: Sales Person */}
            <th
              scope="col"
              className={`sticky left-[330px] z-40 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
            >
              3. Sales Person
            </th>

            {/* Next 12 Columns: Months - CLICKABLE */}
            {months.map((m) => {
              const isActive = m.key === activeMonthKey;
              return (
                <th
                  key={m.key}
                  scope="col"
                  onClick={() => onSelectMonth(m.key)}
                  className={`border-r border-border/80 px-2 py-2 text-center cursor-pointer transition-all select-none ${colMonthWidth} ${
                    isActive
                      ? "bg-blue-600 text-white font-bold ring-2 ring-blue-400 dark:bg-blue-500 shadow-inner"
                      : "hover:bg-blue-200/70 dark:hover:bg-blue-900/50"
                  }`}
                  title={`Click to show Product Groups for ${m.label}`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>{m.label}</span>
                    <span
                      className={`rounded px-1 text-[9px] font-mono ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-muted/20 text-muted"
                      }`}
                    >
                      {m.quarter}
                    </span>
                  </div>
                </th>
              );
            })}

            {/* Product Groups Columns - EXPANDED WIDTH & MULTI-LINE HEADER */}
            {productGroups.map((pg) => (
              <th
                key={pg.id}
                scope="col"
                className={`border-r border-border/80 bg-purple-50/60 dark:bg-purple-950/30 text-purple-950 dark:text-purple-200 px-2.5 py-2 text-center transition-colors ${colPgWidth}`}
                title={`${pg.label} (${activeMonthLabel})`}
              >
                <div className="flex flex-col items-center justify-center gap-1">
                  <span className="line-clamp-2 leading-tight text-center font-medium text-xs break-words">
                    {pg.label}
                  </span>
                </div>
              </th>
            ))}

            {/* Annual Grand Total Column */}
            <th
              scope="col"
              className={`border-r border-border bg-emerald-50/50 dark:bg-emerald-950/30 px-3 py-2 text-right ${colTotalWidth}`}
            >
              FY Total
            </th>
          </tr>
        </thead>

        {/* Table Body */}
        <tbody className="divide-y divide-border/60">
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={3 + months.length + productGroups.length + 1}
                className="py-12 text-center text-muted"
              >
                {hasActiveFilters ? (
                  <span>No tracked parties match your search or filter criteria.</span>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        No parties configured for{" "}
                        {financialYear ? `FY ${financialYear}` : "this Financial Year"}
                      </p>
                      <p className="text-xs text-muted">
                        Add parties in Party Projections to display their performance
                        reports here.
                      </p>
                    </div>
                    {onGoToAddParties && (
                      <button
                        type="button"
                        onClick={onGoToAddParties}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-primary/90"
                      >
                        <Building2 className="size-3.5" />
                        <span>Add Parties in Party Projections</span>
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ) : (
            rows.map((row, rIdx) => {
              const repCount = row.salesPersons.length;
              // Total rows for this party = repCount + 2 (Party Total row + Projected Party Total row)
              const totalPartyLines = repCount + 2;
              const isEvenParty = rIdx % 2 === 0;
              const partyBg = isEvenParty
                ? "bg-card hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
                : "bg-surface-muted/30 hover:bg-slate-50/50 dark:hover:bg-slate-800/20";

              return (
                <React.Fragment key={row.partyId}>
                  {/* Rows for each Sales Person who sold to this party */}
                  {row.salesPersons.map((sp, spIdx) => {
                    const isFirst = spIdx === 0;

                    return (
                      <tr
                        key={`${row.partyId}-${sp.salesPersonId}`}
                        className={`transition-colors ${partyBg}`}
                      >
                        {/* Column 1: Party Name (RowSpan = totalPartyLines) */}
                        {isFirst && (
                          <td
                            rowSpan={totalPartyLines}
                            className={`sticky left-0 z-20 border-r border-b-2 border-border bg-card dark:bg-card px-3 py-2 font-semibold text-slate-900 dark:text-slate-100 align-top ${colPartyWidth}`}
                          >
                            <div className="flex flex-col gap-0.5">
                              <span className="line-clamp-2" title={row.partyName}>
                                {row.partyName}
                              </span>
                              <span className="text-[10px] text-muted font-normal">
                                {repCount} {repCount === 1 ? "Sales Rep" : "Sales Reps"}
                              </span>
                            </div>
                          </td>
                        )}

                        {/* Column 2: City (RowSpan = totalPartyLines) */}
                        {isFirst && (
                          <td
                            rowSpan={totalPartyLines}
                            className={`sticky left-[220px] z-20 border-r border-b-2 border-border bg-card dark:bg-card px-3 py-2 text-muted align-top text-xs ${colCityWidth}`}
                          >
                            <span className="truncate block" title={row.city}>
                              {row.city}
                            </span>
                          </td>
                        )}

                        {/* Column 3: Sales Person Name (Dedicated line per salesperson) */}
                        <td
                          className={`sticky left-[330px] z-20 border-r-2 border-border/90 bg-card dark:bg-card px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
                        >
                          <div className="flex items-center gap-1.5 truncate" title={sp.salesPersonName}>
                            <div className="size-1.5 rounded-full bg-primary/70 shrink-0" />
                            <span className="truncate">{sp.salesPersonName}</span>
                          </div>
                        </td>

                        {/* 12 Months Columns for this Sales Person */}
                        {months.map((m) => {
                          const met = sp.monthly[m.key];
                          const selected = isCellSelected(
                            row.partyName,
                            sp.salesPersonName,
                            m.label,
                          );
                          return (
                            <td
                              key={m.key}
                              className={`border-r border-border/60 p-0 ${colMonthWidth} ${
                                m.key === activeMonthKey
                                  ? "bg-blue-50/40 dark:bg-blue-950/25"
                                  : ""
                              }`}
                            >
                              <SheetCell
                                metric={met}
                                viewMode={viewMode}
                                density={density}
                                isSelected={selected}
                                onClick={() =>
                                  onSelectCell({
                                    partyName: row.partyName,
                                    city: row.city,
                                    salesPersonName: sp.salesPersonName,
                                    columnLabel: m.label,
                                    columnType: "month",
                                    metric: met,
                                  })
                                }
                              />
                            </td>
                          );
                        })}

                        {/* Product Groups Columns for this Sales Person (Dynamically for activeMonthKey) */}
                        {productGroups.map((pg) => {
                          const met =
                            activeMonthKey === "all"
                              ? sp.productGroups[pg.id]
                              : sp.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
                                sp.productGroups[pg.id];
                          const selected = isCellSelected(
                            row.partyName,
                            sp.salesPersonName,
                            pg.label,
                          );
                          return (
                            <td
                              key={pg.id}
                              className={`border-r border-border/60 p-0 bg-purple-50/15 dark:bg-purple-950/10 ${colPgWidth}`}
                            >
                              <SheetCell
                                metric={met}
                                viewMode={viewMode}
                                density={density}
                                isSelected={selected}
                                onClick={() =>
                                  onSelectCell({
                                    partyName: row.partyName,
                                    city: row.city,
                                    salesPersonName: sp.salesPersonName,
                                    columnLabel: `${pg.label} (${activeMonthLabel})`,
                                    columnType: "productGroup",
                                    metric: met,
                                  })
                                }
                              />
                            </td>
                          );
                        })}

                        {/* Annual Summary Total for this Sales Person */}
                        <td className={`border-r border-border p-0 bg-slate-50/40 dark:bg-slate-900/40 ${colTotalWidth}`}>
                          <SheetCell
                            metric={{
                              quantity: sp.totalQuantity,
                              value: sp.totalValue,
                              projectedQuantity: sp.projectedTotalQuantity,
                              projectedValue: sp.projectedTotalValue,
                            }}
                            viewMode={viewMode}
                            density={density}
                            isTotal
                            isSelected={isCellSelected(
                              row.partyName,
                              sp.salesPersonName,
                              "FY Total",
                            )}
                            onClick={() =>
                              onSelectCell({
                                partyName: row.partyName,
                                city: row.city,
                                salesPersonName: sp.salesPersonName,
                                columnLabel: "FY Total",
                                columnType: "total",
                                metric: {
                                  quantity: sp.totalQuantity,
                                  value: sp.totalValue,
                                  projectedQuantity: sp.projectedTotalQuantity,
                                  projectedValue: sp.projectedTotalValue,
                                },
                              })
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}

                  {/* Party Total Row - ENHANCED VISUAL SEPARATION & INDIGO ACCENT */}
                  <tr className="border-t-2 border-b border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/40 font-semibold shadow-xs">
                    {/* Sales Person column indicates Party Subtotal */}
                    <td
                      className={`sticky left-[330px] z-20 border-r-2 border-border/90 border-l-4 border-l-indigo-600 bg-indigo-100/90 dark:bg-indigo-950/90 px-3 py-1.5 text-2xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="size-2 rounded-full bg-indigo-600 shrink-0" />
                        <span className="truncate">Party Total</span>
                      </div>
                    </td>

                    {/* 12 Months Party Totals */}
                    {months.map((m) => {
                      const met = row.partyTotal.monthly[m.key];
                      const selected = isCellSelected(
                        row.partyName,
                        "Party Total",
                        m.label,
                      );
                      return (
                        <td
                          key={m.key}
                          className={`border-r border-border/60 p-0 ${colMonthWidth} ${
                            m.key === activeMonthKey
                              ? "bg-blue-100/60 dark:bg-blue-950/50"
                              : ""
                          }`}
                        >
                          <SheetCell
                            metric={met}
                            viewMode={viewMode}
                            density={density}
                            isTotal
                            isSelected={selected}
                            onClick={() =>
                              onSelectCell({
                                partyName: row.partyName,
                                city: row.city,
                                salesPersonName: "Party Total",
                                columnLabel: m.label,
                                columnType: "month",
                                metric: met,
                              })
                            }
                          />
                        </td>
                      );
                    })}

                    {/* Product Groups Party Totals (Dynamically for activeMonthKey) */}
                    {productGroups.map((pg) => {
                      const met =
                        activeMonthKey === "all"
                          ? row.partyTotal.productGroups[pg.id]
                          : row.partyTotal.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
                            row.partyTotal.productGroups[pg.id];
                      const selected = isCellSelected(
                        row.partyName,
                        "Party Total",
                        pg.label,
                      );
                      return (
                        <td
                          key={pg.id}
                          className={`border-r border-border/60 p-0 bg-purple-100/35 dark:bg-purple-950/30 ${colPgWidth}`}
                        >
                          <SheetCell
                            metric={met}
                            viewMode={viewMode}
                            density={density}
                            isTotal
                            isSelected={selected}
                            onClick={() =>
                              onSelectCell({
                                partyName: row.partyName,
                                city: row.city,
                                salesPersonName: "Party Total",
                                columnLabel: `${pg.label} (${activeMonthLabel})`,
                                columnType: "productGroup",
                                metric: met,
                              })
                            }
                          />
                        </td>
                      );
                    })}

                    {/* Party Grand Total Column */}
                    <td className={`border-r border-border p-0 bg-indigo-100/80 dark:bg-indigo-900/40 ${colTotalWidth}`}>
                      <SheetCell
                        metric={{
                          quantity: row.partyTotal.totalQuantity,
                          value: row.partyTotal.totalValue,
                          projectedQuantity: row.partyTotal.projectedTotalQuantity,
                          projectedValue: row.partyTotal.projectedTotalValue,
                        }}
                        viewMode={viewMode}
                        density={density}
                        isTotal
                        isSelected={isCellSelected(
                          row.partyName,
                          "Party Total",
                          "FY Total",
                        )}
                        onClick={() =>
                          onSelectCell({
                            partyName: row.partyName,
                            city: row.city,
                            salesPersonName: "Party Total",
                            columnLabel: "FY Total",
                            columnType: "total",
                            metric: {
                              quantity: row.partyTotal.totalQuantity,
                              value: row.partyTotal.totalValue,
                              projectedQuantity: row.partyTotal.projectedTotalQuantity,
                              projectedValue: row.partyTotal.projectedTotalValue,
                            },
                          })
                        }
                      />
                    </td>
                  </tr>

                  {/* Projected Party Total Row - ENHANCED PASTEL AMBER TINT */}
                  <tr className="border-b-2 border-border/90 bg-amber-50/50 dark:bg-amber-950/25 font-semibold">
                    {/* Sales Person column indicates Projected Party Total */}
                    <td
                      className={`sticky left-[330px] z-20 border-r-2 border-border/90 border-l-4 border-l-amber-500 border-dashed bg-amber-100/70 dark:bg-amber-950/60 px-3 py-1.5 text-2xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="size-2 rounded-full bg-amber-500 shrink-0" />
                        <span className="truncate">Projected Total</span>
                      </div>
                    </td>

                    {/* 12 Months Projected Party Totals */}
                    {months.map((m) => {
                      const met = row.partyTotal.monthly[m.key];
                      const projMetric: CellMetric = {
                        quantity: met?.projectedQuantity || 0,
                        value: met?.projectedValue || 0,
                      };
                      const selected = isCellSelected(
                        row.partyName,
                        "Projected Total",
                        m.label,
                      );
                      return (
                        <td
                          key={m.key}
                          className={`border-r border-border/60 p-0 ${colMonthWidth} bg-amber-50/30 dark:bg-amber-950/20`}
                        >
                          <SheetCell
                            metric={projMetric}
                            viewMode={viewMode}
                            density={density}
                            isTotal
                            isProjectedRow
                            isSelected={selected}
                            onClick={() =>
                              onSelectCell({
                                partyName: row.partyName,
                                city: row.city,
                                salesPersonName: "Projected Total",
                                columnLabel: `${m.label} (Projected)`,
                                columnType: "month",
                                metric: projMetric,
                              })
                            }
                          />
                        </td>
                      );
                    })}

                    {/* Product Groups Projected Party Totals */}
                    {productGroups.map((pg) => {
                      const met =
                        activeMonthKey === "all"
                          ? row.partyTotal.productGroups[pg.id]
                          : row.partyTotal.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
                            row.partyTotal.productGroups[pg.id];
                      const projMetric: CellMetric = {
                        quantity: met?.projectedQuantity || 0,
                        value: met?.projectedValue || 0,
                      };
                      const selected = isCellSelected(
                        row.partyName,
                        "Projected Total",
                        pg.label,
                      );
                      return (
                        <td
                          key={pg.id}
                          className={`border-r border-border/60 p-0 bg-amber-50/25 dark:bg-amber-950/20 ${colPgWidth}`}
                        >
                          <SheetCell
                            metric={projMetric}
                            viewMode={viewMode}
                            density={density}
                            isTotal
                            isProjectedRow
                            isSelected={selected}
                            onClick={() =>
                              onSelectCell({
                                partyName: row.partyName,
                                city: row.city,
                                salesPersonName: "Projected Total",
                                columnLabel: `${pg.label} (${activeMonthLabel} Projected)`,
                                columnType: "productGroup",
                                metric: projMetric,
                              })
                            }
                          />
                        </td>
                      );
                    })}

                    {/* FY Total Projected */}
                    <td className={`border-r border-border p-0 bg-amber-200/50 dark:bg-amber-900/40 ${colTotalWidth}`}>
                      <SheetCell
                        metric={{
                          quantity: row.partyTotal.projectedTotalQuantity || 0,
                          value: row.partyTotal.projectedTotalValue || 0,
                        }}
                        viewMode={viewMode}
                        density={density}
                        isTotal
                        isProjectedRow
                        isSelected={isCellSelected(
                          row.partyName,
                          "Projected Total",
                          "FY Total",
                        )}
                        onClick={() =>
                          onSelectCell({
                            partyName: row.partyName,
                            city: row.city,
                            salesPersonName: "Projected Total",
                            columnLabel: "FY Total (Projected)",
                            columnType: "total",
                            metric: {
                              quantity: row.partyTotal.projectedTotalQuantity || 0,
                              value: row.partyTotal.projectedTotalValue || 0,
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
        {rows.length > 0 && (
          <tfoot className="sticky bottom-0 z-30 select-none border-t-2 border-slate-700 bg-slate-900 text-white dark:bg-slate-950 font-bold shadow-xl backdrop-blur-xs">
            {/* Grand Total Achieved */}
            <tr className="text-xs border-b border-slate-700 bg-slate-900 text-white dark:bg-slate-950">
              <td
                className={`sticky left-0 z-40 border-r border-slate-700 bg-slate-900 text-white font-bold text-xs dark:bg-slate-950 px-3 py-2 ${colPartyWidth}`}
              >
                <div className="flex items-center gap-1.5 text-white">
                  <span className="size-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="font-extrabold uppercase tracking-wide">Grand Total (Achieved)</span>
                </div>
              </td>
              <td
                className={`sticky left-[220px] z-40 border-r border-slate-700 bg-slate-900 text-slate-200 font-semibold dark:bg-slate-950 px-3 py-2 ${colCityWidth}`}
              >
                All Cities
              </td>
              <td
                className={`sticky left-[330px] z-40 border-r-2 border-slate-700 bg-slate-900 text-emerald-400 font-bold dark:bg-slate-950 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
              >
                Party Total (Achieved)
              </td>

              {/* 12 Months Grand Totals */}
              {months.map((m) => (
                <td
                  key={m.key}
                  className={`border-r border-slate-700 p-0 ${colMonthWidth} ${
                    m.key === activeMonthKey
                      ? "bg-blue-900/90 text-white"
                      : ""
                  }`}
                >
                  <SheetCell
                    metric={grandTotal.monthly[m.key]}
                    viewMode={viewMode}
                    density={density}
                    isTotal
                    isGrandTotalRow
                  />
                </td>
              ))}

              {/* Product Groups Grand Totals (Dynamically for activeMonthKey) */}
              {productGroups.map((pg) => (
                <td
                  key={pg.id}
                  className={`border-r border-slate-700 p-0 bg-purple-950/60 ${colPgWidth}`}
                >
                  <SheetCell
                    metric={grandTotal.productGroups[pg.id]}
                    viewMode={viewMode}
                    density={density}
                    isTotal
                    isGrandTotalRow
                  />
                </td>
              ))}

              {/* Final Annual Grand Total */}
              <td className={`border-r border-slate-700 p-0 bg-slate-800/90 ${colTotalWidth}`}>
                <SheetCell
                  metric={{
                    quantity: grandTotal.totalQuantity,
                    value: grandTotal.totalValue,
                    projectedQuantity: grandTotal.totalProjectedQuantity,
                    projectedValue: grandTotal.totalProjectedValue,
                  }}
                  viewMode={viewMode}
                  density={density}
                  isTotal
                  isGrandTotalRow
                />
              </td>
            </tr>

            {/* Projected Grand Total */}
            <tr className="text-xs border-b border-border bg-purple-50/70 dark:bg-purple-950/40">
              <td
                className={`sticky left-0 z-40 border-r border-border bg-purple-100/90 dark:bg-purple-950/90 px-3 py-2 text-purple-900 dark:text-purple-200 ${colPartyWidth}`}
              >
                PROJECTED TOTAL
              </td>
              <td
                className={`sticky left-[220px] z-40 border-r border-border bg-purple-100/90 dark:bg-purple-950/90 px-3 py-2 text-muted ${colCityWidth}`}
              >
                All Cities
              </td>
              <td
                className={`sticky left-[330px] z-40 border-r-2 border-border/90 bg-purple-100/90 dark:bg-purple-950/90 px-3 py-2 text-purple-800 dark:text-purple-300 font-bold shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
              >
                Projected Total
              </td>

              {/* 12 Months Projected Grand Totals */}
              {months.map((m) => {
                const met = grandTotal.monthly[m.key];
                return (
                  <td
                    key={m.key}
                    className={`border-r border-border/80 p-0 ${colMonthWidth} bg-purple-50/40 dark:bg-purple-950/30`}
                  >
                    <SheetCell
                      metric={{
                        quantity: met?.projectedQuantity || 0,
                        value: met?.projectedValue || 0,
                      }}
                      viewMode={viewMode}
                      density={density}
                      isTotal
                      isProjectedRow
                    />
                  </td>
                );
              })}

              {/* Product Groups Projected Grand Totals */}
              {productGroups.map((pg) => {
                const met = grandTotal.productGroups[pg.id];
                return (
                  <td
                    key={pg.id}
                    className={`border-r border-border/80 p-0 bg-purple-100/40 dark:bg-purple-950/40 ${colPgWidth}`}
                  >
                    <SheetCell
                      metric={{
                        quantity: met?.projectedQuantity || 0,
                        value: met?.projectedValue || 0,
                      }}
                      viewMode={viewMode}
                      density={density}
                      isTotal
                      isProjectedRow
                    />
                  </td>
                );
              })}

              {/* Final Annual Projected Grand Total */}
              <td className={`border-r border-border p-0 bg-purple-200/50 dark:bg-purple-900/50 ${colTotalWidth}`}>
                <SheetCell
                  metric={{
                    quantity: grandTotal.totalProjectedQuantity,
                    value: grandTotal.totalProjectedValue,
                  }}
                  viewMode={viewMode}
                  density={density}
                  isTotal
                  isProjectedRow
                />
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
