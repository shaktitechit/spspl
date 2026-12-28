export type CustomWorkTaskTemplate = {
  id: string;
  title: string;
  description?: string;
  planned_start_time?: string;
  planned_end_time?: string;
  work_type?: "default" | "optional";
};

export type PlanTypeSetting = {
  plan_type: string;
  assignedManagerId?: string;
  assignedManagerName?: string;
  assignedManagerEmail?: string;
  ccEmails: string[];
};

export type VisitQuestionInputType = "boolean" | "text" | "number" | "select" | "date";

export interface VisitQuestionItem {
  _id?: string;
  label: string;
  input_type: VisitQuestionInputType;
  options?: string[];
  expected_answer?: string;
  required: boolean;
  order?: number;
}

export interface VisitQuestionTemplate {
  _id: string;
  name: string;
  description?: string;
  is_default?: boolean;
  questions: VisitQuestionItem[];
}

export type ExpenseRuleInputType = "amount" | "mileage" | "per_day" | "quantity";
export type ExpenseMileageInputType = "meter_reading" | "direct_km" | "both";
export type ExpenseCustomFieldInputType = "text" | "number" | "boolean" | "select" | "date";

export interface ExpenseTemplateCustomField {
  _id?: string;
  label: string;
  input_type: ExpenseCustomFieldInputType;
  options?: string[];
  example?: string;
  required: boolean;
}

export interface ExpenseTemplateRule {
  _id?: string;
  label: string;
  expense_type?: string;
  category: string;
  sub_category?: string;
  sub_categories?: string[];
  input_type?: ExpenseRuleInputType;
  mileage_input_type?: ExpenseMileageInputType;
  example?: string;
  custom_fields?: ExpenseTemplateCustomField[];
  max_amount?: number;
  rate_per_km?: number;
  unit_rate?: number;
  auto_calculate?: boolean;
  default_payment_mode?: "" | "Cash" | "UPI" | "Card" | "Bank Transfer" | "Company Card";
  receipt_required?: boolean;
  notes?: string;
  order?: number;
}

export interface ExpenseTemplate {
  _id: string;
  name: string;
  description?: string;
  is_default?: boolean;
  daily_outstation_limit?: number;
  fuel_rate_two_wheeler_per_km?: number;
  fuel_rate_four_wheeler_per_km?: number;
  receipt_required_threshold_amount?: number;
  expense_submission_window_days?: number;
  two_level_approval_required?: boolean;
  rules: ExpenseTemplateRule[];
}

export type UserPolicyOverrides = {
  planSubmissionCutoffTime?: string | null;
  maxAdvancePlanningDays?: number | null;
  allowBackdatedPlans?: boolean | null;
  maxAllowedBackdatedDays?: number | null;
  morningPlanningReminderTime?: string | null;
  defaultPlanType?: string | null;

  dayEndCutoffTime?: string | null;
  eveningDayEndReminderTime?: string | null;
  blockNextDayPlanIfDayEndPending?: boolean | null;
  directiveEscalationHours?: number | null;

  blockPlanningIfSeniorObjectionsUnresolved?: boolean | null;

  dailyOutstationAllowanceLimit?: number | null;
  fuelRateTwoWheelerPerKm?: number | null;
  fuelRateFourWheelerPerKm?: number | null;
  receiptRequiredThresholdAmount?: number | null;
  expenseSubmissionWindowDays?: number | null;
  twoLevelApprovalRequired?: boolean | null;

  mandatoryGpsCheckIn?: boolean | null;
  geofenceToleranceMeters?: number | null;
  mandatoryVisitPhoto?: boolean | null;
  minVisitDurationMinutes?: number | null;
  allowOfflineVisitLogging?: boolean | null;
  attendanceGeolocationRequired?: boolean | null;
  visitCheckInGeolocationRequired?: boolean | null;
  visitCheckOutGeolocationRequired?: boolean | null;
  liveTrackingEnabled?: boolean | null;
  liveTrackingIntervalSeconds?: number | null;
  attendanceSelfieRequired?: boolean | null;
  visitCheckInSelfieRequired?: boolean | null;
  visitCheckOutSelfieRequired?: boolean | null;
};

export type UserWorkPlannerSettings = {
  userId: string;
  assignedManagerId?: string;
  assignedManagerName?: string;
  assignedManagerEmail?: string;
  ccEmails: string[];
  planTypeSettings?: Record<string, PlanTypeSetting>;
  customWorkTemplates: CustomWorkTaskTemplate[];
  useCustomPolicies?: boolean;
  policyOverrides?: UserPolicyOverrides;
  effectivePolicies?: Record<string, any>;
  updatedAt?: string;
};

const SETTINGS_PREFIX = "shakti.work_planner.user_settings.";

export function getUserWorkPlannerSettings(userId: string): UserWorkPlannerSettings {
  if (typeof window === "undefined" || !userId) {
    return { userId: userId || "", ccEmails: [], customWorkTemplates: [], planTypeSettings: {} };
  }
  try {
    const raw = window.localStorage.getItem(`${SETTINGS_PREFIX}${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        userId,
        assignedManagerId: parsed.assignedManagerId || "",
        assignedManagerName: parsed.assignedManagerName || "",
        assignedManagerEmail: parsed.assignedManagerEmail || "",
        ccEmails: Array.isArray(parsed.ccEmails) ? parsed.ccEmails : [],
        planTypeSettings: parsed.planTypeSettings && typeof parsed.planTypeSettings === "object" ? parsed.planTypeSettings : {},
        customWorkTemplates: Array.isArray(parsed.customWorkTemplates) ? parsed.customWorkTemplates : [],
        updatedAt: parsed.updatedAt || "",
      };
    }
  } catch (e) {
    console.warn("Failed to read user work planner settings", e);
  }
  return { userId, ccEmails: [], customWorkTemplates: [], planTypeSettings: {} };
}

export function saveUserWorkPlannerSettings(
  userId: string,
  settings: Partial<UserWorkPlannerSettings>
): UserWorkPlannerSettings {
  const current = getUserWorkPlannerSettings(userId);
  const updated: UserWorkPlannerSettings = {
    ...current,
    ...settings,
    userId,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined" && userId) {
    try {
      window.localStorage.setItem(`${SETTINGS_PREFIX}${userId}`, JSON.stringify(updated));
    } catch (e) {
      console.warn("Failed to save user work planner settings", e);
    }
  }
  return updated;
}

