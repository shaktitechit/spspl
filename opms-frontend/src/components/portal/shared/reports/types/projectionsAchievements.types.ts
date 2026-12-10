export type ProjectionMode = "value" | "quantity";
export type ProjectionDataType = "approved" | "billed";
export type ProjectionGstMode = "with_gst" | "without_gst";
export type SalesAttributionMode = "order_rep" | "party_assigned";
export type MetricViewMode = "both" | "value" | "quantity" | "comparison";
export type GridDensity = "compact" | "standard";
export type ReportDateFilterPreset =
  | "all"
  | "today"
  | "yesterday"
  | "last_week"
  | "this_month"
  | "last_month"
  | "custom";

export interface ReportDateFilterMeta {
  dateFrom: string | null;
  dateTo: string | null;
  dateField: "order_date" | "billing_date";
}

export interface CellMetric {
  quantity: number;
  value: number; // in INR
  projectedQuantity?: number;
  projectedValue?: number; // target in INR
}

export interface SalesRepSalesData {
  salesPersonId: string;
  salesPersonName: string;
  monthly: Record<string, CellMetric>; // monthKey e.g. "apr", "may", ... -> CellMetric
  productGroups: Record<string, CellMetric>; // groupId -> CellMetric (all-year)
  monthlyProductGroups?: Record<string, Record<string, CellMetric>>; // monthKey -> pgId -> CellMetric
  totalQuantity: number;
  totalValue: number;
  projectedTotalQuantity?: number;
  projectedTotalValue?: number;
}

export interface PartyReportRow {
  partyId: string;
  partyName: string;
  city: string;
  salesPersons: SalesRepSalesData[];
  // Aggregate totals for the party across all its sales reps
  partyTotal: {
    monthly: Record<string, CellMetric>;
    productGroups: Record<string, CellMetric>;
    monthlyProductGroups?: Record<string, Record<string, CellMetric>>;
    totalQuantity: number;
    totalValue: number;
    projectedTotalQuantity?: number;
    projectedTotalValue?: number;
  };
}

export interface ProductGroupColumn {
  id: string;
  label: string;
  shortLabel?: string;
}

export interface EligibleProjectionProductGroup {
  id: string;
  name: string;
  description: string;
  isAdded: boolean;
}

export interface ReportSummary {
  totalParties?: number;
  totalProductGroupsCount?: number;
  totalReps?: number;
  grandTotal: CellMetric;
}

export interface MonthColumn {
  key: string;
  label: string;
  quarter: string;
}

export interface PgMonthSection {
  key: string; // "all" when no specific months selected, else "apr".."mar"
  label: string; // "Full Year" or "Apr".."Mar"
  quarter?: string; // "Q1".."Q4" for specific months
  isFullYear: boolean;
}

export interface SelectedCellInfo {
  partyName: string;
  city: string;
  salesPersonName: string;
  columnLabel: string;
  columnType: "month" | "productGroup" | "total";
  metric: CellMetric;
}

export const FINANCIAL_MONTHS: readonly MonthColumn[] = [
  { key: "apr", label: "Apr", quarter: "Q1" },
  { key: "may", label: "May", quarter: "Q1" },
  { key: "jun", label: "Jun", quarter: "Q1" },
  { key: "jul", label: "Jul", quarter: "Q2" },
  { key: "aug", label: "Aug", quarter: "Q2" },
  { key: "sep", label: "Sep", quarter: "Q2" },
  { key: "oct", label: "Oct", quarter: "Q3" },
  { key: "nov", label: "Nov", quarter: "Q3" },
  { key: "dec", label: "Dec", quarter: "Q3" },
  { key: "jan", label: "Jan", quarter: "Q4" },
  { key: "feb", label: "Feb", quarter: "Q4" },
  { key: "mar", label: "Mar", quarter: "Q4" },
];

export function getCurrentMonthKey(): string {
  const monthIndex = new Date().getMonth(); // 0 = Jan, 10 = Nov, etc.
  const MONTH_MAP: Record<number, string> = {
    0: "jan",
    1: "feb",
    2: "mar",
    3: "apr",
    4: "may",
    5: "jun",
    6: "jul",
    7: "aug",
    8: "sep",
    9: "oct",
    10: "nov",
    11: "dec",
  };
  return MONTH_MAP[monthIndex] ?? "apr";
}

/**
 * Resolves horizontal Product Group breakdown sections in canonical FY order (Apr → Mar).
 * Empty selection falls back to a single "Full Year" section.
 */
export function resolvePgMonthSections(
  months: readonly MonthColumn[],
  selectedMonths: readonly string[],
): PgMonthSection[] {
  if (!selectedMonths || selectedMonths.length === 0) {
    return [{ key: "all", label: "Full Year", isFullYear: true }];
  }
  const selectedSet = new Set(selectedMonths);
  const ordered = months
    .filter((m) => selectedSet.has(m.key))
    .map<PgMonthSection>((m) => ({
      key: m.key,
      label: m.label,
      quarter: m.quarter,
      isFullYear: false,
    }));

  return ordered.length > 0
    ? ordered
    : [{ key: "all", label: "Full Year", isFullYear: true }];
}

/**
 * Toggles a month key in selectedMonths, keeping the result sorted in canonical FY order (Apr → Mar).
 */
export function toggleMonthInFYOrder(
  current: readonly string[],
  monthKey: string,
  months: readonly MonthColumn[] = FINANCIAL_MONTHS,
): string[] {
  if (monthKey === "all") return [];
  const nextSet = new Set(current);
  if (nextSet.has(monthKey)) {
    nextSet.delete(monthKey);
  } else {
    nextSet.add(monthKey);
  }
  return months.filter((m) => nextSet.has(m.key)).map((m) => m.key);
}

/**
 * Builds a concise human-readable summary & filename suffix for selected PG months.
 */
export function formatSelectedMonthsSummary(
  months: readonly MonthColumn[],
  selectedMonths: readonly string[],
): { label: string; filenamePart: string } {
  const sections = resolvePgMonthSections(months, selectedMonths);
  if (sections.length === 1 && sections[0].isFullYear) {
    return { label: "Full Year", filenamePart: "Full_Year" };
  }
  const labels = sections.map((s) => s.label);
  if (sections.length === months.length) {
    return { label: "All 12 Months", filenamePart: "All_12_Months" };
  }
  if (sections.length <= 3) {
    return {
      label: labels.join(", "),
      filenamePart: labels.join("-"),
    };
  }
  return {
    label: `${labels.slice(0, 3).join(", ")} +${sections.length - 3} more (${sections.length} Months)`,
    filenamePart: `${sections.length}_Months`,
  };
}
