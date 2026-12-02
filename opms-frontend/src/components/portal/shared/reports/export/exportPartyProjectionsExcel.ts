import type ExcelJS from "exceljs";
import type {
  ProductGroupColumn,
  ProjectionMode,
  ProjectionDataType,
  ProjectionGstMode,
} from "../types/projectionsAchievements.types";
import type { Party3DProjectionMatrix } from "../types/projectionsPlanner.types";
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
  makeBorder,
  solidFill,
} from "./excelStyles";

export interface ExportPartyProjectionsParams {
  matrices: Party3DProjectionMatrix[];
  productGroups: readonly ProductGroupColumn[];
  financialYear: string;
  projectionMode: ProjectionMode;
  dataType?: ProjectionDataType;
  gstMode?: ProjectionGstMode;
  selectedCity?: string;
}

export async function buildPartyProjectionsWorkbook({
  matrices,
  productGroups,
  financialYear,
  projectionMode,
  dataType = "approved",
  gstMode = "with_gst",
  selectedCity,
}: ExportPartyProjectionsParams): Promise<ExcelJS.Workbook> {
  const workbook = await createWorkbook();
  const ws = workbook.addWorksheet("Party Projections");

  const pgCount = productGroups.length;
  const pgStartCol = 4;
  const pgEndCol = 3 + pgCount;
  const monthTotalCol = pgEndCol + 1;
  const totalCols = monthTotalCol;

  const isValue = projectionMode === "value";
  const modeLabel = isValue ? "Value (₹)" : "Quantity (Qty)";
  const bodyNumFmt = getNumFormat(projectionMode, false);
  const totalNumFmt = getNumFormat(projectionMode, true);

  // Set column widths
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 16;
  ws.getColumn(3).width = 16;
  productGroups.forEach((pg, idx) => {
    ws.getColumn(pgStartCol + idx).width = getProductGroupColWidth(pg.label);
  });
  ws.getColumn(monthTotalCol).width = 16;

  // Rows 1 & 2: Title Banner
  const dataTypeLabel = dataType === "billed" ? "Billed" : "Approved";
  const gstLabel = gstMode === "without_gst" ? "Without GST" : "With GST";
  const filterParts = [
    `Target Basis: ${modeLabel}`,
    `Data Type: ${dataTypeLabel}`,
    isValue ? `GST: ${gstLabel}` : null,
    selectedCity && selectedCity !== "all" ? `City: ${selectedCity}` : null,
    `Parties: ${matrices.length}`,
    `Exported: ${formatExportTimestamp()}`,
  ].filter(Boolean);

  applyTitleBanner(
    ws,
    totalCols,
    `Party Projections Planner — FY ${financialYear}`,
    filterParts.join("  |  "),
  );

  // Row 3: Section Banners
  const bannerRow = ws.addRow(new Array(totalCols).fill(""));
  bannerRow.height = 24;

  ws.mergeCells(3, 1, 3, 3);
  bannerRow.getCell(1).value = "ACCOUNT & MONTH (12-MONTH PLAN)";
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

  if (pgCount > 0) {
    ws.mergeCells(3, pgStartCol, 3, pgEndCol);
    bannerRow.getCell(pgStartCol).value =
      `PRODUCT GROUPS PROJECTION COLUMNS (${isValue ? "VALUE IN ₹" : "QUANTITY"})`;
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

  const totalBannerCell = bannerRow.getCell(monthTotalCol);
  totalBannerCell.value = "MONTHLY TOTAL";
  totalBannerCell.fill = solidFill(EXCEL_COLORS.emeraldBannerBg);
  totalBannerCell.font = {
    name: BASE_FONT_FAMILY,
    size: 9.5,
    bold: true,
    color: { argb: EXCEL_COLORS.emeraldBannerText },
  };
  totalBannerCell.alignment = { vertical: "middle", horizontal: "center" };
  totalBannerCell.border = makeBorder();

  // Row 4: Detailed Column Headers
  const headerValues: string[] = [
    "1. Party Name",
    "2. City",
    "3. Month (12 Lines)",
    ...productGroups.map((pg) => pg.label),
    "Month Total",
  ];
  const headerRow = ws.addRow(headerValues);
  headerRow.height = pgCount > 0 ? 34 : 24;

  for (let c = 1; c <= totalCols; c++) {
    const cell = headerRow.getCell(c);
    const isPgCol = pgCount > 0 && c >= pgStartCol && c <= pgEndCol;
    const isTotalCol = c === monthTotalCol;

    let fillArgb: string = EXCEL_COLORS.slateHeaderBg;
    let fontArgb: string = EXCEL_COLORS.slateHeaderText;
    let horizontal: "left" | "center" | "right" = "left";

    if (isPgCol) {
      fillArgb = EXCEL_COLORS.purpleHeaderBg;
      fontArgb = EXCEL_COLORS.purpleHeaderText;
      horizontal = "center";
    } else if (isTotalCol) {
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
      ...(c === 3 || (pgCount > 0 && c === pgEndCol)
        ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
        : {}),
    });
  }

  // Grand Total accumulators
  const pgGrand: Record<string, number> = {};
  productGroups.forEach((pg) => {
    pgGrand[pg.id] = 0;
  });
  let grandAnnualTotal = 0;

  // Body Rows: 13 rows per Party (12 months + 1 Party Total)
  matrices.forEach((partyMat, pIdx) => {
    const startRowNum = ws.rowCount + 1;
    const isEven = pIdx % 2 === 0;
    const baseBg = isEven ? EXCEL_COLORS.white : EXCEL_COLORS.zebraBg;

    productGroups.forEach((pg) => {
      pgGrand[pg.id] += getMetricNumber(
        partyMat.annualTotal.productGroups[pg.id],
        projectionMode,
      );
    });
    grandAnnualTotal += isValue
      ? partyMat.annualTotal.totalValue
      : partyMat.annualTotal.totalQuantity;

    // 12 Month Rows
    partyMat.months.forEach((mRow, mIdx) => {
      const isFirst = mIdx === 0;
      const lineValues: (string | number)[] = [
        isFirst ? partyMat.partyName : "",
        isFirst ? partyMat.city : "",
        `${mRow.monthLabel} (${mRow.quarter})`,
        ...productGroups.map((pg) =>
          getMetricNumber(mRow.productGroups[pg.id], projectionMode),
        ),
        isValue ? mRow.totalValue : mRow.totalQuantity,
      ];

      const xlRow = ws.addRow(lineValues);
      xlRow.height = 19;

      for (let c = 1; c <= totalCols; c++) {
        const cell = xlRow.getCell(c);
        const isTotalCol = c === monthTotalCol;
        const isNumeric = c >= pgStartCol;

        let fillArgb: string = baseBg;
        if (c <= 3) fillArgb = EXCEL_COLORS.white;
        else if (isTotalCol) fillArgb = EXCEL_COLORS.slateTotalCellBg;

        cell.fill = solidFill(fillArgb);
        cell.font = {
          name: BASE_FONT_FAMILY,
          size: 10,
          bold: isTotalCol || c === 3,
          color: {
            argb: isTotalCol
              ? EXCEL_COLORS.primaryText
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
          cell.numFmt = isTotalCol ? totalNumFmt : bodyNumFmt;
        }
        cell.border = makeBorder(
          c === 3 || (pgCount > 0 && c === pgEndCol)
            ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
            : {},
        );
      }
    });

    // Party Annual Total Row
    const annualRowValues: (string | number)[] = [
      "",
      "",
      "PARTY TOTAL",
      ...productGroups.map((pg) =>
        getMetricNumber(
          partyMat.annualTotal.productGroups[pg.id],
          projectionMode,
        ),
      ),
      isValue
        ? partyMat.annualTotal.totalValue
        : partyMat.annualTotal.totalQuantity,
    ];
    const annualRow = ws.addRow(annualRowValues);
    annualRow.height = 22;

    for (let c = 3; c <= totalCols; c++) {
      const cell = annualRow.getCell(c);
      const isPgCol = pgCount > 0 && c >= pgStartCol && c <= pgEndCol;
      const isTotalCol = c === monthTotalCol;
      const isNumeric = c >= pgStartCol;

      let fillArgb: string = EXCEL_COLORS.plannerSubtotalBg;
      if (isPgCol) fillArgb = EXCEL_COLORS.plannerSubtotalPgBg;
      else if (isTotalCol) fillArgb = EXCEL_COLORS.plannerSubtotalFinalBg;

      cell.fill = solidFill(fillArgb);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: EXCEL_COLORS.primaryText },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumeric ? "right" : "left",
      };
      if (isNumeric) cell.numFmt = totalNumFmt;
      cell.border = makeBorder({
        top: { style: "thin", color: { argb: EXCEL_COLORS.borderMedium } },
        bottom: { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } },
        ...(c === 3 || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }

    // Vertically merge Party Name & City across all 13 rows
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

  // Grand Total Footer
  if (matrices.length > 0) {
    const grandValues: (string | number)[] = [
      "GRAND TOTAL",
      "All Cities",
      "All 12 Months",
      ...productGroups.map((pg) => pgGrand[pg.id]),
      grandAnnualTotal,
    ];
    const grandRow = ws.addRow(grandValues);
    grandRow.height = 24;

    for (let c = 1; c <= totalCols; c++) {
      const cell = grandRow.getCell(c);
      const isPgCol = pgCount > 0 && c >= pgStartCol && c <= pgEndCol;
      const isTotalCol = c === monthTotalCol;
      const isNumeric = c >= pgStartCol;

      let fillArgb: string = EXCEL_COLORS.plannerGrandBg;
      if (isPgCol) fillArgb = EXCEL_COLORS.plannerGrandPgBg;
      else if (isTotalCol) fillArgb = EXCEL_COLORS.plannerGrandFinalBg;

      cell.fill = solidFill(fillArgb);
      cell.font = {
        name: BASE_FONT_FAMILY,
        size: 10,
        bold: true,
        color: {
          argb:
            c === 3 || isTotalCol
              ? EXCEL_COLORS.emeraldBannerText
              : EXCEL_COLORS.darkText,
        },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumeric ? "right" : "left",
      };
      if (isNumeric) cell.numFmt = totalNumFmt;
      cell.border = makeBorder({
        top: { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } },
        bottom: { style: "medium", color: { argb: EXCEL_COLORS.borderStrong } },
        ...(c === 3 || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }
  }

  applySheetLayout(ws, 3, 4);
  return workbook;
}

export async function exportPartyProjectionsExcel(
  params: ExportPartyProjectionsParams,
): Promise<void> {
  const workbook = await buildPartyProjectionsWorkbook(params);
  const unitLabel = params.projectionMode === "value" ? "Value" : "Qty";
  const dataTypeTag = params.dataType === "billed" ? "Billed" : "Approved";
  const gstTag =
    params.projectionMode === "value"
      ? `_${params.gstMode === "without_gst" ? "ExclGST" : "InclGST"}`
      : "";
  await downloadWorkbook(
    workbook,
    `Party_Projections_${params.financialYear}_${unitLabel}_${dataTypeTag}${gstTag}.xlsx`,
  );
}
