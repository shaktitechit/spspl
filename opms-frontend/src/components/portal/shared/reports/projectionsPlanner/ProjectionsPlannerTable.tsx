"use client";

import React, { useMemo } from "react";
import type {
  ProductGroupColumn,
  MetricViewMode,
  GridDensity,
  CellMetric,
} from "../types/projectionsAchievements.types";
import type {
  Party3DProjectionMatrix,
  SelectedPlannerCellInfo,
} from "../types/projectionsPlanner.types";
import { ProjectionsPlannerCell } from "./ProjectionsPlannerCell";
import { formatINR } from "../components/SheetCell";

interface ProjectionsPlannerTableProps {
  matrices: Party3DProjectionMatrix[];
  productGroups: readonly ProductGroupColumn[];
  viewMode: MetricViewMode;
  density: GridDensity;
  isEditMode: boolean;
  selectedCell: SelectedPlannerCellInfo | null;
  onSelectCell: (info: SelectedPlannerCellInfo) => void;
  onUpdateMetric: (
    partyId: string,
    monthKey: string,
    productGroupId: string,
    newQty: number,
    newValue: number,
  ) => void;
}

export function ProjectionsPlannerTable({
  matrices,
  productGroups,
  viewMode,
  density,
  isEditMode,
  selectedCell,
  onSelectCell,
  onUpdateMetric,
}: ProjectionsPlannerTableProps) {
  const isCompact = density === "compact";

  // Compute Grand Totals across all parties for each Product Group and Month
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
  const colPartyWidth = "w-[210px] min-w-[210px] max-w-[210px]";
  const colCityWidth = "w-[110px] min-w-[110px] max-w-[110px]";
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
              Account &amp; Month (3D Mapping Rows)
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
              className={`sticky left-[210px] z-40 border-r border-border bg-slate-100 dark:bg-slate-900 px-3 py-2 ${colCityWidth}`}
            >
              2. City
            </th>

            {/* Frozen Col 3: Month */}
            <th
              scope="col"
              className={`sticky left-[320px] z-40 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
            >
              3. Month (12 Lines)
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

        {/* Table Body: Each Party has 12 Months + 1 Party Subtotal Row = 13 Rows */}
        <tbody className="divide-y divide-border/60">
          {matrices.length === 0 ? (
            <tr>
              <td
                colSpan={3 + productGroups.length + 1}
                className="py-12 text-center text-muted"
              >
                No party projections found.
              </td>
            </tr>
          ) : (
            matrices.map((partyMat, pIdx) => {
              const totalLines = partyMat.months.length + 1; // 12 months + 1 Party Total
              const isEven = pIdx % 2 === 0;
              const partyBg = isEven
                ? "bg-card hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
                : "bg-surface-muted/30 hover:bg-slate-50/50 dark:hover:bg-slate-800/20";

              return (
                <React.Fragment key={partyMat.partyId}>
                  {/* 12 Month Lines / Boxes for this Party */}
                  {partyMat.months.map((mRow, mIdx) => {
                    const isFirst = mIdx === 0;

                    return (
                      <tr
                        key={`${partyMat.partyId}-${mRow.monthKey}`}
                        className={`transition-colors ${partyBg}`}
                      >
                        {/* Column 1: Party Name (RowSpan = 13) */}
                        {isFirst && (
                          <td
                            rowSpan={totalLines}
                            className={`sticky left-0 z-20 border-r border-b-2 border-border bg-card dark:bg-card px-3 py-2 font-semibold text-slate-900 dark:text-slate-100 align-top ${colPartyWidth}`}
                          >
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-start gap-1">
                                <span className="line-clamp-2" title={partyMat.partyName}>
                                  {partyMat.partyName}
                                </span>
                                {partyMat.isFeatured && (
                                  <span
                                    className="inline-flex items-center px-1 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shadow-2xs shrink-0"
                                    title="Featured Party"
                                  >
                                    ⭐
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-muted font-normal">
                                12 Months Projection Plan
                              </span>
                            </div>
                          </td>
                        )}

                        {/* Column 2: City (RowSpan = 13) */}
                        {isFirst && (
                          <td
                            rowSpan={totalLines}
                            className={`sticky left-[210px] z-20 border-r border-b-2 border-border bg-card dark:bg-card px-3 py-2 text-muted align-top text-xs ${colCityWidth}`}
                          >
                            <span className="truncate block" title={partyMat.city}>
                              {partyMat.city}
                            </span>
                          </td>
                        )}

                        {/* Column 3: Month Line (Apr, May, Jun, etc.) */}
                        <td
                          className={`sticky left-[320px] z-20 border-r-2 border-border/90 bg-card dark:bg-card px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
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
                            partyMat.partyId,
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
                                    partyMat.partyId,
                                    mRow.monthKey,
                                    pg.id,
                                    newQty,
                                    newVal,
                                  )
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
                  <tr className="border-b-2 border-border/80 bg-slate-100/70 dark:bg-slate-800/40 font-semibold">
                    <td
                      className={`sticky left-[320px] z-20 border-r-2 border-border/90 bg-slate-100 dark:bg-slate-900 px-3 py-1 text-2xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
                    >
                      <span className="text-primary font-bold">Party Total</span>
                    </td>

                    {/* Product Groups Party Annual Total */}
                    {productGroups.map((pg) => {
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
                    })}

                    {/* Party Grand Annual Total */}
                    <td className={`border-r border-border p-0 bg-primary-muted/30 ${colTotalWidth}`}>
                      <ProjectionsPlannerCell
                        metric={{
                          quantity: partyMat.annualTotal.totalQuantity,
                          value: partyMat.annualTotal.totalValue,
                        }}
                        viewMode={viewMode}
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
        {matrices.length > 0 && (
          <tfoot className="sticky bottom-0 z-30 select-none border-t-2 border-border bg-slate-200/95 dark:bg-slate-900/95 font-bold shadow-lg backdrop-blur-xs">
            <tr className="text-xs">
              <td
                className={`sticky left-0 z-40 border-r border-border bg-slate-200 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100 ${colPartyWidth}`}
              >
                GRAND TOTAL
              </td>
              <td
                className={`sticky left-[210px] z-40 border-r border-border bg-slate-200 dark:bg-slate-900 px-3 py-2 text-muted ${colCityWidth}`}
              >
                All Cities
              </td>
              <td
                className={`sticky left-[320px] z-40 border-r-2 border-border/90 bg-slate-200 dark:bg-slate-900 px-3 py-2 text-primary shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] ${colMonthWidth}`}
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
