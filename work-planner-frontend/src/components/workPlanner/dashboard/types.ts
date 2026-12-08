export type DashboardScope = "organization" | "team" | "mine";

export type DateFilterPreset =
  | "today"
  | "7d"
  | "current_month"
  | "last_month"
  | "all"
  | "custom";

export type DateRange = {
  from: string;
  to: string;
  preset: DateFilterPreset;
};

export type DashboardFilters = {
  scope: DashboardScope;
  salesUser: string; // "all" or specific user ID
  dateRange: DateRange;
};
