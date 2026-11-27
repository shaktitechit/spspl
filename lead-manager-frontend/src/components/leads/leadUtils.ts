/**
 * @fileoverview Lead Management utilities: badge formatters, labels, colors, and helpers.
 * @module components/portal/shared/leads/leadUtils
 */
import {
  type LeadPriority,
  type LeadStatus,
  type LeadFollowUpType,
} from "@/store/api";

export const LEAD_STATUS_CONFIG: Record<
  LeadStatus,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  new: {
    label: "New",
    bg: "bg-blue-50 dark:bg-blue-950/40",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800",
    dot: "bg-blue-500",
  },
  assigned: {
    label: "Assigned",
    bg: "bg-indigo-50 dark:bg-indigo-950/40",
    text: "text-indigo-700 dark:text-indigo-300",
    border: "border-indigo-200 dark:border-indigo-800",
    dot: "bg-indigo-500",
  },
  follow_up: {
    label: "Follow Up",
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800",
    dot: "bg-amber-500",
  },
  quotation: {
    label: "Quotation",
    bg: "bg-purple-50 dark:bg-purple-950/40",
    text: "text-purple-700 dark:text-purple-300",
    border: "border-purple-200 dark:border-purple-800",
    dot: "bg-purple-500",
  },
  won: {
    label: "Won",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800",
    dot: "bg-emerald-500",
  },
  lost: {
    label: "Lost",
    bg: "bg-rose-50 dark:bg-rose-950/40",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-200 dark:border-rose-800",
    dot: "bg-rose-500",
  },
  converted: {
    label: "Converted",
    bg: "bg-teal-50 dark:bg-teal-950/40",
    text: "text-teal-700 dark:text-teal-300",
    border: "border-teal-200 dark:border-teal-800",
    dot: "bg-teal-500",
  },
};

export const LEAD_PRIORITY_CONFIG: Record<
  LeadPriority,
  { label: string; bg: string; text: string; border: string }
> = {
  low: {
    label: "Low",
    bg: "bg-slate-100 dark:bg-slate-800",
    text: "text-slate-600 dark:text-slate-300",
    border: "border-slate-200 dark:border-slate-700",
  },
  medium: {
    label: "Medium",
    bg: "bg-blue-50 dark:bg-blue-950/30",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800",
  },
  high: {
    label: "High",
    bg: "bg-amber-50 dark:bg-amber-950/30",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800",
  },
  urgent: {
    label: "Urgent",
    bg: "bg-rose-50 dark:bg-rose-950/30",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-200 dark:border-rose-800",
  },
};

export const FOLLOWUP_TYPE_CONFIG: Record<
  LeadFollowUpType,
  { label: string; icon: string }
> = {
  call: { label: "Phone Call", icon: "Phone" },
  meeting: { label: "Meeting", icon: "Users" },
  email: { label: "Email", icon: "Mail" },
  whatsapp: { label: "WhatsApp", icon: "MessageSquare" },
  visit: { label: "Site Visit", icon: "MapPin" },
  demo: { label: "Product Demo", icon: "Tv" },
  note: { label: "Team Note", icon: "StickyNote" },
  other: { label: "Other", icon: "HelpCircle" },
};

export const DEFAULT_INDUSTRIES: string[] = [
  "Healthcare & Hospitals",
  "Manufacturing & Industrial",
  "IT, Telecom & Data Centers",
  "Banking, Financial Services & Insurance (BFSI)",
  "Education & Institutions",
  "Government & Public Sector / PSU",
  "Defense & Aerospace",
  "Commercial Real Estate & Offices",
  "Retail & Hospitality",
  "Energy, Oil & Gas",
  "Power Generation & Solar EPC",
  "Infrastructure, Construction & EPC",
  "Transportation & Logistics",
  "Pharmaceuticals & Chemicals",
  "Agriculture & Food Processing",
  "Automotive & Electric Vehicles (EV)",
  "Residential & Housing Societies",
  "Other",
];

export function formatCurrencyINR(amount?: number | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Convert a Date object or date string to local YYYY-MM-DD.
 * Prevents UTC timezone shifting (e.g. 00:00 IST becoming 18:30 previous day UTC).
 */
export function toLocalYmd(input?: Date | string | null): string {
  if (!input) return "";
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
  }
  const d = typeof input === "string" ? new Date(input) : input;
  if (isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatLeadDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  try {
    const trimmed = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split("-").map(Number);
      const localDate = new Date(y, m - 1, d);
      return localDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
    const d = new Date(trimmed);
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(dateStr);
  }
}

export function formatLeadDateTime(dateStr?: string | null): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

export function isFollowUpOverdue(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const target = new Date(dateStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return target < startOfToday;
}

export function isFollowUpToday(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const target = new Date(dateStr);
  const now = new Date();
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate()
  );
}

/**
 * Standard lifecycle transitions allowed for regular sales representatives.
 * Forward progression only: passing one stage disables previous stages.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  new: ["assigned", "follow_up", "quotation", "won", "lost", "converted"],
  assigned: ["new", "follow_up", "quotation", "won", "lost", "converted"],
  follow_up: ["assigned", "quotation", "won", "lost", "converted"],
  quotation: ["follow_up", "won", "lost", "converted"],
  won: ["converted"], // No lost option after won
  lost: ["new", "assigned", "follow_up", "quotation"], // Reopening/transitions require admin
  converted: [], // Terminal
};

export type AuthUserLike = {
  _id?: string;
  id?: string;
  department?: string;
  role?: string;
  permissionCodes?: string[];
} | null | undefined;

export const LEAD_ASSIGNABLE_DEPTS = ["sales", "admin", "finance"] as const;
export type LeadAssignableDept = (typeof LEAD_ASSIGNABLE_DEPTS)[number];

export function assignFieldForDept(
  _dept?: string
): "assigned_sales" | "assigned_admin" | "assigned_finance" | null {
  return null;
}

export type LeadAssigneeLike = {
  _id: string;
  name: string;
  email?: string;
  department?: string;
} | null | undefined;

export const LEAD_DEPARTMENT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "UPS/Batteries", label: "UPS/Batteries" },
  { value: "Solar", label: "Solar" },
  { value: "RO", label: "RO" },
  { value: "Works/Servo", label: "Works/Servo" },
  { value: "AMC", label: "AMC" },
  { value: "Audit", label: "Audit" },
];

/** Extract list of departments from a lead (handles both `departments` array and comma-separated `department`) */
export function getLeadDepartments(lead: { department?: string; departments?: string[] } | null | undefined): string[] {
  if (!lead) return [];
  if (Array.isArray(lead.departments) && lead.departments.length > 0) {
    return lead.departments.filter(Boolean);
  }
  if (lead.department) {
    return lead.department
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);
  }
  return [];
}

/** Resolve a lead's single primary assignee and deduplicated secondary assignees. */
export function splitLeadAssignees(lead: {
  assigned_to?: LeadAssigneeLike;
  assigned_users?: LeadAssigneeLike[];
} | null | undefined): {
  primary: Exclude<LeadAssigneeLike, null | undefined> | null;
  secondary: Array<Exclude<LeadAssigneeLike, null | undefined>>;
} {
  if (!lead) return { primary: null, secondary: [] };
  const usersList = Array.isArray(lead.assigned_users)
    ? lead.assigned_users.filter((u): u is Exclude<LeadAssigneeLike, null | undefined> => Boolean(u && u._id))
    : [];

  const primaryObj =
    lead.assigned_to && typeof lead.assigned_to === "object" && lead.assigned_to._id
      ? lead.assigned_to
      : usersList[0] || null;

  const primaryId = primaryObj?._id ? String(primaryObj._id) : "";
  const seen = new Set<string>(primaryId ? [primaryId] : []);
  const secondary: Array<Exclude<LeadAssigneeLike, null | undefined>> = [];

  for (const u of usersList) {
    const uid = String(u._id);
    if (!seen.has(uid)) {
      seen.add(uid);
      secondary.push(u);
    }
  }

  return { primary: primaryObj, secondary };
}

/** Compact label for list/detail: "John Doe" or "John Doe, Jane Smith" or "Unassigned" */
export function formatLeadAssignees(lead: {
  assigned_to?: LeadAssigneeLike;
  assigned_users?: LeadAssigneeLike[];
} | null | undefined): string {
  const { primary, secondary } = splitLeadAssignees(lead);
  const names = [primary?.name, ...secondary.map((u) => u.name)].filter(Boolean);
  return names.length > 0 ? names.join(", ") : "Unassigned";
}

/** Returns true if user has a senior role on lead manager portal (admin, manager, coordinator) */
export function isSeniorLeadRole(user: AuthUserLike): boolean {
  if (!user) return false;
  return isAdmin(user as any) || isManager(user as any) || isCoordinator(user as any);
}

/** Returns true if user can quick add new products to the catalog (coordinator, manager, admin; not executive) */
export function canQuickAddProduct(user: AuthUserLike): boolean {
  return isSeniorLeadRole(user);
}

/** Returns true if the user is in the admin department */
export function isAdminDept(user: AuthUserLike): boolean {
  if (!user) return false;
  return user.department === "admin" || user.role === "admin";
}

/** Returns the normalized department string for the user */
export function getUserDepartment(user: AuthUserLike): string {
  return user?.department || user?.role || "sales";
}

/** Human-readable label for a department */
export function getDeptLabel(dept: string): string {
  if (!dept) return "";
  if (dept.includes(",")) {
    return dept
      .split(",")
      .map((d) => getDeptLabel(d.trim()))
      .filter(Boolean)
      .join(", ");
  }
  const match = LEAD_DEPARTMENT_OPTIONS.find(
    (opt) => opt.value.toLowerCase() === dept.trim().toLowerCase()
  );
  if (match) return match.label;
  switch (dept?.toLowerCase()) {
    case "sales": return "Sales";
    case "admin": return "Admin";
    case "finance": return "Finance";
    case "dispatch": return "Dispatch";
    case "account": return "Account";
    case "operations": return "Operations";
    default: return dept ? dept.charAt(0).toUpperCase() + dept.slice(1) : "";
  }
}

/** Checks if user can assign to a given target department */
export function canAssignToDept(user: AuthUserLike, targetDept: string): boolean {
  if (!user) return false;
  if (isLeadAdmin(user)) return true;
  // Admin (and sales/finance) only their own dept; admin is further locked to self in UI
  return getUserDepartment(user) === targetDept;
}

/**
 * Checks if a user is assigned to / has access to the lead_manager portal.
 */
export function isUserInLeadManagerPortal(user: {
  _id?: string;
  name?: string;
  department?: string;
  role?: string;
  portals?: Array<{ portal_code?: string; portal?: string; access_roles?: string[] }>;
}): boolean {
  if (!user) return false;

  if (Array.isArray(user.portals) && user.portals.length > 0) {
    const portalAccess = user.portals.find(
      (p) => p && (p.portal_code === "lead_manager" || (p as any).portal === "lead_manager")
    );
    if (portalAccess && Array.isArray(portalAccess.access_roles)) {
      return portalAccess.access_roles.some((r) =>
        ["admin", "manager", "coordinator", "executive"].includes(String(r).toLowerCase())
      );
    }
  }

  const role = String(user.role || "").toLowerCase();
  if (role === "admin" || role === "manager" || role === "coordinator" || role === "executive") return true;

  return false;
}

/** Lead Manager portal user with `admin` in access_roles (always eligible as quotation signatory). */
export function isLeadManagerPortalAdminUser(user: {
  role?: string;
  portals?: Array<{ portal_code?: string; portal?: string; access_roles?: string[] }>;
}): boolean {
  if (!user) return false;
  if (Array.isArray(user.portals)) {
    const portalAccess = user.portals.find(
      (p) => p && (p.portal_code === "lead_manager" || (p as { portal?: string }).portal === "lead_manager")
    );
    if (portalAccess && Array.isArray(portalAccess.access_roles)) {
      return portalAccess.access_roles.some((r) => String(r).toLowerCase() === "admin");
    }
  }
  const mainRole = String(user.role || "").toLowerCase();
  return mainRole === "admin" || mainRole.includes("admin");
}

/** Returns the formatted portal role for a user on lead_manager portal. */
export function getLeadManagerPortalRole(user: {
  role?: string;
  portals?: Array<{ portal_code?: string; portal?: string; access_roles?: string[] }>;
}): string {
  if (!user) return "";
  if (Array.isArray(user.portals)) {
    const portalAccess = user.portals.find(
      (p) => p && (p.portal_code === "lead_manager" || (p as any).portal === "lead_manager" || p.portal_code === "sales" || (p as any).portal === "sales")
    );
    if (portalAccess && Array.isArray(portalAccess.access_roles)) {
      const roles = portalAccess.access_roles.map((r) => String(r).toLowerCase());
      if (roles.includes("admin")) return "Admin";
      if (roles.includes("manager")) return "Manager";
      if (roles.includes("coordinator")) return "Coordinator";
      if (roles.includes("executive")) return "Executive";
    }
  }
  const mainRole = String(user.role || "").toLowerCase();
  if (mainRole === "admin" || mainRole.includes("admin")) return "Admin";
  if (mainRole === "manager" || mainRole.includes("manager")) return "Manager";
  if (mainRole === "coordinator" || mainRole.includes("coordinator")) return "Coordinator";
  if (mainRole === "executive" || mainRole.includes("executive")) return "Executive";
  return "";
}

type SignatoryUserRow = {
  _id?: string;
  id?: string;
  name?: string;
  role?: string;
  portals?: Array<{ portal_code?: string; portal?: string; access_roles?: string[] }>;
};

/**
 * Signatory dropdown: all Lead Manager portal admins + managers/coordinators in the caller's team scope.
 */
export function buildQuotationSignatoryUsers<T extends SignatoryUserRow>(
  usersList: T[],
  options: {
    filterByTeam: (list: T[]) => T[];
    withSelfInList: (list: T[], self?: T | null) => T[];
    selfUser?: T | null;
  }
): T[] {
  const { filterByTeam, withSelfInList, selfUser } = options;

  const portalAdmins = usersList.filter(
    (u) => isLeadManagerPortalAdminUser(u) || getLeadManagerPortalRole(u) === "Admin"
  );
  const teamManagers = usersList.filter((u) => {
    const role = getLeadManagerPortalRole(u);
    return role === "Manager" || role === "Coordinator";
  });
  const scopedTeam = withSelfInList(filterByTeam(teamManagers), selfUser ?? undefined);

  const byId = new Map<string, T>();
  for (const u of portalAdmins) {
    const id = String(u._id ?? u.id ?? "");
    if (id) byId.set(id, u);
  }
  for (const u of scopedTeam) {
    const id = String(u._id ?? u.id ?? "");
    if (id) byId.set(id, u);
  }

  return Array.from(byId.values()).sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""))
  );
}

export type FollowUpSalesRep = {
  _id?: string;
  name: string;
  isPrimary?: boolean;
};

/**
 * Returns all assigned sales representatives for a follow-up (supporting multiple assignees on the lead).
 */
/**
 * Resolves the primary sales representative who owns this follow-up.
 * Follow-up action items belong strictly to the primary assignee.
 */
export function getFollowUpSalesReps(fu: {
  lead?: {
    assigned_to?: { _id?: string; name?: string } | string | null;
    assigned_users?: Array<{ _id?: string; name?: string }>;
  } | string | null;
  quotation?: {
    sales_person_name?: string;
    sales_person_user?: { _id?: string; name?: string } | string | null;
  } | string | null;
  created_by?: { _id?: string; name?: string } | string | null;
}): FollowUpSalesRep[] {
  const result: FollowUpSalesRep[] = [];

  const leadObj = typeof fu.lead === "object" && fu.lead !== null ? fu.lead : null;

  // 1. Primary assignee on the lead
  if (leadObj?.assigned_to && typeof leadObj.assigned_to === "object" && leadObj.assigned_to.name?.trim()) {
    return [
      {
        _id: leadObj.assigned_to._id,
        name: leadObj.assigned_to.name.trim(),
        isPrimary: true,
      },
    ];
  }

  // 2. Fallback to first user in assigned_users as primary assignee if assigned_to not populated
  if (Array.isArray(leadObj?.assigned_users) && leadObj.assigned_users.length > 0) {
    const first = leadObj.assigned_users[0];
    if (first && typeof first === "object" && first.name?.trim()) {
      return [
        {
          _id: first._id,
          name: first.name.trim(),
          isPrimary: true,
        },
      ];
    }
  }

  // 3. If quotation follow-up, check quotation sales person
  const quoteObj = typeof fu.quotation === "object" && fu.quotation !== null ? fu.quotation : null;
  if (quoteObj?.sales_person_name?.trim()) {
    return [{ name: quoteObj.sales_person_name.trim(), isPrimary: true }];
  }
  const sp = quoteObj?.sales_person_user;
  if (sp && typeof sp === "object" && sp.name?.trim()) {
    return [{ _id: sp._id, name: sp.name.trim(), isPrimary: true }];
  }

  // 4. Fallback to follow-up creator if completely unassigned
  if (result.length === 0 && fu.created_by && typeof fu.created_by === "object" && fu.created_by.name?.trim()) {
    result.push({
      _id: (fu.created_by as any)._id,
      name: fu.created_by.name.trim(),
    });
  }

  return result;
}

/** Display name for follow-up owner: all lead assignees, quotation sales rep, or creator. */
export function getFollowUpSalesRepName(fu: {
  lead?: {
    assigned_to?: { name?: string } | string | null;
    assigned_users?: Array<{ name?: string }>;
  } | string | null;
  quotation?: {
    sales_person_name?: string;
    sales_person_user?: { name?: string } | string | null;
  } | string | null;
  created_by?: { name?: string } | string | null;
}): string {
  const reps = getFollowUpSalesReps(fu as any);
  if (reps.length > 0) {
    return reps.map((r) => r.name).join(", ");
  }
  return "Unassigned";
}

/** Display name for designated follow-up assignee (all lead assignees or quotation sales rep). */
export function getFollowUpAssigneeName(fu: {
  lead?: {
    assigned_to?: { name?: string } | string | null;
    assigned_users?: Array<{ name?: string }>;
  } | string | null;
  quotation?: {
    sales_person_name?: string;
    sales_person_user?: { name?: string } | string | null;
  } | string | null;
}): string {
  const reps = getFollowUpSalesReps(fu as any);
  if (reps.length > 0) {
    return reps.map((r) => r.name).join(", ");
  }
  return "Unassigned";
}

/** Display name for who created the follow-up or originating lead/quotation. */
export function getFollowUpCreatorName(fu: {
  created_by?: { name?: string } | string | null;
  lead?: { created_by?: { name?: string } | string | null } | string | null;
  quotation?: { created_by?: { name?: string } | string | null } | string | null;
}): string {
  if (fu.created_by && typeof fu.created_by === "object" && fu.created_by.name) {
    return fu.created_by.name;
  }
  const leadObj = typeof fu.lead === "object" && fu.lead !== null ? fu.lead : null;
  if (leadObj?.created_by && typeof leadObj.created_by === "object" && leadObj.created_by.name) {
    return leadObj.created_by.name;
  }
  const quoteObj = typeof fu.quotation === "object" && fu.quotation !== null ? fu.quotation : null;
  if (quoteObj?.created_by && typeof quoteObj.created_by === "object" && quoteObj.created_by.name) {
    return quoteObj.created_by.name;
  }
  return "System / Unknown";
}

export type FollowUpUserRole = "primary" | "secondary" | "creator";

export interface FollowUpRoleBreakdown {
  primaryAssigneeId: string | null;
  secondaryAssigneeIds: string[];
  assigneeIds: string[];
  creatorIds: string[];
  isPrimary: boolean;
  isSecondary: boolean;
  isCreator: boolean;
  roles: FollowUpUserRole[];
}

function extractUserId(ref: { _id?: string } | string | null | undefined): string | null {
  if (!ref) return null;
  if (typeof ref === "object") return ref._id ? String(ref._id) : null;
  return String(ref);
}

/**
 * Computes primary assignee, secondary assignees, and creator IDs for a follow-up,
 * along with the given user's role flags.
 */
export function getFollowUpRoleBreakdown(
  fu: {
    created_by?: { _id?: string } | string | null;
    lead?:
      | {
          assigned_to?: { _id?: string } | string | null;
          assigned_users?: Array<{ _id?: string } | string>;
          created_by?: { _id?: string } | string | null;
        }
      | string
      | null;
    quotation?:
      | {
          sales_person_user?: { _id?: string } | string | null;
          created_by?: { _id?: string } | string | null;
        }
      | string
      | null;
  },
  userId?: string | null
): FollowUpRoleBreakdown {
  const leadObj = typeof fu.lead === "object" && fu.lead !== null ? fu.lead : null;
  const quoteObj = typeof fu.quotation === "object" && fu.quotation !== null ? fu.quotation : null;

  let primaryAssigneeId = extractUserId(leadObj?.assigned_to);
  if (!primaryAssigneeId && Array.isArray(leadObj?.assigned_users) && leadObj.assigned_users.length > 0) {
    primaryAssigneeId = extractUserId(leadObj.assigned_users[0]);
  }
  if (!primaryAssigneeId && quoteObj?.sales_person_user) {
    primaryAssigneeId = extractUserId(quoteObj.sales_person_user);
  }

  const secondarySet = new Set<string>();
  if (Array.isArray(leadObj?.assigned_users)) {
    for (const u of leadObj.assigned_users) {
      const id = extractUserId(u);
      if (id && id !== primaryAssigneeId) {
        secondarySet.add(id);
      }
    }
  }
  const secondaryAssigneeIds = Array.from(secondarySet);
  // Follow-ups belong exclusively to the primary assignee
  const assigneeIds = primaryAssigneeId ? [primaryAssigneeId] : [];

  const creatorSet = new Set<string>();
  const fuCreatorId = extractUserId(fu.created_by);
  if (fuCreatorId) creatorSet.add(fuCreatorId);
  const leadCreatorId = extractUserId(leadObj?.created_by);
  if (leadCreatorId) creatorSet.add(leadCreatorId);
  const quoteCreatorId = extractUserId(quoteObj?.created_by);
  if (quoteCreatorId) creatorSet.add(quoteCreatorId);
  const creatorIds = Array.from(creatorSet);

  const uid = userId ? String(userId) : "";
  const isPrimary = Boolean(uid && primaryAssigneeId === uid);
  const isSecondary = Boolean(uid && secondarySet.has(uid));
  const isCreator = Boolean(uid && creatorSet.has(uid));

  // Follow-up task role badges: follow-ups are owned by primary assignee only
  const roles: FollowUpUserRole[] = [];
  if (isPrimary) roles.push("primary");
  if (isCreator && !primaryAssigneeId) roles.push("creator");

  return {
    primaryAssigneeId,
    secondaryAssigneeIds,
    assigneeIds,
    creatorIds,
    isPrimary,
    isSecondary,
    isCreator,
    roles,
  };
}

export type FollowUpUserEntity = {
  _id?: string;
  name?: string;
  email?: string;
  department?: string;
};

export type FollowUpAssigneesDetails = {
  primaryUser: FollowUpUserEntity | null;
  secondaryUsers: FollowUpUserEntity[];
};

/**
 * Extracts populated user details for primary assignee and secondary assignees.
 * Used for table columns and display chips.
 */
export function getFollowUpAssigneesDetails(fu: {
  lead?: {
    assigned_to?: FollowUpUserEntity | string | null;
    assigned_users?: Array<FollowUpUserEntity | string>;
    created_by?: FollowUpUserEntity | string | null;
  } | string | null;
  quotation?: {
    sales_person_name?: string;
    sales_person_user?: FollowUpUserEntity | string | null;
    created_by?: FollowUpUserEntity | string | null;
  } | string | null;
  created_by?: FollowUpUserEntity | string | null;
}): FollowUpAssigneesDetails {
  const leadObj = typeof fu.lead === "object" && fu.lead !== null ? fu.lead : null;
  const quoteObj = typeof fu.quotation === "object" && fu.quotation !== null ? fu.quotation : null;

  // Resolve Primary User object
  let primaryUser: FollowUpUserEntity | null = null;
  if (leadObj?.assigned_to && typeof leadObj.assigned_to === "object") {
    primaryUser = leadObj.assigned_to;
  } else if (
    Array.isArray(leadObj?.assigned_users) &&
    leadObj.assigned_users.length > 0 &&
    typeof leadObj.assigned_users[0] === "object"
  ) {
    primaryUser = leadObj.assigned_users[0];
  } else if (quoteObj?.sales_person_user && typeof quoteObj.sales_person_user === "object") {
    primaryUser = quoteObj.sales_person_user;
  } else if (quoteObj?.sales_person_name) {
    primaryUser = { name: quoteObj.sales_person_name };
  } else if (fu.created_by && typeof fu.created_by === "object") {
    primaryUser = fu.created_by;
  } else if (leadObj?.created_by && typeof leadObj.created_by === "object") {
    primaryUser = leadObj.created_by;
  }

  const primaryId = primaryUser?._id ? String(primaryUser._id) : "";

  // Resolve Secondary Users list
  const secondaryUsers: FollowUpUserEntity[] = [];
  if (Array.isArray(leadObj?.assigned_users)) {
    for (const u of leadObj.assigned_users) {
      if (typeof u === "object" && u !== null) {
        const uid = u._id ? String(u._id) : "";
        if (uid && uid !== primaryId && !secondaryUsers.some((s) => String(s._id) === uid)) {
          secondaryUsers.push(u);
        }
      }
    }
  }

  return { primaryUser, secondaryUsers };
}

import { isAdmin, isCoordinator, isManager, isExecutive } from "@/utils/authStorage";

/**
 * Checks if the user is an admin for lead management (strictly checks lead_manager portal admin role).
 */
export function isLeadAdmin(user: AuthUserLike, _portalHome: string = ""): boolean {
  void _portalHome;
  return isAdmin(user as any);
}

/**
 * Checks if the user has manager role on lead_manager portal.
 */
export function isLeadManagerRole(user: AuthUserLike, _portalHome: string = ""): boolean {
  void _portalHome;
  return isManager(user as any);
}

/**
 * Checks if the user has coordinator role on lead_manager portal.
 */
export function isLeadCoordinatorRole(user: AuthUserLike, _portalHome: string = ""): boolean {
  void _portalHome;
  return isCoordinator(user as any);
}

/**
 * Checks if the user has executive role on lead_manager portal.
 */
export function isLeadExecutiveRole(user: AuthUserLike, _portalHome: string = ""): boolean {
  void _portalHome;
  return isExecutive(user as any);
}

/**
 * Checks if user can convert leads to customer / submit order (Admin or Manager).
 */
export function canConvertLead(user: AuthUserLike, portalHome: string = ""): boolean {
  return isLeadAdmin(user, portalHome) || isLeadManagerRole(user, portalHome);
}

/**
 * Checks if user can assign / reassign leads to executives.
 */
export function canAssignLead(user: AuthUserLike, portalHome: string = ""): boolean {
  return (
    isLeadAdmin(user, portalHome) ||
    isLeadManagerRole(user, portalHome) ||
    isLeadCoordinatorRole(user, portalHome)
  );
}

/**
 * Checks if user can soft-delete or restore leads.
 */
export function canDeleteLead(user: AuthUserLike, portalHome: string = ""): boolean {
  return isLeadAdmin(user, portalHome);
}

/**
 * Checks if user can configure Lead Masters (Sources, Lost reasons).
 */
export function canManageLeadMasters(user: AuthUserLike, portalHome: string = ""): boolean {
  return isLeadAdmin(user, portalHome);
}

/**
 * Checks if follow-up scheduling is permissible for the given lead status.
 * Follow-up schedule is NOT available once a lead is Won, Lost, or Converted.
 */
export function canScheduleFollowUp(status: LeadStatus | string): boolean {
  return status !== "won" && status !== "lost" && status !== "converted";
}

/**
 * Checks if quotation creation is permissible for the given lead status.
 * Quotations cannot be created once a lead is Lost.
 */
export function canCreateQuotation(status: LeadStatus | string): boolean {
  return status !== "lost";
}

export function canViewQuotationsModule(user: AuthUserLike, _portalHome: string = ""): boolean {
  void _portalHome;
  return (
    isAdmin(user as any) ||
    isManager(user as any) ||
    isCoordinator(user as any) ||
    isExecutive(user as any)
  );
}

export function canManageQuotations(user: AuthUserLike, _portalHome: string = ""): boolean {
  void _portalHome;
  return isAdmin(user as any) || isManager(user as any) || isCoordinator(user as any);
}

/**
 * Both Lead Managers and Sales Executives can view lead estimated values and pricing.
 */
export function canViewLeadPricing(user: AuthUserLike, portalHome: string = ""): boolean {
  void user;
  void portalHome;
  return true;
}

export function leadLineValue(product?: { quantity?: number; target_price?: number } | null): number {
  return Math.max(0, Number(product?.quantity || 0) * Number(product?.target_price || 0));
}

export function leadEstimatedValue(lead?: {
  estimated_value?: number | null;
  products?: Array<{ quantity?: number; target_price?: number }> | null;
} | null): number {
  const direct = Number(lead?.estimated_value || 0);
  if (direct > 0) return direct;
  if (!Array.isArray(lead?.products) || lead.products.length === 0) return 0;
  return lead.products.reduce((sum, p) => sum + leadLineValue(p), 0);
}

const STAGE_ORDER: Record<string, number> = {
  new: 0,
  assigned: 1,
  follow_up: 2,
  quotation: 3,
  won: 4,
  converted: 5,
};

/**
 * Returns the list of selectable statuses.
 */
export function getSelectableStatuses(
  currentStatus: LeadStatus,
  isAdmin: boolean
): { status: LeadStatus; isAllowed: boolean }[] {
  const modalStatuses: LeadStatus[] = [
    "new",
    "assigned",
    "follow_up",
    "quotation",
    "won",
    "lost",
    "converted",
  ];

  const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
  const currentIdx = STAGE_ORDER[currentStatus];

  return modalStatuses.map((st) => {
    if (st === currentStatus) {
      return { status: st, isAllowed: false }; // Current status already set
    }

    if (isAdmin) {
      // In admin override mode, don't allow 'lost' if already 'won' or 'converted'
      if ((currentStatus === "won" || currentStatus === "converted") && st === "lost") {
        return { status: st, isAllowed: false };
      }
      return { status: st, isAllowed: true };
    }

    // After won or converted, lost option is disallowed
    if ((currentStatus === "won" || currentStatus === "converted") && st === "lost") {
      return { status: st, isAllowed: false };
    }

    // Check if target is a previous/passed stage in the linear pipeline
    const targetIdx = STAGE_ORDER[st];
    if (currentIdx !== undefined && targetIdx !== undefined && targetIdx < currentIdx) {
      return { status: st, isAllowed: false };
    }

    // Check if transition is allowed
    const isAllowed = allowedNext.includes(st);

    return {
      status: st,
      isAllowed,
    };
  });
}

