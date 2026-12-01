import type { CellMetric } from "./projectionsAchievements.types";

// Sheet 3: Sales Rep Performance Row
export interface RepPerformanceRow {
  repId: string;
  repName: string;
  email?: string;
  department?: string;
  monthly: Record<string, CellMetric>; // monthKey -> achieved & projected
  productGroups: Record<string, CellMetric>; // pgId -> all-year achieved & projected
  monthlyProductGroups?: Record<string, Record<string, CellMetric>>; // monthKey -> pgId -> CellMetric
  totalQuantity: number;
  totalValue: number;
  projectedTotalQuantity: number;
  projectedTotalValue: number;
}

// Sheet 4: Sales Rep 3D Projections Planner Matrix (Rep × Month × Group)
export interface RepMonthProjectionRow {
  monthKey: string;
  monthLabel: string;
  quarter: string;
  productGroups: Record<string, CellMetric>; // pgId -> projected quantity & value
  totalQuantity: number;
  totalValue: number;
}

export interface Rep3DProjectionMatrix {
  repId: string;
  repName: string;
  email?: string;
  department?: string;
  months: RepMonthProjectionRow[];
  annualTotal: {
    productGroups: Record<string, CellMetric>;
    totalQuantity: number;
    totalValue: number;
  };
}

export interface EligibleRepUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  department: string;
  isAdded: boolean;
}

export interface SelectedRepPlannerCellInfo {
  repName: string;
  monthLabel: string;
  productGroupLabel: string;
  repId: string;
  monthKey: string;
  productGroupId: string;
  metric: CellMetric;
}
