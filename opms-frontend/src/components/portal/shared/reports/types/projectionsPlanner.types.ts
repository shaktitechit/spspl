import type { CellMetric } from "./projectionsAchievements.types";

export interface PartyMonthProjectionRow {
  monthKey: string;
  monthLabel: string;
  quarter: string;
  productGroups: Record<string, CellMetric>; // pgId -> projected quantity & value
  totalQuantity: number;
  totalValue: number;
}

export interface Party3DProjectionMatrix {
  partyId: string;
  partyName: string;
  city: string;
  months: PartyMonthProjectionRow[];
  annualTotal: {
    productGroups: Record<string, CellMetric>;
    totalQuantity: number;
    totalValue: number;
  };
}

export interface EligibleProjectionParty {
  id: string;
  name: string;
  city: string;
  state: string;
  partyType: string;
  gstNo?: string;
  isAdded: boolean;
}

export interface SelectedPlannerCellInfo {
  partyName: string;
  city: string;
  monthLabel: string;
  productGroupLabel: string;
  partyId: string;
  monthKey: string;
  productGroupId: string;
  metric: CellMetric;
}
