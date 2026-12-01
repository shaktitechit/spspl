import type ExcelJS from "exceljs";
import type {
  MonthColumn,
  PartyReportRow,
  ProductGroupColumn,
  ProjectionMode,
} from "../types/projectionsAchievements.types";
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

export interface ExportPartyPerformanceParams {
  rows: PartyReportRow[];
  months: readonly MonthColumn[];
  productGroups: readonly ProductGroupColumn[];
  financialYear: string;
  projectionMode: ProjectionMode;
  activeMonthKey: string;
  activeMonthLabel: string;
  selectedCity?: string;
  selectedRep?: string;
}

export async function buildPartyPerformanceWorkbook({
  rows,
  months,
  productGroups,
  financialYear,
  projectionMode,
  activeMonthKey,
  activeMonthLabel,
  selectedCity,
  selectedRep,
}: ExportPartyPerformanceParams): Promise<ExcelJS.Workbook> {
  const workbook = await createWorkbook();
  const ws = workbook.addWorksheet("Party Performance");

  const pgCount = productGroups.length;
  const monthStartCol = 4;
  const monthEndCol = 3 + months.length;
  const pgStartCol = monthEndCol + 1;
  const pgEndCol = monthEndCol + pgCount;
  const fyTotalCol = pgEndCol + 1;
  const totalCols = fyTotalCol;

  const isValue = projectionMode === "value";
  const modeLabel = isValue ? "Value (₹) Only" : "Quantity (Qty) Only";
  const bodyNumFmt = getNumFormat(projectionMode, false);
  const totalNumFmt = getNumFormat(projectionMode, true);

  // Set column widths
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 16;
  ws.getColumn(3).width = 22;
  months.forEach((_, idx) => {
    ws.getColumn(monthStartCol + idx).width = 14;
  });
  productGroups.forEach((pg, idx) => {
    ws.getColumn(pgStartCol + idx).width = getProductGroupColWidth(pg.label);
  });
  ws.getColumn(fyTotalCol).width = 16;

  // Rows 1 & 2: Title Banner
  const filterParts = [
    `Metric: ${modeLabel}`,
    `PG Breakdown: ${activeMonthLabel}`,
    selectedCity && selectedCity !== "all" ? `City: ${selectedCity}` : null,
    selectedRep && selectedRep !== "all" ? `Sales Rep: ${selectedRep}` : null,
    `Exported: ${formatExportTimestamp()}`,
  ].filter(Boolean);

  applyTitleBanner(
    ws,
    totalCols,
    `Party Performance Report — FY ${financialYear}`,
    filterParts.join("  |  "),
  );

  // Row 3: Section Group Banner Headers
  const bannerRow = ws.addRow(new Array(totalCols).fill(""));
  bannerRow.height = 24;

  // Cols 1-3
  ws.mergeCells(3, 1, 3, 3);
  bannerRow.getCell(1).value = "PARTY & SALES ASSIGNMENT";
  for (let c = 1; c <= 3; c++) {
    const cell = bannerRow.getCell(c);
    cell.fill = solidFill(EXCEL_COLORS.slateBannerBg);
    cell.font = {
      name: BASE_FONT_FAMILY,
      size: 9.5,
      bold: true,
      color: { argb: EXCEL_COLORS.slateBannerText },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = makeBorder(
      c === 3
        ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
        : {},
    );
  }

  // Cols 4-15: 12 Months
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

  // Product Groups Banner (if any)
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

  // Annual Summary Banner
  const annualBannerCell = bannerRow.getCell(fyTotalCol);
  annualBannerCell.value = "ANNUAL SUMMARY";
  annualBannerCell.fill = solidFill(EXCEL_COLORS.emeraldBannerBg);
  annualBannerCell.font = {
    name: BASE_FONT_FAMILY,
    size: 9.5,
    bold: true,
    color: { argb: EXCEL_COLORS.emeraldBannerText },
  };
  annualBannerCell.alignment = { vertical: "middle", horizontal: "center" };
  annualBannerCell.border = makeBorder();

  // Row 4: Detailed Column Headers
  const headerValues: string[] = [
    "1. Party Name",
    "2. City",
    "3. Sales Person",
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
      ...(c === 3 || c === monthEndCol || (pgCount > 0 && c === pgEndCol)
        ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
        : {}),
    });
  }

  // Track Grand Totals across exported rows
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

  // Body Rows: per Party block (repCount sales rows + Party Total + Projected Total)
  rows.forEach((row, rIdx) => {
    const startRowNum = ws.rowCount + 1;
    const isEven = rIdx % 2 === 0;
    const baseBg = isEven ? EXCEL_COLORS.white : EXCEL_COLORS.zebraBg;

    // Accumulate grand totals
    months.forEach((m) => {
      const met = row.partyTotal.monthly[m.key];
      grandMonthlyAch[m.key] += getMetricNumber(met, projectionMode);
      grandMonthlyProj[m.key] += getProjectedNumber(met, projectionMode);
    });
    productGroups.forEach((pg) => {
      const met =
        activeMonthKey === "all"
          ? row.partyTotal.productGroups[pg.id]
          : (row.partyTotal.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
            row.partyTotal.productGroups[pg.id]);
      grandPgAch[pg.id] += getMetricNumber(met, projectionMode);
      grandPgProj[pg.id] += getProjectedNumber(met, projectionMode);
    });
    grandTotalAch += isValue
      ? row.partyTotal.totalValue
      : row.partyTotal.totalQuantity;
    grandTotalProj += isValue
      ? row.partyTotal.projectedTotalValue || 0
      : row.partyTotal.projectedTotalQuantity || 0;

    // 1) Sales Person lines
    row.salesPersons.forEach((sp, spIdx) => {
      const isFirst = spIdx === 0;
      const lineValues: (string | number)[] = [
        isFirst ? row.partyName : "",
        isFirst ? row.city : "",
        sp.salesPersonName,
        ...months.map((m) => getMetricNumber(sp.monthly[m.key], projectionMode)),
        ...productGroups.map((pg) => {
          const met =
            activeMonthKey === "all"
              ? sp.productGroups[pg.id]
              : (sp.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
                sp.productGroups[pg.id]);
          return getMetricNumber(met, projectionMode);
        }),
        isValue ? sp.totalValue : sp.totalQuantity,
      ];

      const xlRow = ws.addRow(lineValues);
      xlRow.height = 20;

      for (let c = 1; c <= totalCols; c++) {
        const cell = xlRow.getCell(c);
        const isMonthCol = c >= monthStartCol && c <= monthEndCol;
        const monthObj = isMonthCol ? months[c - monthStartCol] : undefined;
        const isActiveMonth = monthObj?.key === activeMonthKey;
        const isPgCol = pgCount > 0 && c >= pgStartCol && c <= pgEndCol;
        const isFyCol = c === fyTotalCol;
        const isNumeric = c >= monthStartCol;

        let fillArgb: string = baseBg;
        if (c <= 3) fillArgb = EXCEL_COLORS.white;
        else if (isActiveMonth) fillArgb = EXCEL_COLORS.activeMonthCellBg;
        else if (isPgCol) fillArgb = EXCEL_COLORS.purpleCellBg;
        else if (isFyCol) fillArgb = EXCEL_COLORS.slateTotalCellBg;

        const numVal = typeof cell.value === "number" ? cell.value : 0;
        const isHighVal = isValue && isNumeric && !isFyCol && numVal > 1_000_000;

        cell.fill = solidFill(fillArgb);
        cell.font = {
          name: BASE_FONT_FAMILY,
          size: 10,
          bold: isFyCol || isHighVal,
          color: {
            argb: isFyCol
              ? EXCEL_COLORS.primaryText
              : isHighVal
                ? EXCEL_COLORS.highValueText
                : c === 3
                  ? EXCEL_COLORS.bodyText
                  : EXCEL_COLORS.darkText,
          },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: isNumeric ? "right" : "left",
        };
        if (isNumeric) {
          cell.numFmt = isFyCol ? totalNumFmt : bodyNumFmt;
        }
        cell.border = makeBorder(
          c === 3 || c === monthEndCol || (pgCount > 0 && c === pgEndCol)
            ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
            : {},
        );
      }
    });

    // 2) Party Total Row (Indigo accent)
    const partyTotalValues: (string | number)[] = [
      "",
      "",
      "PARTY TOTAL",
      ...months.map((m) =>
        getMetricNumber(row.partyTotal.monthly[m.key], projectionMode),
      ),
      ...productGroups.map((pg) => {
        const met =
          activeMonthKey === "all"
            ? row.partyTotal.productGroups[pg.id]
            : (row.partyTotal.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
              row.partyTotal.productGroups[pg.id]);
        return getMetricNumber(met, projectionMode);
      }),
      isValue ? row.partyTotal.totalValue : row.partyTotal.totalQuantity,
    ];
    const partyTotalRow = ws.addRow(partyTotalValues);
    partyTotalRow.height = 22;

    for (let c = 3; c <= totalCols; c++) {
      const cell = partyTotalRow.getCell(c);
      const isMonthCol = c >= monthStartCol && c <= monthEndCol;
      const monthObj = isMonthCol ? months[c - monthStartCol] : undefined;
      const isActiveMonth = monthObj?.key === activeMonthKey;
      const isFyCol = c === fyTotalCol;
      const isNumeric = c >= monthStartCol;

      let fillArgb: string = EXCEL_COLORS.indigoRowBg;
      if (c === 3 || isFyCol) fillArgb = EXCEL_COLORS.indigoLabelBg;
      else if (isActiveMonth) fillArgb = EXCEL_COLORS.blueBannerBg;

      cell.fill = solidFill(fillArgb);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: EXCEL_COLORS.indigoText },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumeric ? "right" : "left",
      };
      if (isNumeric) {
        cell.numFmt = totalNumFmt;
      }
      cell.border = makeBorder({
        top: { style: "medium", color: { argb: EXCEL_COLORS.indigoAccent } },
        ...(c === 3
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

    // 3) Projected Total Row (Amber accent)
    const projTotalValues: (string | number)[] = [
      "",
      "",
      "PROJECTED TOTAL",
      ...months.map((m) =>
        getProjectedNumber(row.partyTotal.monthly[m.key], projectionMode),
      ),
      ...productGroups.map((pg) => {
        const met =
          activeMonthKey === "all"
            ? row.partyTotal.productGroups[pg.id]
            : (row.partyTotal.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
              row.partyTotal.productGroups[pg.id]);
        return getProjectedNumber(met, projectionMode);
      }),
      isValue
        ? row.partyTotal.projectedTotalValue || 0
        : row.partyTotal.projectedTotalQuantity || 0,
    ];
    const projRow = ws.addRow(projTotalValues);
    projRow.height = 21;

    for (let c = 3; c <= totalCols; c++) {
      const cell = projRow.getCell(c);
      const isFyCol = c === fyTotalCol;
      const isNumeric = c >= monthStartCol;

      let fillArgb: string = EXCEL_COLORS.amberRowBg;
      if (c === 3) fillArgb = EXCEL_COLORS.amberLabelBg;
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
      if (isNumeric) {
        cell.numFmt = totalNumFmt;
      }
      cell.border = makeBorder({
        bottom: { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } },
        ...(c === 3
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

    // Vertically merge Party Name (Col 1) and City (Col 2) across this party's rows
    const endRowNum = ws.rowCount;
    if (endRowNum > startRowNum) {
      ws.mergeCells(startRowNum, 1, endRowNum, 1);
      ws.mergeCells(startRowNum, 2, endRowNum, 2);
    }

    const partyCell = ws.getCell(startRowNum, 1);
    partyCell.fill = solidFill(EXCEL_COLORS.white);
    partyCell.font = {
      name: BASE_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.darkText },
    };
    partyCell.alignment = { vertical: "top", horizontal: "left", wrapText: true };

    const cityCell = ws.getCell(startRowNum, 2);
    cityCell.fill = solidFill(EXCEL_COLORS.white);
    cityCell.font = {
      name: BASE_FONT_FAMILY,
      size: 10,
      color: { argb: EXCEL_COLORS.mutedText },
    };
    cityCell.alignment = { vertical: "top", horizontal: "left", wrapText: true };

    // Apply strong bottom border on the merged cells' bottom row
    for (let r = startRowNum; r <= endRowNum; r++) {
      ws.getCell(r, 1).border = makeBorder({
        bottom:
          r === endRowNum
            ? { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } }
            : undefined,
      });
      ws.getCell(r, 2).border = makeBorder({
        bottom:
          r === endRowNum
            ? { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } }
            : undefined,
      });
    }
  });

  // Footer Rows (when rows exist)
  if (rows.length > 0) {
    // Footer 1: GRAND TOTAL (ACHIEVED) - Dark Slate
    const grandAchValues: (string | number)[] = [
      "GRAND TOTAL (ACHIEVED)",
      "All Cities",
      "Party Total (Achieved)",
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
          argb:
            c === 3 || isNumeric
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

    // Footer 2: PROJECTED TOTAL - Purple tint
    const grandProjValues: (string | number)[] = [
      "PROJECTED TOTAL",
      "All Cities",
      "Projected Total",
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
      if (c <= 3) fillArgb = EXCEL_COLORS.grandProjLabelBg;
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
        ...(c === 3 || c === monthEndCol || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }
  }

  applySheetLayout(ws, 3, 4);
  return workbook;
}

export async function exportPartyPerformanceExcel(
  params: ExportPartyPerformanceParams,
): Promise<void> {
  const workbook = await buildPartyPerformanceWorkbook(params);
  const unitLabel = params.projectionMode === "value" ? "Value" : "Qty";
  const safeMonth = params.activeMonthLabel.replace(/\s+/g, "_");
  await downloadWorkbook(
    workbook,
    `Party_Performance_${params.financialYear}_${unitLabel}_PG_${safeMonth}.xlsx`,
  );
}
