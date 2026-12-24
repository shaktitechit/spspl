import type {
  AuthUser,
  WorkPlanExpenseRecord,
  WorkPlanTourAdvanceRecord,
} from "@/types/workPlanner";
import {
  isExpenseAdmin,
  isExpenseFinance,
  isExpenseManager,
  isExpenseCoordinator,
  isExpenseElevated,
  isSuperAdmin,
} from "@/utils/authStorage";

export interface ExpensePermissions {
  isAdmin: boolean;
  isFinance: boolean;
  isManager: boolean;
  isCoordinator: boolean;
  canViewAllWorkPlannerUsers: boolean;
  canAuthorizeClaims: boolean;
  canApproveClaims: boolean;
  canRejectClaims: boolean;
  canAmendAuthorization: boolean;
  canAmendApproval: boolean;
  canCreateAdvance: boolean;
  canApproveAdvances: boolean;
  canRejectAdvances: boolean;
  canDisburseAdvance: boolean;
  canRefundAdvance: boolean;
  canSettleClaims: boolean;
  canViewBalances: boolean;
  canViewPassbook: boolean;
  canDownloadReports: boolean;
  isElevated: boolean;
  isExecutive: boolean;
  canViewTeamExpenses: boolean;
  canViewGlobalExpenses: boolean;
}

export function getExpensePermissions(user: AuthUser | null | undefined): ExpensePermissions {
  const admin = isExpenseAdmin(user);
  const finance = isExpenseFinance(user);
  const manager = isExpenseManager(user);
  const coordinator = isExpenseCoordinator(user);
  const elevated = isExpenseElevated(user);

  return {
    isAdmin: admin,
    isFinance: finance,
    isManager: manager,
    isCoordinator: coordinator,
    canViewAllWorkPlannerUsers: admin || finance,
    canAuthorizeClaims: manager || coordinator || admin,
    canApproveClaims: admin,
    canRejectClaims: elevated,
    canAmendAuthorization: manager || coordinator || admin,
    canAmendApproval: admin,
    canCreateAdvance: admin,
    canApproveAdvances: admin,
    canRejectAdvances: admin,
    canDisburseAdvance: finance,
    canRefundAdvance: finance,
    canSettleClaims: finance,
    canViewBalances: elevated || finance,
    canViewPassbook: elevated || finance,
    canDownloadReports: true,
    isElevated: elevated || finance,
    isExecutive: !elevated && !finance,
    canViewTeamExpenses: elevated || finance,
    canViewGlobalExpenses: admin || finance,
  };
}

export function resolveExpenseOwnerId(expense: WorkPlanExpenseRecord): string {
  if (typeof expense.sales_user === "object" && expense.sales_user !== null) {
    return (expense.sales_user as any)._id || (expense.sales_user as any).id || "";
  }
  if (typeof expense.sales_user === "string" && expense.sales_user) {
    return expense.sales_user;
  }
  if (typeof (expense as any).work_plan === "object" && (expense as any).work_plan !== null) {
    const wpUser = (expense as any).work_plan.sales_user;
    if (typeof wpUser === "object" && wpUser !== null) {
      return wpUser._id || wpUser.id || "";
    }
    if (typeof wpUser === "string" && wpUser) {
      return wpUser;
    }
  }
  return "";
}

export function resolveAdvanceOwnerId(advance: WorkPlanTourAdvanceRecord): string {
  if (typeof advance.sales_user === "object" && advance.sales_user !== null) {
    return (advance.sales_user as any)._id || (advance.sales_user as any).id || "";
  }
  if (typeof advance.sales_user === "string" && advance.sales_user) {
    return advance.sales_user;
  }
  return "";
}

export function isSelfAction(user: AuthUser | null | undefined, targetUserId: string): boolean {
  if (!user || !user._id || !targetUserId) return false;
  if (isSuperAdmin(user) || isExpenseAdmin(user)) return false; // Admin and SuperAdmin bypass self-action blocks
  return String(user._id) === String(targetUserId);
}

export function isSelfClaim(user: AuthUser | null | undefined, expense: WorkPlanExpenseRecord): boolean {
  if (!user || !user._id) return false;
  const ownerId = resolveExpenseOwnerId(expense);
  return Boolean(ownerId && String(user._id) === String(ownerId));
}

export function canAuthorizeExpenseRecord(
  user: AuthUser | null | undefined,
  expense: WorkPlanExpenseRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canAuthorizeClaims) return false;
  if (expense.status !== "submitted") return false;
  // Maker-checker: cannot authorize own claims
  if (isSelfClaim(user, expense)) return false;
  return true;
}

export function canApproveExpenseRecord(
  user: AuthUser | null | undefined,
  expense: WorkPlanExpenseRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canApproveClaims) return false;
  // Admin approves authorized claims (or submitted if direct)
  if (expense.status !== "authorized" && expense.status !== "submitted") return false;
  // Maker-checker: cannot approve own claims
  if (isSelfClaim(user, expense)) return false;
  return true;
}

export function canRejectExpenseRecord(
  user: AuthUser | null | undefined,
  expense: WorkPlanExpenseRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canRejectClaims) return false;
  // Maker-checker
  if (isSelfClaim(user, expense)) return false;
  if (perms.isAdmin) {
    return expense.status === "submitted" || expense.status === "authorized";
  }
  return expense.status === "submitted";
}

export function canRevertRejectedExpenseRecord(
  user: AuthUser | null | undefined,
  expense: WorkPlanExpenseRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canRejectClaims) return false;
  if (expense.status !== "rejected") return false;
  if (isSelfClaim(user, expense)) return false;
  return true;
}

export function canAmendAuthorizationRecord(
  user: AuthUser | null | undefined,
  expense: WorkPlanExpenseRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canAuthorizeClaims) return false;
  if (expense.settlement_status === "settled") return false;
  if (isSelfClaim(user, expense)) return false;

  // Admin directly amends approval for approved claims (via canAmendApprovalRecord)
  if (perms.isAdmin) {
    return expense.status === "authorized";
  }

  // Manager & Coordinator can amend authorized claims, or approved claims
  // (which revokes admin approval and sends the claim back to authorized state for re-approval)
  return expense.status === "authorized" || expense.status === "approved";
}

export function canAmendApprovalRecord(
  user: AuthUser | null | undefined,
  expense: WorkPlanExpenseRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canAmendApproval) return false;
  if (expense.status !== "approved") return false;
  if (expense.settlement_status === "settled") return false;
  if (isSelfClaim(user, expense)) return false;
  return true;
}

export function canApproveAdvanceRecord(
  user: AuthUser | null | undefined,
  advance: WorkPlanTourAdvanceRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canApproveAdvances) return false;
  if (advance.status !== "pending") return false;
  return true; // Admin can approve any advance including their own
}

export function canRejectAdvanceRecord(
  user: AuthUser | null | undefined,
  advance: WorkPlanTourAdvanceRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canRejectAdvances) return false;
  if (advance.status !== "pending") return false;
  return true; // Admin can reject any advance including their own
}

export function canRefundAdvanceRecord(
  user: AuthUser | null | undefined,
  advance: WorkPlanTourAdvanceRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canRefundAdvance) return false;
  if (advance.status !== "disbursed") return false;
  return true;
}

export function canDisburseAdvanceRecord(
  user: AuthUser | null | undefined,
  advance: WorkPlanTourAdvanceRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canDisburseAdvance) return false;
  if (advance.status !== "approved") return false;
  const ownerId = resolveAdvanceOwnerId(advance);
  if (isSelfAction(user, ownerId)) return false;
  return true;
}

export function canSettleExpenseClaim(
  user: AuthUser | null | undefined,
  expense: WorkPlanExpenseRecord
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canSettleClaims) return false;
  if (expense.status !== "approved") return false;
  if (expense.settlement_status === "settled") return false;
  return true;
}

export function canSettleForUser(
  user: AuthUser | null | undefined,
  targetUserId?: string
): boolean {
  const perms = getExpensePermissions(user);
  if (!perms.canSettleClaims) return false;
  if (targetUserId && isSelfAction(user, targetUserId)) return false;
  return true;
}
