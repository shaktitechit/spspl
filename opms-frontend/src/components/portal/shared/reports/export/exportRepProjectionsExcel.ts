import type ExcelJS from "exceljs";
import type {
  ProductGroupColumn,
  ProjectionMode,
  ProjectionDataType,
  ProjectionGstMode,
} from "../types/projectionsAchievements.types";
import type { Rep3DProjectionMatrix } from "../types/repReports.types";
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

export interface ExportRepProjectionsParams {
  matrices: Rep3DProjectionMatrix[];
  productGroups: readonly ProductGroupColumn[];
  financialYear: string;
  projectionMode: ProjectionMode;
  dataType?: ProjectionDataType;
  gstMode?: ProjectionGstMode;
}

export async function buildRepProjectionsWorkbook({
  matrices,
  productGroups,
  financialYear,
  projectionMode,
  dataType = "approved",
  gstMode = "with_gst",
}: ExportRepProjectionsParams): Promise<ExcelJS.Workbook> {
  const workbook = await createWorkbook();
  const ws = workbook.addWorksheet("Sales Rep Projections");

  const pgCount = productGroups.length;
  const pgStartCol = 3;
  const pgEndCol = 2 + pgCount;
  const monthTotalCol = pgEndCol + 1;
  const totalCols = monthTotalCol;

  const isValue = projectionMode === "value";
  const modeLabel = isValue ? "Value (₹)" : "Quantity (Qty)";
  const bodyNumFmt = getNumFormat(projectionMode, false);
  const totalNumFmt = getNumFormat(projectionMode, true);

  // Set column widths
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 16;
  productGroups.forEach((pg, idx) => {
    ws.getColumn(pgStartCol + idx).width = getProductGroupColWidth(pg.label);
  });
  ws.getColumn(monthTotalCol).width = 16;

  // Rows 1 & 2: Title Banner
  const dataTypeLabel = dataType === "billed" ? "Billed" : "Approved";
  const gstLabel = gstMode === "without_gst" ? "Without GST" : "With GST";
  applyTitleBanner(
    ws,
    totalCols,
    `Sales Rep Projections Planner — FY ${financialYear}`,
    [
      `Target Basis: ${modeLabel}`,
      `Data Type: ${dataTypeLabel}`,
      isValue ? `GST: ${gstLabel}` : null,
      `Representatives: ${matrices.length}`,
      `Exported: ${formatExportTimestamp()}`,
    ]
      .filter(Boolean)
      .join("  |  "),
  );

  // Row 3: Section Banners
  const bannerRow = ws.addRow(new Array(totalCols).fill(""));
  bannerRow.height = 24;

  ws.mergeCells(3, 1, 3, 2);
  bannerRow.getCell(1).value = "SALES REPRESENTATIVE & MONTH (12-MONTH PLAN)";
  for (let c = 1; c <= 2; c++) {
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
      c === 2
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
    "1. Sales Person",
    "2. Month (12 Lines)",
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
      ...(c === 2 || (pgCount > 0 && c === pgEndCol)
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

  // Body Rows: 13 rows per Sales Rep (12 months + 1 Rep Total)
  matrices.forEach((repMat, rIdx) => {
    const startRowNum = ws.rowCount + 1;
    const isEven = rIdx % 2 === 0;
    const baseBg = isEven ? EXCEL_COLORS.white : EXCEL_COLORS.zebraBg;
    const repLabel = repMat.department
      ? `${repMat.repName} (${repMat.department.replace(/_/g, " ").toUpperCase()})`
      : repMat.repName;

    productGroups.forEach((pg) => {
      pgGrand[pg.id] += getMetricNumber(
        repMat.annualTotal.productGroups[pg.id],
        projectionMode,
      );
    });
    grandAnnualTotal += isValue
      ? repMat.annualTotal.totalValue
      : repMat.annualTotal.totalQuantity;

    // 12 Month Rows
    repMat.months.forEach((mRow, mIdx) => {
      const isFirst = mIdx === 0;
      const lineValues: (string | number)[] = [
        isFirst ? repLabel : "",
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
        if (c <= 2) fillArgb = EXCEL_COLORS.white;
        else if (isTotalCol) fillArgb = EXCEL_COLORS.slateTotalCellBg;

        cell.fill = solidFill(fillArgb);
        cell.font = {
          name: BASE_FONT_FAMILY,
          size: 10,
          bold: isTotalCol || c === 2,
          color: {
            argb: isTotalCol
              ? EXCEL_COLORS.primaryText
              : c === 2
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
          c === 2 || (pgCount > 0 && c === pgEndCol)
            ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
            : {},
        );
      }
    });

    // Rep Annual Total Row
    const annualRowValues: (string | number)[] = [
      "",
      "REP TOTAL",
      ...productGroups.map((pg) =>
        getMetricNumber(
          repMat.annualTotal.productGroups[pg.id],
          projectionMode,
        ),
      ),
      isValue ? repMat.annualTotal.totalValue : repMat.annualTotal.totalQuantity,
    ];
    const annualRow = ws.addRow(annualRowValues);
    annualRow.height = 22;

    for (let c = 2; c <= totalCols; c++) {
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
        ...(c === 2 || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }

    // Vertically merge Sales Person (Col 1) across all 13 rows
    const endRowNum = ws.rowCount;
    if (endRowNum > startRowNum) {
      ws.mergeCells(startRowNum, 1, endRowNum, 1);
    }

    const repCell = ws.getCell(startRowNum, 1);
    repCell.fill = solidFill(EXCEL_COLORS.white);
    repCell.font = {
      name: BASE_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.darkText },
    };
    repCell.alignment = { vertical: "top", horizontal: "left", wrapText: true };

    for (let r = startRowNum; r <= endRowNum; r++) {
      ws.getCell(r, 1).border = makeBorder({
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
            c === 2 || isTotalCol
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
        ...(c === 2 || (pgCount > 0 && c === pgEndCol)
          ? { right: { style: "medium", color: { argb: EXCEL_COLORS.borderMedium } } }
          : {}),
      });
    }
  }

  applySheetLayout(ws, 2, 4);
  return workbook;
}

export async function exportRepProjectionsExcel(
  params: ExportRepProjectionsParams,
): Promise<void> {
  const workbook = await buildRepProjectionsWorkbook(params);
  const unitLabel = params.projectionMode === "value" ? "Value" : "Qty";
  const dataTypeTag = params.dataType === "billed" ? "Billed" : "Approved";
  const gstTag =
    params.projectionMode === "value"
      ? `_${params.gstMode === "without_gst" ? "ExclGST" : "InclGST"}`
      : "";
  await downloadWorkbook(
    workbook,
    `SalesRep_Projections_${params.financialYear}_${unitLabel}_${dataTypeTag}${gstTag}.xlsx`,
  );
}
