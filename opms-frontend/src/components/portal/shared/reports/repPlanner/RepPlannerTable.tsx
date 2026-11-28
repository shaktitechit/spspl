"use client";

import React, { useMemo } from "react";
import type {
  ProductGroupColumn,
  MetricViewMode,
  GridDensity,
  CellMetric,
} from "../types/projectionsAchievements.types";
import type {
  Rep3DProjectionMatrix,
  SelectedRepPlannerCellInfo,
} from "../types/repReports.types";
import { ProjectionsPlannerCell } from "../projectionsPlanner/ProjectionsPlannerCell";
import { formatINR } from "../components/SheetCell";

interface RepPlannerTableProps {
  matrices: Rep3DProjectionMatrix[];
  productGroups: readonly ProductGroupColumn[];
  viewMode: MetricViewMode;
  density: GridDensity;
  isEditMode: boolean;
  selectedCell: SelectedRepPlannerCellInfo | null;
  onSelectCell: (info: SelectedRepPlannerCellInfo) => void;
  onUpdateMetric: (
    repId: string,
    monthKey: string,
    productGroupId: string,
    newQty: number,
    newValue: number,
  ) => void;
}

export function RepPlannerTable({
  matrices,
  productGroups,
  viewMode,
  density,
  isEditMode,
  selectedCell,
  onSelectCell,
  onUpdateMetric,
}: RepPlannerTableProps) {
  const isCompact = density === "compact";

  // Compute Grand Totals across all sales reps for each Product Group and Month
  const grandTotal = useMemo(() => {
    const pgGrand: Record<string, CellMetric> = {};
    let totalQty = 0;
    let totalVal = 0;

    productGroups.forEach((pg) => {
      pgGrand[pg.id] = { quantity: 0, value: 0 };
    });

    matrices.forEach((mat) => {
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
  }, [matrices, productGroups]);

  // Width classes
  const colRepWidth = "w-[240px] min-w-[240px] max-w-[240px]";
  const colMonthWidth = "w-[120px] min-w-[120px] max-w-[120px]";
  const colDataWidth = isEditMode
    ? isCompact
      ? "w-[150px] min-w-[150px]"
      : "w-[165px] min-w-[165px]"
    : isCompact
      ? "w-[115px] min-w-[115px]"
      : "w-[130px] min-w-[130px]";
  const colTotalWidth = isCompact
    ? "w-[125px] min-w-[125px]"
    : "w-[145px] min-w-[145px]";

  const isCellSelected = (
    repId: string,
    monthKey: string,
    productGroupId: string,
  ) => {
    return (
      selectedCell?.repId === repId &&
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
              colSpan={2}
              className="sticky left-0 z-40 border-r-2 border-border/90 bg-slate-200/90 px-3 py-1.5 text-center dark:bg-slate-800/90 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]"
            >
              Sales Representative &amp; Month (3D Mapping Rows)
            </th>
            <th
              colSpan={productGroups.length}
              className="border-r border-border bg-purple-100/70 dark:bg-purple-950/40 px-3 py-1.5 text-center text-purple-800 dark:text-purple-200"
            >
              <div className="flex items-center justify-center gap-2">
                <span>Product Groups Projection Columns (12 Month Lines / Boxes Per Group)</span>
                {isEditMode && (
                  <span className="rounded bg-emerald-500 px-1.5 py-0.2 text-[9px] font-bold text-white uppercase tracking-wider">
                    Edit Mode Active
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
            {/* Frozen Col 1: Sales Person */}
            <th
              scope="col"
              className={`sticky left-0 z-40 border-r border-border bg-slate-100 dark:bg-slate-900 px-3 py-2 ${colRepWidth}`}
            >
              1. Sales Person
            </th>

            {/* Frozen Col 2: Month */}
            <th
              scope="col"
              className={`sticky left-[240px] z-40 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
            >
              2. Month (12 Lines)
            </th>

            {/* Product Groups Columns */}
            {productGroups.map((pg) => (
              <th
                key={pg.id}
                scope="col"
                className={`border-r border-border/80 px-2 py-2 text-center bg-purple-50/40 dark:bg-purple-950/20 ${colDataWidth}`}
                title={`${pg.label}${pg.isFeatured ? " - Featured Group" : ""}`}
              >
                <div className="flex items-center justify-center gap-1">
                  <span className="truncate block font-semibold text-purple-950 dark:text-purple-200">
                    {pg.shortLabel || pg.label}
                  </span>
                  {pg.isFeatured && (
                    <span className="text-[10px] text-amber-500 font-bold shrink-0" title="Featured Product Group">
                      ⭐
                    </span>
                  )}
                </div>
              </th>
            ))}

            {/* Monthly Total Across All Groups */}
            <th
              scope="col"
              className={`border-r border-border bg-emerald-50/50 dark:bg-emerald-950/30 px-3 py-2 text-right ${colTotalWidth}`}
            >
              Month Total
            </th>
          </tr>
        </thead>

        {/* Table Body: Each Sales Rep has 12 Months + 1 Rep Subtotal Row = 13 Rows */}
        <tbody className="divide-y divide-border/60">
          {matrices.length === 0 ? (
            <tr>
              <td
                colSpan={2 + productGroups.length + 1}
                className="py-12 text-center text-muted"
              >
                No sales representative projections found.
              </td>
            </tr>
          ) : (
            matrices.map((repMat, rIdx) => {
              const totalLines = repMat.months.length + 1; // 12 months + 1 Rep Total
              const isEven = rIdx % 2 === 0;
              const repBg = isEven
                ? "bg-card hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
                : "bg-surface-muted/30 hover:bg-slate-50/50 dark:hover:bg-slate-800/20";

              return (
                <React.Fragment key={repMat.repId}>
                  {/* 12 Month Lines / Boxes for this Sales Rep */}
                  {repMat.months.map((mRow, mIdx) => {
                    const isFirst = mIdx === 0;

                    return (
                      <tr
                        key={`${repMat.repId}-${mRow.monthKey}`}
                        className={`transition-colors ${repBg}`}
                      >
                        {/* Column 1: Sales Person Name (RowSpan = 13) */}
                        {isFirst && (
                          <td
                            rowSpan={totalLines}
                            className={`sticky left-0 z-20 border-r border-b-2 border-border bg-card dark:bg-card px-3 py-2 font-semibold text-slate-900 dark:text-slate-100 align-top ${colRepWidth}`}
                          >
                            <div className="flex flex-col gap-0.5">
                              <span className="font-semibold text-sm" title={repMat.repName}>
                                {repMat.repName}
                              </span>
                              <span className="text-[10px] text-muted font-normal">
                                12 Months Rep Projection Plan
                              </span>
                            </div>
                          </td>
                        )}

                        {/* Column 2: Month Line (Apr, May, Jun, etc.) */}
                        <td
                          className={`sticky left-[240px] z-20 border-r-2 border-border/90 bg-card dark:bg-card px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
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

                        {/* Product Group Projection Columns for this Month Line */}
                        {productGroups.map((pg) => {
                          const met = mRow.productGroups[pg.id] || { quantity: 0, value: 0 };
                          const selected = isCellSelected(
                            repMat.repId,
                            mRow.monthKey,
                            pg.id,
                          );

                          return (
                            <td
                              key={pg.id}
                              className="border-r border-border/60 p-0"
                            >
                              <ProjectionsPlannerCell
                                metric={met}
                                viewMode={viewMode}
                                density={density}
                                isEditMode={isEditMode}
                                isSelected={selected}
                                onUpdateMetric={(newQty, newVal) =>
                                  onUpdateMetric(
                                    repMat.repId,
                                    mRow.monthKey,
                                    pg.id,
                                    newQty,
                                    newVal,
                                  )
                                }
                                onClick={() =>
                                  onSelectCell({
                                    repName: repMat.repName,
                                    monthLabel: mRow.monthLabel,
                                    productGroupLabel: pg.label,
                                    repId: repMat.repId,
                                    monthKey: mRow.monthKey,
                                    productGroupId: pg.id,
                                    metric: met,
                                  })
                                }
                              />
                            </td>
                          );
                        })}

                        {/* Month Total Across All Product Groups */}
                        <td className={`border-r border-border p-0 bg-slate-50/40 dark:bg-slate-900/40 ${colTotalWidth}`}>
                          <ProjectionsPlannerCell
                            metric={{
                              quantity: mRow.totalQuantity,
                              value: mRow.totalValue,
                            }}
                            viewMode={viewMode}
                            density={density}
                            isTotal
                            isSelected={isCellSelected(
                              repMat.repId,
                              mRow.monthKey,
                              "month-total",
                            )}
                            onClick={() =>
                              onSelectCell({
                                repName: repMat.repName,
                                monthLabel: mRow.monthLabel,
                                productGroupLabel: "Month Total",
                                repId: repMat.repId,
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

                  {/* Rep Annual Total Row */}
                  <tr className="border-b-2 border-border/80 bg-slate-100/70 dark:bg-slate-800/40 font-semibold">
                    <td
                      className={`sticky left-[240px] z-20 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-1 text-2xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
                    >
                      <span className="text-primary font-bold">Rep Total</span>
                    </td>

                    {/* Product Groups Rep Annual Total */}
                    {productGroups.map((pg) => {
                      const met = repMat.annualTotal.productGroups[pg.id] || {
                        quantity: 0,
                        value: 0,
                      };
                      const selected = isCellSelected(
                        repMat.repId,
                        "annual",
                        pg.id,
                      );

                      return (
                        <td
                          key={pg.id}
                          className="border-r border-border/60 p-0 bg-purple-50/20 dark:bg-purple-950/20"
                        >
                          <ProjectionsPlannerCell
                            metric={met}
                            viewMode={viewMode}
                            density={density}
                            isTotal
                            isSelected={selected}
                            onClick={() =>
                              onSelectCell({
                                repName: repMat.repName,
                                monthLabel: "Annual Total",
                                productGroupLabel: pg.label,
                                repId: repMat.repId,
                                monthKey: "annual",
                                productGroupId: pg.id,
                                metric: met,
                              })
                            }
                          />
                        </td>
                      );
                    })}

                    {/* Rep Grand Annual Total */}
                    <td className={`border-r border-border p-0 bg-primary-muted/30 ${colTotalWidth}`}>
                      <ProjectionsPlannerCell
                        metric={{
                          quantity: repMat.annualTotal.totalQuantity,
                          value: repMat.annualTotal.totalValue,
                        }}
                        viewMode={viewMode}
                        density={density}
                        isTotal
                        isSelected={isCellSelected(
                          repMat.repId,
                          "annual",
                          "grand-annual",
                        )}
                        onClick={() =>
                          onSelectCell({
                            repName: repMat.repName,
                            monthLabel: "Annual Total",
                            productGroupLabel: "All Groups Total",
                            repId: repMat.repId,
                            monthKey: "annual",
                            productGroupId: "grand-annual",
                            metric: {
                              quantity: repMat.annualTotal.totalQuantity,
                              value: repMat.annualTotal.totalValue,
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
        {matrices.length > 0 && (
          <tfoot className="sticky bottom-0 z-30 select-none border-t-2 border-border bg-slate-200/95 dark:bg-slate-900/95 font-bold shadow-lg backdrop-blur-xs">
            <tr className="text-xs">
              <td
                className={`sticky left-0 z-40 border-r border-border bg-slate-200 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100 ${colRepWidth}`}
              >
                GRAND TOTAL
              </td>
              <td
                className={`sticky left-[240px] z-40 border-r-2 border-border/90 bg-slate-200 dark:bg-slate-900 px-3 py-2 text-primary shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
              >
                All 12 Months
              </td>

              {/* Product Groups Grand Totals */}
              {productGroups.map((pg) => (
                <td
                  key={pg.id}
                  className={`border-r border-border/80 p-0 ${colDataWidth} bg-purple-100/30 dark:bg-purple-950/30`}
                >
                  <ProjectionsPlannerCell
                    metric={grandTotal.productGroups[pg.id]}
                    viewMode={viewMode}
                    density={density}
                    isTotal
                  />
                </td>
              ))}

              {/* Final Annual Grand Total */}
              <td className={`border-r border-border p-0 bg-emerald-100/50 dark:bg-emerald-950/50 ${colTotalWidth}`}>
                <ProjectionsPlannerCell
                  metric={{
                    quantity: grandTotal.totalQuantity,
                    value: grandTotal.totalValue,
                  }}
                  viewMode={viewMode}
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
