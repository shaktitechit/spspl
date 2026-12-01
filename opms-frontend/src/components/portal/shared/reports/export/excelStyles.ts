import type ExcelJS from "exceljs";
import type {
  CellMetric,
  ProjectionMode,
} from "../types/projectionsAchievements.types";

export const EXCEL_COLORS = {
  // Title banner
  titleBg: "FF0F172A",
  titleText: "FFFFFFFF",
  subtitleBg: "FFF1F5F9",
  subtitleText: "FF475569",

  // Section Banners (Header Row 1)
  slateBannerBg: "FFE2E8F0",
  slateBannerText: "FF334155",
  blueBannerBg: "FFDBEAFE",
  blueBannerText: "FF1E40AF",
  purpleBannerBg: "FFF3E8FF",
  purpleBannerText: "FF6B21A8",
  indigoBannerBg: "FFE0E7FF",
  indigoBannerText: "FF3730A3",
  emeraldBannerBg: "FFD1FAE5",
  emeraldBannerText: "FF065F46",

  // Column Headers (Header Row 2)
  slateHeaderBg: "FFF1F5F9",
  slateHeaderText: "FF1E293B",
  blueActiveHeaderBg: "FF2563EB",
  blueActiveHeaderText: "FFFFFFFF",
  purpleHeaderBg: "FFFAF5FF",
  purpleHeaderText: "FF3B0764",
  indigoHeaderBg: "FFEEF2FF",
  indigoHeaderText: "FF312E81",
  emeraldHeaderBg: "FFECFDF5",
  emeraldHeaderText: "FF065F46",

  // Body tints
  white: "FFFFFFFF",
  zebraBg: "FFF8FAFC",
  activeMonthCellBg: "FFEFF6FF",
  purpleCellBg: "FFFAF5FF",
  indigoCellBg: "FFF5F7FF",
  slateTotalCellBg: "FFF8FAFC",
  bodyText: "FF334155",
  mutedText: "FF64748B",
  darkText: "FF0F172A",
  highValueText: "FF047857",

  // Party Total (Indigo accent)
  indigoLabelBg: "FFE0E7FF",
  indigoRowBg: "FFEEF2FF",
  indigoAccent: "FF4F46E5",
  indigoText: "FF312E81",

  // Projected Total (Amber accent)
  amberLabelBg: "FFFEF3C7",
  amberRowBg: "FFFFFBEB",
  amberTotalBg: "FFFDE68A",
  amberAccent: "FFF59E0B",
  amberText: "FF92400E",

  // Planner Subtotal (Party Total / Rep Total)
  plannerSubtotalBg: "FFF1F5F9",
  plannerSubtotalPgBg: "FFFAF5FF",
  plannerSubtotalFinalBg: "FFDBEAFE",
  primaryText: "FF1D4ED8",

  // Dark Grand Total (Achieved) Footer
  grandDarkBg: "FF0F172A",
  grandDarkBorder: "FF334155",
  grandDarkActiveMonthBg: "FF1E3A8A",
  grandDarkPgBg: "FF3B0764",
  grandDarkPgAltBg: "FF312E81",
  grandDarkFinalBg: "FF1E293B",
  grandDarkEmeraldText: "FF34D399",

  // Purple Projected Grand Total Footer
  grandProjLabelBg: "FFF3E8FF",
  grandProjRowBg: "FFFAF5FF",
  grandProjFinalBg: "FFE9D5FF",
  grandProjText: "FF6B21A8",

  // Planner Grand Total Footer
  plannerGrandBg: "FFE2E8F0",
  plannerGrandPgBg: "FFF3E8FF",
  plannerGrandFinalBg: "FFD1FAE5",

  // Borders
  borderLight: "FFCBD5E1",
  borderMedium: "FF94A3B8",
  borderStrong: "FF64748B",
} as const;

export const NUMBER_FORMATS = {
  valueBody: '"₹"#,##0;-"₹"#,##0;"—"',
  valueTotal: '"₹"#,##0',
  qtyBody: '#,##0;-#,##0;"—"',
  qtyTotal: "#,##0",
} as const;

export const BASE_FONT_FAMILY = "Calibri";

export function solidFill(argb: string): ExcelJS.Fill {
  return {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb },
  };
}

export function makeBorder(
  overrides: Partial<ExcelJS.Borders> = {},
  defaultColor: string = EXCEL_COLORS.borderLight,
): Partial<ExcelJS.Borders> {
  const thin = { style: "thin" as const, color: { argb: defaultColor } };
  return {
    top: thin,
    bottom: thin,
    left: thin,
    right: thin,
    ...overrides,
  };
}

export function getMetricNumber(
  metric: CellMetric | undefined,
  mode: ProjectionMode,
): number {
  if (!metric) return 0;
  return mode === "value" ? metric.value || 0 : metric.quantity || 0;
}

export function getProjectedNumber(
  metric: CellMetric | undefined,
  mode: ProjectionMode,
): number {
  if (!metric) return 0;
  return mode === "value"
    ? metric.projectedValue || 0
    : metric.projectedQuantity || 0;
}

export function getNumFormat(mode: ProjectionMode, isTotal: boolean): string {
  if (mode === "value") {
    return isTotal ? NUMBER_FORMATS.valueTotal : NUMBER_FORMATS.valueBody;
  }
  return isTotal ? NUMBER_FORMATS.qtyTotal : NUMBER_FORMATS.qtyBody;
}

/**
 * Dynamically imports exceljs so it stays out of the initial client bundle.
 */
export async function createWorkbook(): Promise<ExcelJS.Workbook> {
  const mod = await import("exceljs");
  const ExcelNS =
    (mod as unknown as { default?: typeof ExcelJS }).default ?? mod;
  const workbook = new ExcelNS.Workbook();
  workbook.creator = "Medica OPMS";
  workbook.created = new Date();
  return workbook;
}

/**
 * Renders the 2-row merged report title + metadata subtitle at rows 1 & 2.
 */
export function applyTitleBanner(
  ws: ExcelJS.Worksheet,
  totalCols: number,
  title: string,
  subtitle: string,
): void {
  const titleRow = ws.addRow([title]);
  ws.mergeCells(1, 1, 1, totalCols);
  titleRow.height = 28;
  const titleCell = titleRow.getCell(1);
  titleCell.fill = solidFill(EXCEL_COLORS.titleBg);
  titleCell.font = {
    name: BASE_FONT_FAMILY,
    size: 13,
    bold: true,
    color: { argb: EXCEL_COLORS.titleText },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  const subRow = ws.addRow([subtitle]);
  ws.mergeCells(2, 1, 2, totalCols);
  subRow.height = 20;
  const subCell = subRow.getCell(1);
  subCell.fill = solidFill(EXCEL_COLORS.subtitleBg);
  subCell.font = {
    name: BASE_FONT_FAMILY,
    size: 9.5,
    italic: true,
    color: { argb: EXCEL_COLORS.subtitleText },
  };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  for (let c = 1; c <= totalCols; c++) {
    subRow.getCell(c).border = {
      bottom: { style: "thin", color: { argb: EXCEL_COLORS.borderMedium } },
    };
  }
}

/**
 * Applies frozen panes, gridlines, and print setup (landscape, fit-to-1-page-wide, repeating header rows).
 */
export function applySheetLayout(
  ws: ExcelJS.Worksheet,
  freezeCols: number,
  freezeRows: number,
): void {
  ws.views = [
    {
      state: "frozen",
      xSplit: freezeCols,
      ySplit: freezeRows,
      showGridLines: true,
    },
  ];
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: `1:${freezeRows}`,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };
}

/**
 * Computes comfortable Excel column width for Product Group headers (wrapping long names nicely).
 */
export function getProductGroupColWidth(label: string): number {
  const len = label.trim().length;
  if (len <= 14) return 16;
  if (len <= 24) return 19;
  return 22;
}

export function formatExportTimestamp(): string {
  return new Date().toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Writes workbook to a Blob and triggers an immediate browser download as `.xlsx`.
 */
export async function downloadWorkbook(
  workbook: ExcelJS.Workbook,
  filename: string,
): Promise<void> {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
