export type MetricViewMode = "both" | "value" | "quantity" | "comparison";
export type GridDensity = "compact" | "standard";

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
  productGroups: Record<string, CellMetric>; // groupId e.g. "critical-care" -> CellMetric (all-year)
  monthlyProductGroups?: Record<string, Record<string, CellMetric>>; // monthKey -> pgId -> CellMetric
  totalQuantity: number;
  totalValue: number;
  projectedTotalQuantity?: number;
  projectedTotalValue?: number;
  featuredProductGroupsTotal?: CellMetric;
}

export interface PartyReportRow {
  partyId: string;
  partyName: string;
  city: string;
  isFeatured?: boolean;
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
    featuredProductGroupsTotal?: CellMetric;
  };
}

export interface ProductGroupColumn {
  id: string;
  label: string;
  shortLabel?: string;
  isFeatured?: boolean;
}

export interface ReportSummary {
  totalParties?: number;
  featuredPartiesCount?: number;
  nonFeaturedPartiesCount?: number;
  featuredProductGroupsCount?: number;
  totalProductGroupsCount?: number;
  totalReps?: number;
  grandTotal: CellMetric;
  featuredPartiesTotal?: CellMetric;
  nonFeaturedPartiesTotal?: CellMetric;
  featuredProductGroupsTotal?: CellMetric;
}

export interface MonthColumn {
  key: string;
  label: string;
  quarter: string;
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
