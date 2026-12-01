"use client";

import React, { useMemo } from "react";
import { UserPlus, Check, X } from "lucide-react";
import type {
  MonthColumn,
  ProductGroupColumn,
  MetricViewMode,
  GridDensity,
  SelectedCellInfo,
  CellMetric,
} from "../types/projectionsAchievements.types";
import { resolvePgMonthSections } from "../types/projectionsAchievements.types";
import type { RepPerformanceRow } from "../types/repReports.types";
import { SheetCell } from "../components/SheetCell";

interface RepPerformanceTableProps {
  rows: RepPerformanceRow[];
  months: readonly MonthColumn[];
  productGroups: readonly ProductGroupColumn[];
  viewMode: MetricViewMode;
  density: GridDensity;
  selectedCell: SelectedCellInfo | null;
  onSelectCell: (info: SelectedCellInfo) => void;
  selectedMonths: readonly string[];
  onToggleMonth: (monthKey: string) => void;
  onClearMonths: () => void;
  financialYear?: string;
  hasActiveSearch?: boolean;
  onGoToAddUsers?: () => void;
}

export function RepPerformanceTable({
  rows,
  months,
  productGroups,
  viewMode,
  density,
  selectedCell,
  onSelectCell,
  selectedMonths,
  onToggleMonth,
  onClearMonths,
  financialYear,
  hasActiveSearch = false,
  onGoToAddUsers,
}: RepPerformanceTableProps) {
  const isCompact = density === "compact";

  const selectedMonthSet = useMemo(
    () => new Set(selectedMonths),
    [selectedMonths],
  );

  const pgSections = useMemo(
    () => resolvePgMonthSections(months, selectedMonths),
    [months, selectedMonths],
  );

  const totalPgCols = pgSections.length * productGroups.length;

  // Compute Grand Totals across all sales reps per month and per (pgSection, pg)
  const grandTotal = useMemo(() => {
    const monthlyGrand: Record<string, CellMetric> = {};
    const sectionPgGrand: Record<string, Record<string, CellMetric>> = {};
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

    pgSections.forEach((sec) => {
      sectionPgGrand[sec.key] = {};
      productGroups.forEach((pg) => {
        sectionPgGrand[sec.key][pg.id] = {
          quantity: 0,
          value: 0,
          projectedQuantity: 0,
          projectedValue: 0,
        };
      });
    });

    rows.forEach((r) => {
      months.forEach((m) => {
        const met = r.monthly[m.key];
        if (met) {
          monthlyGrand[m.key].quantity += met.quantity;
          monthlyGrand[m.key].value += met.value;
          monthlyGrand[m.key].projectedQuantity =
            (monthlyGrand[m.key].projectedQuantity || 0) +
            (met.projectedQuantity || 0);
          monthlyGrand[m.key].projectedValue =
            (monthlyGrand[m.key].projectedValue || 0) +
            (met.projectedValue || 0);
        }
      });

      pgSections.forEach((sec) => {
        productGroups.forEach((pg) => {
          const met = sec.isFullYear
            ? r.productGroups[pg.id]
            : (r.monthlyProductGroups?.[sec.key]?.[pg.id] ?? {
                quantity: 0,
                value: 0,
                projectedQuantity: 0,
                projectedValue: 0,
              });
          if (met) {
            const bucket = sectionPgGrand[sec.key][pg.id];
            bucket.quantity += met.quantity;
            bucket.value += met.value;
            bucket.projectedQuantity =
              (bucket.projectedQuantity || 0) + (met.projectedQuantity || 0);
            bucket.projectedValue =
              (bucket.projectedValue || 0) + (met.projectedValue || 0);
          }
        });
      });

      totalQty += r.totalQuantity;
      totalVal += r.totalValue;
      totalProjQty += r.projectedTotalQuantity;
      totalProjVal += r.projectedTotalValue;
    });

    return {
      monthly: monthlyGrand,
      sectionProductGroups: sectionPgGrand,
      totalQuantity: totalQty,
      totalValue: totalVal,
      totalProjectedQuantity: totalProjQty,
      totalProjectedValue: totalProjVal,
    };
  }, [rows, months, productGroups, pgSections]);

  // Width classes
  const colRepWidth = "w-[240px] min-w-[240px] max-w-[240px]";
  const colMonthWidth = isCompact
    ? "w-[110px] min-w-[110px]"
    : "w-[125px] min-w-[125px]";
  const colPgWidth = isCompact
    ? "w-[155px] min-w-[155px]"
    : "w-[175px] min-w-[175px]";
  const colTotalWidth = isCompact
    ? "w-[130px] min-w-[130px]"
    : "w-[150px] min-w-[150px]";

  const isCellSelected = (
    repName: string,
    rowType: string,
    colKey: string,
  ) => {
    return (
      selectedCell?.partyName === repName &&
      selectedCell?.salesPersonName === rowType &&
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
              colSpan={1}
              className="sticky left-0 z-40 border-r-2 border-border/90 bg-slate-200/90 px-3 py-1.5 text-center dark:bg-slate-800/90 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]"
            >
              Sales Person (Col 1)
            </th>
            <th
              colSpan={months.length}
              className="border-r-2 border-border bg-blue-100/70 dark:bg-blue-950/40 px-3 py-1.5 text-center text-blue-800 dark:text-blue-200"
            >
              <div className="flex items-center justify-center gap-2">
                <span>12 Months Performance (Financial Year)</span>
                <span className="text-[10px] lowercase font-normal opacity-75">
                  (Click months to toggle horizontal PG tabs)
                </span>
                {selectedMonths.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearMonths}
                    className="rounded bg-blue-600/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 hover:bg-blue-600/25 dark:text-blue-300 cursor-pointer"
                    title="Clear selected months and show Full Year PG breakdown"
                  >
                    Reset to Full Year
                  </button>
                )}
              </div>
            </th>

            {/* Horizontal Product Group Section Tabs (1 per selected month, or Full Year) */}
            {productGroups.length > 0 &&
              pgSections.map((sec, secIdx) => {
                const isAlt = secIdx % 2 === 1;
                return (
                  <th
                    key={sec.key}
                    colSpan={productGroups.length}
                    className={`border-r-2 border-border px-3 py-1.5 text-center ${
                      isAlt
                        ? "bg-indigo-100/80 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200"
                        : "bg-purple-100/75 dark:bg-purple-950/45 text-purple-800 dark:text-purple-200"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>
                        {sec.isFullYear
                          ? "Product Groups Breakdown"
                          : `${sec.label} (${sec.quarter}) — Product Groups`}
                      </span>
                      {sec.isFullYear ? (
                        <span className="rounded-full bg-purple-200/90 dark:bg-purple-900/90 px-2 py-0.5 text-2xs font-bold text-purple-900 dark:text-purple-100">
                          Full Year
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleMonth(sec.key)}
                          className={`inline-flex items-center justify-center rounded-full p-0.5 transition cursor-pointer ${
                            isAlt
                              ? "hover:bg-indigo-200/80 dark:hover:bg-indigo-900/80"
                              : "hover:bg-purple-200/80 dark:hover:bg-purple-900/80"
                          }`}
                          title={`Remove ${sec.label} Product Group tab`}
                          aria-label={`Remove ${sec.label} tab`}
                        >
                          <X className="size-3" />
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}

            <th
              colSpan={1}
              className="bg-emerald-100/70 dark:bg-emerald-950/40 px-3 py-1.5 text-center text-emerald-800 dark:text-emerald-200"
            >
              Annual Summary
            </th>
          </tr>

          {/* Header Row 2: Detailed Column Titles */}
          <tr className="border-b-2 border-border text-2xs">
            <th
              scope="col"
              className={`sticky left-0 z-40 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
            >
              1. Sales Person / Metric Row
            </th>

            {/* Next 12 Columns: Months - MULTI-SELECT CLICKABLE */}
            {months.map((m, mIdx) => {
              const isSelected = selectedMonthSet.has(m.key);
              const isLastMonth = mIdx === months.length - 1;
              return (
                <th
                  key={m.key}
                  scope="col"
                  onClick={() => onToggleMonth(m.key)}
                  className={`${
                    isLastMonth
                      ? "border-r-2 border-border"
                      : "border-r border-border/80"
                  } px-2 py-2 text-center cursor-pointer transition-all select-none ${colMonthWidth} ${
                    isSelected
                      ? "bg-blue-600 text-white font-bold ring-2 ring-inset ring-blue-300 dark:bg-blue-500 shadow-inner"
                      : "hover:bg-blue-200/70 dark:hover:bg-blue-900/50"
                  }`}
                  title={
                    isSelected
                      ? `Click to remove ${m.label} Product Group tab`
                      : `Click to add ${m.label} Product Group tab`
                  }
                >
                  <div className="flex items-center justify-center gap-1">
                    {isSelected && <Check className="size-3 shrink-0" />}
                    <span>{m.label}</span>
                    <span
                      className={`rounded px-1 text-[9px] font-mono ${
                        isSelected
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

            {/* Product Groups Sub-Columns Repeated per Horizontal Month Section */}
            {productGroups.length > 0 &&
              pgSections.map((sec, secIdx) => {
                const isAlt = secIdx % 2 === 1;
                return productGroups.map((pg, pgIdx) => {
                  const isLastInSection = pgIdx === productGroups.length - 1;
                  return (
                    <th
                      key={`${sec.key}-${pg.id}`}
                      scope="col"
                      className={`${
                        isLastInSection
                          ? "border-r-2 border-border"
                          : "border-r border-border/80"
                      } px-2.5 py-2 text-center transition-colors ${colPgWidth} ${
                        isAlt
                          ? "bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-950 dark:text-indigo-200"
                          : "bg-purple-50/60 dark:bg-purple-950/30 text-purple-950 dark:text-purple-200"
                      }`}
                      title={`${pg.label} (${sec.label})`}
                    >
                      <div className="flex flex-col items-center justify-center gap-0.5">
                        <span className="line-clamp-2 leading-tight text-center font-medium text-xs break-words">
                          {pg.label}
                        </span>
                      </div>
                    </th>
                  );
                });
              })}

            <th
              scope="col"
              className={`border-r border-border bg-emerald-50/50 dark:bg-emerald-950/30 px-3 py-2 text-right ${colTotalWidth}`}
            >
              FY Total
            </th>
          </tr>
        </thead>

        {/* Table Body: 2 rows per Sales Person (Achieved & Projected Total) */}
        <tbody className="divide-y divide-border/60">
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={1 + months.length + totalPgCols + 1}
                className="py-12 text-center text-muted"
              >
                {hasActiveSearch ? (
                  <span>
                    No tracked sales representatives match your search.
                  </span>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        No users configured for{" "}
                        {financialYear
                          ? `FY ${financialYear}`
                          : "this Financial Year"}
                      </p>
                      <p className="text-xs text-muted">
                        Add users in Sales Rep Projections to display their
                        performance reports here.
                      </p>
                    </div>
                    {onGoToAddUsers && (
                      <button
                        type="button"
                        onClick={onGoToAddUsers}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-primary/90"
                      >
                        <UserPlus className="size-3.5" />
                        <span>Add Users in Sales Rep Projections</span>
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ) : (
            rows.map((rep, rIdx) => {
              const isEven = rIdx % 2 === 0;
              const repBg = isEven
                ? "bg-card hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
                : "bg-surface-muted/30 hover:bg-slate-50/50 dark:hover:bg-slate-800/20";

              return (
                <React.Fragment key={rep.repId}>
                  {/* Row 1: Sales Person Achieved Total */}
                  <tr
                    className={`transition-colors border-t border-indigo-200/50 dark:border-indigo-900/50 ${repBg}`}
                  >
                    <td
                      className={`sticky left-0 z-20 border-r-2 border-border/90 border-l-4 border-l-indigo-600 bg-card dark:bg-card px-3 py-1.5 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
                    >
                      <div className="flex flex-col">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className="font-semibold text-slate-900 dark:text-slate-100 text-xs truncate"
                            title={rep.repName}
                          >
                            {rep.repName}
                          </span>
                          {rep.department && (
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-[9px] font-semibold uppercase text-slate-600 dark:text-slate-300 shrink-0">
                              {rep.department.replace(/_/g, " ")}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-indigo-700 dark:text-indigo-400 font-medium">
                          <span className="size-1.5 rounded-full bg-indigo-600" />
                          <span>Sales Person Total (Achieved)</span>
                        </div>
                      </div>
                    </td>

                    {/* 12 Months Achieved Cells */}
                    {months.map((m, mIdx) => {
                      const met = rep.monthly[m.key];
                      const isLastMonth = mIdx === months.length - 1;
                      const selected = isCellSelected(
                        rep.repName,
                        "Achieved",
                        m.label,
                      );

                      return (
                        <td
                          key={m.key}
                          className={`${
                            isLastMonth
                              ? "border-r-2 border-border"
                              : "border-r border-border/60"
                          } p-0 ${colMonthWidth} ${
                            selectedMonthSet.has(m.key)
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
                                partyName: rep.repName,
                                city: "All Assigned",
                                salesPersonName: "Achieved",
                                columnLabel: m.label,
                                columnType: "month",
                                metric: met,
                              })
                            }
                          />
                        </td>
                      );
                    })}

                    {/* Product Groups Achieved Cells per Horizontal Month Section */}
                    {productGroups.length > 0 &&
                      pgSections.map((sec, secIdx) => {
                        const isAlt = secIdx % 2 === 1;
                        return productGroups.map((pg, pgIdx) => {
                          const isLastInSection =
                            pgIdx === productGroups.length - 1;
                          const met = sec.isFullYear
                            ? rep.productGroups[pg.id]
                            : (rep.monthlyProductGroups?.[sec.key]?.[pg.id] ?? {
                                quantity: 0,
                                value: 0,
                              });
                          const colLabel = `${pg.label} (${sec.label})`;
                          const selected = isCellSelected(
                            rep.repName,
                            "Achieved",
                            colLabel,
                          );

                          return (
                            <td
                              key={`${sec.key}-${pg.id}`}
                              className={`${
                                isLastInSection
                                  ? "border-r-2 border-border"
                                  : "border-r border-border/60"
                              } p-0 ${colPgWidth} ${
                                isAlt
                                  ? "bg-indigo-50/20 dark:bg-indigo-950/15"
                                  : "bg-purple-50/15 dark:bg-purple-950/10"
                              }`}
                            >
                              <SheetCell
                                metric={met}
                                viewMode={viewMode}
                                density={density}
                                isSelected={selected}
                                onClick={() =>
                                  onSelectCell({
                                    partyName: rep.repName,
                                    city: "All Assigned",
                                    salesPersonName: "Achieved",
                                    columnLabel: colLabel,
                                    columnType: "productGroup",
                                    metric: met,
                                  })
                                }
                              />
                            </td>
                          );
                        });
                      })}

                    {/* FY Total Achieved */}
                    <td
                      className={`border-r border-border p-0 bg-slate-50/40 dark:bg-slate-900/40 ${colTotalWidth}`}
                    >
                      <SheetCell
                        metric={{
                          quantity: rep.totalQuantity,
                          value: rep.totalValue,
                          projectedQuantity: rep.projectedTotalQuantity,
                          projectedValue: rep.projectedTotalValue,
                        }}
                        viewMode={viewMode}
                        density={density}
                        isTotal
                        isSelected={isCellSelected(
                          rep.repName,
                          "Achieved",
                          "FY Total",
                        )}
                        onClick={() =>
                          onSelectCell({
                            partyName: rep.repName,
                            city: "All Assigned",
                            salesPersonName: "Achieved",
                            columnLabel: "FY Total",
                            columnType: "total",
                            metric: {
                              quantity: rep.totalQuantity,
                              value: rep.totalValue,
                              projectedQuantity: rep.projectedTotalQuantity,
                              projectedValue: rep.projectedTotalValue,
                            },
                          })
                        }
                      />
                    </td>
                  </tr>

                  {/* Row 2: Sales Person Projected Total */}
                  <tr className="border-b-2 border-border/90 bg-amber-50/50 dark:bg-amber-950/25 font-semibold">
                    <td
                      className={`sticky left-0 z-20 border-r-2 border-border/90 border-l-4 border-l-amber-500 border-dashed bg-amber-100/70 dark:bg-amber-950/60 px-3 py-1 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
                    >
                      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-amber-900 dark:text-amber-200 font-bold pl-4">
                        <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                        <span>Sales Person Projected Total</span>
                      </div>
                    </td>

                    {/* 12 Months Projected Cells */}
                    {months.map((m, mIdx) => {
                      const met = rep.monthly[m.key];
                      const isLastMonth = mIdx === months.length - 1;
                      const projMetric: CellMetric = {
                        quantity: met?.projectedQuantity || 0,
                        value: met?.projectedValue || 0,
                      };
                      const colLabel = `${m.label} (Projected)`;
                      const selected = isCellSelected(
                        rep.repName,
                        "Projected Total",
                        colLabel,
                      );

                      return (
                        <td
                          key={m.key}
                          className={`${
                            isLastMonth
                              ? "border-r-2 border-border"
                              : "border-r border-border/60"
                          } p-0 ${colMonthWidth} bg-amber-50/30 dark:bg-amber-950/20`}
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
                                partyName: rep.repName,
                                city: "All Assigned",
                                salesPersonName: "Projected Total",
                                columnLabel: colLabel,
                                columnType: "month",
                                metric: projMetric,
                              })
                            }
                          />
                        </td>
                      );
                    })}

                    {/* Product Groups Projected Cells per Horizontal Month Section */}
                    {productGroups.length > 0 &&
                      pgSections.map((sec) =>
                        productGroups.map((pg, pgIdx) => {
                          const isLastInSection =
                            pgIdx === productGroups.length - 1;
                          const met = sec.isFullYear
                            ? rep.productGroups[pg.id]
                            : rep.monthlyProductGroups?.[sec.key]?.[pg.id];
                          const projMetric: CellMetric = {
                            quantity: met?.projectedQuantity || 0,
                            value: met?.projectedValue || 0,
                          };
                          const colLabel = `${pg.label} (${sec.label} Projected)`;
                          const selected = isCellSelected(
                            rep.repName,
                            "Projected Total",
                            colLabel,
                          );

                          return (
                            <td
                              key={`${sec.key}-${pg.id}`}
                              className={`${
                                isLastInSection
                                  ? "border-r-2 border-border"
                                  : "border-r border-border/60"
                              } p-0 bg-amber-50/25 dark:bg-amber-950/20 ${colPgWidth}`}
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
                                    partyName: rep.repName,
                                    city: "All Assigned",
                                    salesPersonName: "Projected Total",
                                    columnLabel: colLabel,
                                    columnType: "productGroup",
                                    metric: projMetric,
                                  })
                                }
                              />
                            </td>
                          );
                        }),
                      )}

                    {/* FY Total Projected */}
                    <td
                      className={`border-r border-border p-0 bg-amber-200/50 dark:bg-amber-900/40 ${colTotalWidth}`}
                    >
                      <SheetCell
                        metric={{
                          quantity: rep.projectedTotalQuantity,
                          value: rep.projectedTotalValue,
                        }}
                        viewMode={viewMode}
                        density={density}
                        isTotal
                        isProjectedRow
                        isSelected={isCellSelected(
                          rep.repName,
                          "Projected Total",
                          "FY Total (Projected)",
                        )}
                        onClick={() =>
                          onSelectCell({
                            partyName: rep.repName,
                            city: "All Assigned",
                            salesPersonName: "Projected Total",
                            columnLabel: "FY Total (Projected)",
                            columnType: "total",
                            metric: {
                              quantity: rep.projectedTotalQuantity,
                              value: rep.projectedTotalValue,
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
                className={`sticky left-0 z-40 border-r-2 border-slate-700 bg-slate-900 text-white dark:bg-slate-950 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
              >
                <div className="flex items-center gap-1.5 text-white">
                  <span className="size-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="font-extrabold uppercase tracking-wide">
                    Grand Total (Achieved)
                  </span>
                </div>
              </td>

              {months.map((m, mIdx) => {
                const isLastMonth = mIdx === months.length - 1;
                return (
                  <td
                    key={m.key}
                    className={`${
                      isLastMonth
                        ? "border-r-2 border-slate-600"
                        : "border-r border-slate-700"
                    } p-0 ${colMonthWidth} ${
                      selectedMonthSet.has(m.key)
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
                );
              })}

              {productGroups.length > 0 &&
                pgSections.map((sec, secIdx) => {
                  const isAlt = secIdx % 2 === 1;
                  return productGroups.map((pg, pgIdx) => {
                    const isLastInSection = pgIdx === productGroups.length - 1;
                    return (
                      <td
                        key={`${sec.key}-${pg.id}`}
                        className={`${
                          isLastInSection
                            ? "border-r-2 border-slate-600"
                            : "border-r border-slate-700"
                        } p-0 ${colPgWidth} ${
                          isAlt ? "bg-indigo-950/75" : "bg-purple-950/60"
                        }`}
                      >
                        <SheetCell
                          metric={
                            grandTotal.sectionProductGroups[sec.key]?.[pg.id]
                          }
                          viewMode={viewMode}
                          density={density}
                          isTotal
                          isGrandTotalRow
                        />
                      </td>
                    );
                  });
                })}

              <td
                className={`border-r border-slate-700 p-0 bg-slate-800/90 ${colTotalWidth}`}
              >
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
            <tr className="text-xs bg-purple-50/70 dark:bg-purple-950/40">
              <td
                className={`sticky left-0 z-40 border-r-2 border-border/90 bg-purple-100/90 dark:bg-purple-950/90 px-3 py-2 text-purple-800 dark:text-purple-300 font-bold shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colRepWidth}`}
              >
                PROJECTED GRAND TOTAL
              </td>

              {months.map((m, mIdx) => {
                const met = grandTotal.monthly[m.key];
                const isLastMonth = mIdx === months.length - 1;
                return (
                  <td
                    key={m.key}
                    className={`${
                      isLastMonth
                        ? "border-r-2 border-border"
                        : "border-r border-border/80"
                    } p-0 ${colMonthWidth} bg-purple-50/40 dark:bg-purple-950/30`}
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

              {productGroups.length > 0 &&
                pgSections.map((sec, secIdx) => {
                  const isAlt = secIdx % 2 === 1;
                  return productGroups.map((pg, pgIdx) => {
                    const met =
                      grandTotal.sectionProductGroups[sec.key]?.[pg.id];
                    const isLastInSection = pgIdx === productGroups.length - 1;
                    return (
                      <td
                        key={`${sec.key}-${pg.id}`}
                        className={`${
                          isLastInSection
                            ? "border-r-2 border-border"
                            : "border-r border-border/80"
                        } p-0 ${colPgWidth} ${
                          isAlt
                            ? "bg-indigo-100/45 dark:bg-indigo-950/45"
                            : "bg-purple-100/40 dark:bg-purple-950/40"
                        }`}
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
                  });
                })}

              <td
                className={`border-r border-border p-0 bg-purple-200/50 dark:bg-purple-900/50 ${colTotalWidth}`}
              >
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
