import type ExcelJS from "exceljs";
import type {
  MonthColumn,
  ProductGroupColumn,
  ProjectionMode,
} from "../types/projectionsAchievements.types";
import type { RepPerformanceRow } from "../types/repReports.types";
import {
  BASE_FONT_FAMILY,
  EXCEL_COLORS,
  applySheetLayout,
  applyTitleBanner,
  createWorkbook,
  downloadWorkbook,
  formatExportTimestamp,
  getMetricNumber,
  getNumFormat,
  getProductGroupColWidth,
  getProjectedNumber,
  makeBorder,
  solidFill,
} from "./excelStyles";

export interface ExportRepPerformanceParams {
  rows: RepPerformanceRow[];
  months: readonly MonthColumn[];
  productGroups: readonly ProductGroupColumn[];
  financialYear: string;
  projectionMode: ProjectionMode;
  activeMonthKey: string;
  activeMonthLabel: string;
}

export async function buildRepPerformanceWorkbook({
  rows,
  months,
  productGroups,
  financialYear,
  projectionMode,
  activeMonthKey,
  activeMonthLabel,
}: ExportRepPerformanceParams): Promise<ExcelJS.Workbook> {
  const workbook = await createWorkbook();
  const ws = workbook.addWorksheet("Sales Rep Performance");

  const pgCount = productGroups.length;
  const monthStartCol = 2;
  const monthEndCol = 1 + months.length;
  const pgStartCol = monthEndCol + 1;
  const pgEndCol = monthEndCol + pgCount;
  const fyTotalCol = pgEndCol + 1;
  const totalCols = fyTotalCol;

  const isValue = projectionMode === "value";
  const modeLabel = isValue ? "Value (₹) Only" : "Quantity (Qty) Only";
  const bodyNumFmt = getNumFormat(projectionMode, false);
  const totalNumFmt = getNumFormat(projectionMode, true);

  // Column widths
  ws.getColumn(1).width = 30;
  months.forEach((_, idx) => {
    ws.getColumn(monthStartCol + idx).width = 14;
  });
  productGroups.forEach((pg, idx) => {
    ws.getColumn(pgStartCol + idx).width = getProductGroupColWidth(pg.label);
  });
  ws.getColumn(fyTotalCol).width = 16;

  // Rows 1 & 2: Title Banner
  applyTitleBanner(
    ws,
    totalCols,
    `Sales Rep Performance Report — FY ${financialYear}`,
    [
      `Metric: ${modeLabel}`,
      `PG Breakdown: ${activeMonthLabel}`,
      `Representatives: ${rows.length}`,
      `Exported: ${formatExportTimestamp()}`,
    ].join("  |  "),
  );

  // Row 3: Section Banners
  const bannerRow = ws.addRow(new Array(totalCols).fill(""));
  bannerRow.height = 24;

  const col1Banner = bannerRow.getCell(1);
  col1Banner.value = "SALES PERSON";
  col1Banner.fill = solidFill(EXCEL_COLORS.slateBannerBg);
  col1Banner.font = {
    name: BASE_FONT_FAMILY,
    size: 9.5,
    bold: true,
    color: { argb: EXCEL_COLORS.slateBannerText },
  };
  col1Banner.alignment = { vertical: "middle", horizontal: "center" };
  col1Banner.border = makeBorder({
    right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } },
  });

  ws.mergeCells(3, monthStartCol, 3, monthEndCol);
  bannerRow.getCell(monthStartCol).value =
    "12 MONTHS PERFORMANCE (FINANCIAL YEAR)";
  for (let c = monthStartCol; c <= monthEndCol; c++) {
    const cell = bannerRow.getCell(c);
    cell.fill = solidFill(EXCEL_COLORS.blueBannerBg);
    cell.font = {
      name: BASE_FONT_FAMILY,
      size: 9.5,
      bold: true,
      color: { argb: EXCEL_COLORS.blueBannerText },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = makeBorder(
      c === monthEndCol
        ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
        : {},
    );
  }

  if (pgCount > 0) {
    ws.mergeCells(3, pgStartCol, 3, pgEndCol);
    bannerRow.getCell(pgStartCol).value =
      `PRODUCT GROUPS BREAKDOWN (SHOWING: ${activeMonthLabel.toUpperCase()})`;
    for (let c = pgStartCol; c <= pgEndCol; c++) {
      const cell = bannerRow.getCell(c);
      cell.fill = solidFill(EXCEL_COLORS.purpleBannerBg);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 9.5,
        bold: true,
        color: { argb: EXCEL_COLORS.purpleBannerText },
      };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = makeBorder(
        c === pgEndCol
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {},
      );
    }
  }

  const annualBanner = bannerRow.getCell(fyTotalCol);
  annualBanner.value = "ANNUAL SUMMARY";
  annualBanner.fill = solidFill(EXCEL_COLORS.emeraldBannerBg);
  annualBanner.font = {
    name: BASE_FONT_FAMILY,
    size: 9.5,
    bold: true,
    color: { argb: EXCEL_COLORS.emeraldBannerText },
  };
  annualBanner.alignment = { vertical: "middle", horizontal: "center" };
  annualBanner.border = makeBorder();

  // Row 4: Detailed Column Headers
  const headerValues: string[] = [
    "1. Sales Person / Metric Row",
    ...months.map((m) => `${m.label} (${m.quarter})`),
    ...productGroups.map((pg) => pg.label),
    "FY Total",
  ];
  const headerRow = ws.addRow(headerValues);
  headerRow.height = pgCount > 0 ? 34 : 24;

  for (let c = 1; c <= totalCols; c++) {
    const cell = headerRow.getCell(c);
    const isMonthCol = c >= monthStartCol && c <= monthEndCol;
    const monthObj = isMonthCol ? months[c - monthStartCol] : undefined;
    const isActiveMonth = monthObj?.key === activeMonthKey;
    const isPgCol = pgCount > 0 && c >= pgStartCol && c <= pgEndCol;
    const isFyCol = c === fyTotalCol;

    let fillArgb: string = EXCEL_COLORS.slateHeaderBg;
    let fontArgb: string = EXCEL_COLORS.slateHeaderText;
    let horizontal: "left" | "center" | "right" = "left";

    if (isActiveMonth) {
      fillArgb = EXCEL_COLORS.blueActiveHeaderBg;
      fontArgb = EXCEL_COLORS.blueActiveHeaderText;
      horizontal = "center";
    } else if (isMonthCol) {
      horizontal = "center";
    } else if (isPgCol) {
      fillArgb = EXCEL_COLORS.purpleHeaderBg;
      fontArgb = EXCEL_COLORS.purpleHeaderText;
      horizontal = "center";
    } else if (isFyCol) {
      fillArgb = EXCEL_COLORS.emeraldHeaderBg;
      fontArgb = EXCEL_COLORS.emeraldHeaderText;
      horizontal = "right";
    }

    cell.fill = solidFill(fillArgb);
    cell.font = {
      name: BASE_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: fontArgb },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal,
      wrapText: isPgCol,
    };
    cell.border = makeBorder({
      bottom: { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } },
      ...(c === 1 || c === monthEndCol || (pgCount > 0 && c === pgEndCol)
        ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
        : {}),
    });
  }

  // Grand Total accumulators
  const grandMonthlyAch: Record<string, number> = {};
  const grandMonthlyProj: Record<string, number> = {};
  const grandPgAch: Record<string, number> = {};
  const grandPgProj: Record<string, number> = {};
  let grandTotalAch = 0;
  let grandTotalProj = 0;

  months.forEach((m) => {
    grandMonthlyAch[m.key] = 0;
    grandMonthlyProj[m.key] = 0;
  });
  productGroups.forEach((pg) => {
    grandPgAch[pg.id] = 0;
    grandPgProj[pg.id] = 0;
  });

  // Body Rows: 2 rows per Sales Rep (Achieved + Projected Total)
  rows.forEach((rep, rIdx) => {
    const isEven = rIdx % 2 === 0;
    const baseBg = isEven ? EXCEL_COLORS.white : EXCEL_COLORS.zebraBg;
    const repLabel = rep.department
      ? `${rep.repName} (${rep.department.replace(/_/g, " ").toUpperCase()})`
      : rep.repName;

    months.forEach((m) => {
      const met = rep.monthly[m.key];
      grandMonthlyAch[m.key] += getMetricNumber(met, projectionMode);
      grandMonthlyProj[m.key] += getProjectedNumber(met, projectionMode);
    });
    productGroups.forEach((pg) => {
      const met =
        activeMonthKey === "all"
          ? rep.productGroups[pg.id]
          : (rep.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
            rep.productGroups[pg.id]);
      grandPgAch[pg.id] += getMetricNumber(met, projectionMode);
      grandPgProj[pg.id] += getProjectedNumber(met, projectionMode);
    });
    grandTotalAch += isValue ? rep.totalValue : rep.totalQuantity;
    grandTotalProj += isValue
      ? rep.projectedTotalValue || 0
      : rep.projectedTotalQuantity || 0;

    // Row 1: Achieved
    const achValues: (string | number)[] = [
      `${repLabel} — Achieved`,
      ...months.map((m) => getMetricNumber(rep.monthly[m.key], projectionMode)),
      ...productGroups.map((pg) => {
        const met =
          activeMonthKey === "all"
            ? rep.productGroups[pg.id]
            : (rep.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
              rep.productGroups[pg.id]);
        return getMetricNumber(met, projectionMode);
      }),
      isValue ? rep.totalValue : rep.totalQuantity,
    ];
    const achRow = ws.addRow(achValues);
    achRow.height = 22;

    for (let c = 1; c <= totalCols; c++) {
      const cell = achRow.getCell(c);
      const isMonthCol = c >= monthStartCol && c <= monthEndCol;
      const monthObj = isMonthCol ? months[c - monthStartCol] : undefined;
      const isActiveMonth = monthObj?.key === activeMonthKey;
      const isPgCol = pgCount > 0 && c >= pgStartCol && c <= pgEndCol;
      const isFyCol = c === fyTotalCol;
      const isNumeric = c >= monthStartCol;

      let fillArgb: string = baseBg;
      if (c === 1) fillArgb = EXCEL_COLORS.white;
      else if (isActiveMonth) fillArgb = EXCEL_COLORS.activeMonthCellBg;
      else if (isPgCol) fillArgb = EXCEL_COLORS.purpleCellBg;
      else if (isFyCol) fillArgb = EXCEL_COLORS.slateTotalCellBg;

      const numVal = typeof cell.value === "number" ? cell.value : 0;
      const isHighVal = isValue && isNumeric && !isFyCol && numVal > 1_000_000;

      cell.fill = solidFill(fillArgb);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 10,
        bold: c === 1 || isFyCol || isHighVal,
        color: {
          argb: isFyCol
            ? EXCEL_COLORS.primaryText
            : isHighVal
              ? EXCEL_COLORS.highValueText
              : EXCEL_COLORS.darkText,
        },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumeric ? "right" : "left",
        wrapText: c === 1,
      };
      if (isNumeric) {
        cell.numFmt = isFyCol ? totalNumFmt : bodyNumFmt;
      }
      cell.border = makeBorder({
        ...(c === 1
          ? {
              left: { style: "medium", color: { argb: EXCEL_COLORS.indigoAccent } },
              right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } },
            }
          : {}),
        ...(c === monthEndCol || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }

    // Row 2: Projected Total (Amber accent)
    const projValues: (string | number)[] = [
      "   Sales Person Projected Total",
      ...months.map((m) =>
        getProjectedNumber(rep.monthly[m.key], projectionMode),
      ),
      ...productGroups.map((pg) => {
        const met =
          activeMonthKey === "all"
            ? rep.productGroups[pg.id]
            : (rep.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
              rep.productGroups[pg.id]);
        return getProjectedNumber(met, projectionMode);
      }),
      isValue ? rep.projectedTotalValue : rep.projectedTotalQuantity,
    ];
    const projRow = ws.addRow(projValues);
    projRow.height = 21;

    for (let c = 1; c <= totalCols; c++) {
      const cell = projRow.getCell(c);
      const isFyCol = c === fyTotalCol;
      const isNumeric = c >= monthStartCol;

      let fillArgb: string = EXCEL_COLORS.amberRowBg;
      if (c === 1) fillArgb = EXCEL_COLORS.amberLabelBg;
      else if (isFyCol) fillArgb = EXCEL_COLORS.amberTotalBg;

      cell.fill = solidFill(fillArgb);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 10,
        bold: true,
        italic: true,
        color: { argb: EXCEL_COLORS.amberText },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumeric ? "right" : "left",
      };
      if (isNumeric) cell.numFmt = totalNumFmt;
      cell.border = makeBorder({
        bottom: { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } },
        ...(c === 1
          ? {
              left: { style: "medium", color: { argb: EXCEL_COLORS.amberAccent } },
              right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } },
            }
          : {}),
        ...(c === monthEndCol || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }
  });

  // Footer Rows
  if (rows.length > 0) {
    // Grand Total (Achieved)
    const grandAchValues: (string | number)[] = [
      "GRAND TOTAL (ACHIEVED)",
      ...months.map((m) => grandMonthlyAch[m.key]),
      ...productGroups.map((pg) => grandPgAch[pg.id]),
      grandTotalAch,
    ];
    const grandAchRow = ws.addRow(grandAchValues);
    grandAchRow.height = 24;

    for (let c = 1; c <= totalCols; c++) {
      const cell = grandAchRow.getCell(c);
      const isMonthCol = c >= monthStartCol && c <= monthEndCol;
      const monthObj = isMonthCol ? months[c - monthStartCol] : undefined;
      const isActiveMonth = monthObj?.key === activeMonthKey;
      const isPgCol = pgCount > 0 && c >= pgStartCol && c <= pgEndCol;
      const isFyCol = c === fyTotalCol;
      const isNumeric = c >= monthStartCol;

      let fillArgb: string = EXCEL_COLORS.grandDarkBg;
      if (isActiveMonth) fillArgb = EXCEL_COLORS.grandDarkActiveMonthBg;
      else if (isPgCol) fillArgb = EXCEL_COLORS.grandDarkPgBg;
      else if (isFyCol) fillArgb = EXCEL_COLORS.grandDarkFinalBg;

      cell.fill = solidFill(fillArgb);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 10,
        bold: true,
        color: {
          argb: isNumeric
            ? EXCEL_COLORS.grandDarkEmeraldText
            : EXCEL_COLORS.titleText,
        },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumeric ? "right" : "left",
      };
      if (isNumeric) cell.numFmt = totalNumFmt;
      cell.border = makeBorder(
        {
          top: { style: "medium", color: { argb: EXCEL_COLORS.grandDarkBorder } },
        },
        EXCEL_COLORS.grandDarkBorder,
      );
    }

    // Projected Grand Total
    const grandProjValues: (string | number)[] = [
      "PROJECTED GRAND TOTAL",
      ...months.map((m) => grandMonthlyProj[m.key]),
      ...productGroups.map((pg) => grandPgProj[pg.id]),
      grandTotalProj,
    ];
    const grandProjRow = ws.addRow(grandProjValues);
    grandProjRow.height = 23;

    for (let c = 1; c <= totalCols; c++) {
      const cell = grandProjRow.getCell(c);
      const isFyCol = c === fyTotalCol;
      const isNumeric = c >= monthStartCol;

      let fillArgb: string = EXCEL_COLORS.grandProjRowBg;
      if (c === 1) fillArgb = EXCEL_COLORS.grandProjLabelBg;
      else if (isFyCol) fillArgb = EXCEL_COLORS.grandProjFinalBg;

      cell.fill = solidFill(fillArgb);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 10,
        bold: true,
        italic: isNumeric,
        color: {
          argb: isNumeric ? EXCEL_COLORS.amberText : EXCEL_COLORS.grandProjText,
        },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumeric ? "right" : "left",
      };
      if (isNumeric) cell.numFmt = totalNumFmt;
      cell.border = makeBorder({
        bottom: { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } },
        ...(c === 1 || c === monthEndCol || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }
  }

  applySheetLayout(ws, 1, 4);
  return workbook;
}

export async function exportRepPerformanceExcel(
  params: ExportRepPerformanceParams,
): Promise<void> {
  const workbook = await buildRepPerformanceWorkbook(params);
  const unitLabel = params.projectionMode === "value" ? "Value" : "Qty";
  const safeMonth = params.activeMonthLabel.replace(/\s+/g, "_");
  await downloadWorkbook(
    workbook,
    `SalesRep_Performance_${params.financialYear}_${unitLabel}_PG_${safeMonth}.xlsx`,
  );
}
