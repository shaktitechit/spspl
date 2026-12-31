"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  Eye,
  Paperclip,
  Users,
  MessageSquare,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  FileCheck,
  Calendar,
  ChevronDown,
  ChevronRight,
  Layers,
  Table as TableIcon,
  ChevronsUpDown,
  Filter,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import {
  useGetExpensesQuery,
  useApproveExpenseMutation,
  useRejectExpenseMutation,
} from "@/store/api/workPlannerApiSlice";
import { useCreateExpenseMutation } from "@/store/api/expenseApiSlice";
import { ExpenseFormModal, type ExpenseFormPayload } from "./ExpenseFormModal";
import { resolvePublicAssetUrl, withFileAccessToken } from "@/lib/env";
import {
  EXPENSE_CATEGORY_LABELS,
  formatCurrency,
  formatPlanDate,
  renderExpenseStatusBadge,
  renderWorkPlanBadge,
  salesUserLabel,
  stripHtml,
} from "@/components/expensePortal/shared/workPlanUtils";
import {
  canAuthorizeExpenseRecord,
  canApproveExpenseRecord,
  canRejectExpenseRecord,
  canRevertRejectedExpenseRecord,
  canAmendAuthorizationRecord,
  canAmendApprovalRecord,
  resolveExpenseOwnerId,
} from "@/components/expensePortal/shared/expensePermissions";
import { extractRecordYmd, toYmdString, getCurrentMonthRange } from "@/components/expensePortal/shared/dateRangeHelpers";
import { SearchableUserSelect, type UserSelectOption } from "@/components/expensePortal/shared/SearchableUserSelect";
import type { BulkExpenseActionTarget } from "@/components/expensePortal/admin/claims/BulkExpenseActionModal";
import { useExpenseRole } from "@/context/ExpenseRoleContext";
import type {
  AuthUser,
  WorkPlanExpenseRecord,
  WorkPlanExpenseAttachment,
  SeniorRemarkFeedItem,
} from "@/types/workPlanner";

interface ExpenseClaimsTabProps {
  currentUser: AuthUser | null | undefined;
  ownershipScope: "mine" | "team";
  selectedExecutive: string;
  setSelectedExecutive: (id: string) => void;
  executiveOptions: UserSelectOption[];
  dateFrom: string;
  setDateFrom: (d: string) => void;
  dateTo: string;
  setDateTo: (d: string) => void;
  onOpenPreview: (doc: { name: string; url: string; mime?: string }) => void;
  onOpenSeniorRemarks?: (data: {
    planId: string;
    expenseId: string;
    title: string;
    currentStatus: string;
    assigneeName: string;
    remarks: string;
    history: any[];
  }) => void;
  onOpenThread?: (item: any) => void;
  onOpenAuthorizeModal?: (target: { planId: string; expense: WorkPlanExpenseRecord }) => void;
  onOpenApproveModal: (target: { planId: string; expense: WorkPlanExpenseRecord }) => void;
  onOpenAmendModal?: (target: { planId: string; expense: WorkPlanExpenseRecord }) => void;
  onOpenRejectModal: (target: { planId: string; expenseId: string }) => void;
  onOpenRevertModal?: (target: { planId: string; expense: WorkPlanExpenseRecord }) => void;
  onOpenBulkModal?: (target: BulkExpenseActionTarget) => void;
  sessionToken?: string;
  isFinanceMode?: boolean;
}

export function ExpenseClaimsTab({
  currentUser,
  ownershipScope,
  selectedExecutive,
  setSelectedExecutive,
  executiveOptions,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  onOpenPreview,
  onOpenSeniorRemarks,
  onOpenThread,
  onOpenAuthorizeModal,
  onOpenApproveModal,
  onOpenAmendModal,
  onOpenRejectModal,
  onOpenRevertModal,
  onOpenBulkModal,
  sessionToken,
  isFinanceMode,
}: ExpenseClaimsTabProps) {
  const { isCurrentFinanceMode } = useExpenseRole();
  const isFinance = isFinanceMode ?? isCurrentFinanceMode;

  const [statusFilter, setStatusFilter] = useState<string>(isFinance ? "approved" : "all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [claimSourceFilter, setClaimSourceFilter] = useState<"all" | "work_plan" | "direct">("all");
  const [addDirectClaimOpen, setAddDirectClaimOpen] = useState(false);
  const [createDirectClaim, { isLoading: creatingDirectClaim }] = useCreateExpenseMutation();
  const [draftSearch, setDraftSearch] = useState<string>("");
  const [draftExecutive, setDraftExecutive] = useState<string>(selectedExecutive);
  const [draftDateFrom, setDraftDateFrom] = useState<string>(dateFrom);
  const [draftDateTo, setDraftDateTo] = useState<string>(dateTo);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<"grouped" | "flat">("grouped");
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [collapsedUsers, setCollapsedUsers] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [approveExpenseMut] = useApproveExpenseMutation();

  const isViewingSelf =
    ownershipScope === "mine" ||
    (selectedExecutive !== "all" && String(selectedExecutive) === String(currentUser?._id || ""));

  // In admin claim list no draft; in finance only approved shall be shown
  const statusOptions = useMemo(() => {
    return isFinance ? ["approved"] : ["all", "submitted", "authorized", "approved", "rejected"];
  }, [isFinance]);

  // Synchronize statusFilter when switching between admin and finance modes
  useEffect(() => {
    if (isFinance) {
      if (statusFilter !== "approved") {
        setStatusFilter("approved");
        setCurrentPage(1);
      }
    } else if (statusFilter === "draft") {
      setStatusFilter("all");
      setCurrentPage(1);
    }
  }, [isFinance, statusFilter]);

  useEffect(() => {
    setDraftExecutive(selectedExecutive);
  }, [selectedExecutive]);

  useEffect(() => {
    setDraftDateFrom(dateFrom);
  }, [dateFrom]);

  useEffect(() => {
    setDraftDateTo(dateTo);
  }, [dateTo]);

  const currentMonthRange = useMemo(() => getCurrentMonthRange(), []);
  const isCurrentMonthActive = Boolean(
    dateFrom &&
    dateTo &&
    dateFrom === currentMonthRange.from &&
    dateTo === currentMonthRange.to
  );

  const hasActiveFilters = Boolean(
    (!isFinance && statusFilter !== "all") ||
    (selectedExecutive && selectedExecutive !== "all") ||
    (draftExecutive && draftExecutive !== "all") ||
    dateFrom ||
    dateTo ||
    draftDateFrom ||
    draftDateTo ||
    searchQuery ||
    draftSearch
  );

  function applyFilters(overrides?: {
    search?: string;
    executive?: string;
    from?: string;
    to?: string;
  }) {
    const nextSearch = overrides?.search !== undefined ? overrides.search : draftSearch;
    const nextExec = overrides?.executive !== undefined ? overrides.executive : draftExecutive;
    const nextFrom = overrides?.from !== undefined ? overrides.from : draftDateFrom;
    const nextTo = overrides?.to !== undefined ? overrides.to : draftDateTo;

    if (nextFrom && nextTo && nextFrom > nextTo) {
      toast.error("From Date cannot be later than To Date.");
      return;
    }

    setSearchQuery(nextSearch);
    setSelectedExecutive(nextExec);
    setDateFrom(nextFrom);
    setDateTo(nextTo);
    setCurrentPage(1);
  }

  function resetFilters() {
    setStatusFilter(isFinance ? "approved" : "all");
    setDraftExecutive("all");
    setSelectedExecutive("all");
    setDraftDateFrom("");
    setDateFrom("");
    setDraftDateTo("");
    setDateTo("");
    setDraftSearch("");
    setSearchQuery("");
    setCurrentPage(1);
  }

  const queryParams = useMemo(() => {
    const p: Record<string, string | number | undefined> = {
      page: currentPage,
      limit: 100,
    };
    if (isFinance) {
      p.status = "approved";
      p.role = "finance";
    } else if (statusFilter !== "all") {
      p.status = statusFilter;
    }
    if (selectedExecutive && selectedExecutive !== "all") p.user_id = selectedExecutive;
    if (claimSourceFilter !== "all") p.claim_source = claimSourceFilter;
    if (dateFrom) p.from_date = dateFrom;
    if (dateTo) p.to_date = dateTo;
    return p;
  }, [currentPage, isFinance, statusFilter, selectedExecutive, claimSourceFilter, dateFrom, dateTo]);

  const { data: expensesRes, isLoading, refetch } = useGetExpensesQuery(queryParams);

  const expenses = expensesRes?.data || [];
  const total = expensesRes?.total || 0;
  const pages = expensesRes?.pages || 1;

  const showBulkCheckboxes = Boolean(!isFinance && onOpenBulkModal);

  function getExpenseId(exp: WorkPlanExpenseRecord, idx?: number): string {
    return String(exp._id || exp.id || idx || "");
  }

  function toggleSelectId(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectMany(ids: string[]) {
    if (ids.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.every((id) => next.has(id));
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function isExpenseBulkEligible(exp: WorkPlanExpenseRecord): boolean {
    return (
      canAuthorizeExpenseRecord(currentUser, exp) ||
      canApproveExpenseRecord(currentUser, exp) ||
      canRejectExpenseRecord(currentUser, exp) ||
      canRevertRejectedExpenseRecord(currentUser, exp)
    );
  }

  function buildBulkSummary(list: WorkPlanExpenseRecord[], userName?: string) {
    const authorizable = list.filter((e) => canAuthorizeExpenseRecord(currentUser, e));
    const approvable = list.filter((e) => canApproveExpenseRecord(currentUser, e));
    const rejectable = list.filter((e) => canRejectExpenseRecord(currentUser, e));
    const revertable = list.filter((e) => canRevertRejectedExpenseRecord(currentUser, e));
    const sumAmount = (arr: WorkPlanExpenseRecord[]) =>
      arr.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return {
      authorizable,
      authorizableIds: authorizable.map((e) => getExpenseId(e)),
      authorizableAmount: sumAmount(authorizable),
      approvable,
      approvableIds: approvable.map((e) => getExpenseId(e)),
      approvableAmount: sumAmount(approvable),
      rejectable,
      rejectableIds: rejectable.map((e) => getExpenseId(e)),
      rejectableAmount: sumAmount(rejectable),
      revertable,
      revertableIds: revertable.map((e) => getExpenseId(e)),
      revertableAmount: sumAmount(revertable),
      userName,
    };
  }

  async function handleApproveExpense(planId: string, expenseId: string) {
    try {
      await approveExpenseMut({ planId, expenseId }).unwrap();
      toast.success("Expense claim approved successfully");
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to approve expense";
      toast.error(msg);
    }
  }

  interface DateExpenseGroup {
    dateKey: string;
    mainDate: string;
    weekday: string;
    isToday: boolean;
    isYesterday: boolean;
    workPlans: any[];
    hasDirectClaims: boolean;
    expenses: WorkPlanExpenseRecord[];
    totalAmount: number;
    statusCounts: Record<string, number>;
  }

  interface UserExpenseGroup {
    userKey: string;
    userId: string;
    userName: string;
    userEmail: string;
    dateGroups: DateExpenseGroup[];
    totalAmount: number;
    totalExpensesCount: number;
    totalDatesCount: number;
    statusCounts: Record<string, number>;
  }

  function formatGroupDateHeader(dateInput: any): {
    mainDate: string;
    weekday: string;
    isToday: boolean;
    isYesterday: boolean;
  } {
    const ymd = extractRecordYmd(dateInput);
    if (!ymd) {
      return {
        mainDate: dateInput ? formatPlanDate(dateInput) : "Unspecified Date",
        weekday: "",
        isToday: false,
        isYesterday: false,
      };
    }

    const [yearStr, monthStr, dayStr] = ymd.split("-");
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const day = parseInt(dayStr, 10);

    const d = new Date(year, month - 1, day);
    if (isNaN(d.getTime())) {
      return {
        mainDate: formatPlanDate(dateInput),
        weekday: "",
        isToday: false,
        isYesterday: false,
      };
    }

    const now = new Date();
    const todayYmd = toYmdString(now);
    const isToday = ymd === todayYmd;

    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const isYesterday = ymd === toYmdString(yesterdayDate);

    const mainDate = d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const weekday = d.toLocaleDateString("en-IN", { weekday: "long" });

    return { mainDate, weekday, isToday, isYesterday };
  }

  const filteredExpenses = useMemo(() => {
    let list = expenses;
    if (isFinance) {
      list = list.filter((e) => e.status === "approved");
    } else {
      list = list.filter((e) => e.status !== "draft");
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((e) => {
        const cat = (EXPENSE_CATEGORY_LABELS[e.category] || e.category || "").toLowerCase();
        const desc = (e.description || "").toLowerCase();
        const userLabel = salesUserLabel(e.sales_user || (e as any).work_plan?.sales_user || (e as any).work_plan, executiveOptions).toLowerCase();
        return cat.includes(q) || desc.includes(q) || userLabel.includes(q);
      });
    }

    // Sort latest to oldest date order (checking Work Plan of the day first)
    return [...list].sort((a, b) => {
      const wpA = a.work_plan && typeof a.work_plan === "object" ? a.work_plan : null;
      const wpB = b.work_plan && typeof b.work_plan === "object" ? b.work_plan : null;
      const dateA = extractRecordYmd(wpA?.plan_date || a.expense_date || (a as any).createdAt) || "";
      const dateB = extractRecordYmd(wpB?.plan_date || b.expense_date || (b as any).createdAt) || "";
      if (dateA !== dateB) {
        return dateB.localeCompare(dateA); // Latest date first
      }
      const timeA = new Date((a as any).createdAt || a.expense_date || 0).getTime();
      const timeB = new Date((b as any).createdAt || b.expense_date || 0).getTime();
      return timeB - timeA;
    });
  }, [expenses, searchQuery, executiveOptions, isFinance]);

  // Group expenses by User first -> then Date -> then Expenses
  const groupedUserExpenses = useMemo(() => {
    const userMap = new Map<
      string,
      {
        userKey: string;
        userId: string;
        userName: string;
        userEmail: string;
        dateMap: Map<
          string,
          {
            dateKey: string;
            mainDate: string;
            weekday: string;
            isToday: boolean;
            isYesterday: boolean;
            workPlanMap: Map<string, any>;
            hasDirectClaims: boolean;
            expenses: WorkPlanExpenseRecord[];
            totalAmount: number;
            statusCounts: Record<string, number>;
          }
        >;
        totalAmount: number;
        totalExpensesCount: number;
        statusCounts: Record<string, number>;
      }
    >();

    for (const exp of filteredExpenses) {
      const wp = exp.work_plan && typeof exp.work_plan === "object" ? exp.work_plan : null;
      const wpId = wp ? String(wp._id || wp.id || "") : (typeof exp.work_plan === "string" ? exp.work_plan : "");

      const sUserId = resolveExpenseOwnerId(exp);
      const sUserName = salesUserLabel(
        exp.sales_user || wp?.sales_user,
        executiveOptions
      );
      let sUserEmail = "";
      if (typeof exp.sales_user === "object" && exp.sales_user !== null) {
        sUserEmail = (exp.sales_user as any).email || "";
      } else if (wp && typeof wp === "object" && wp.sales_user) {
        const wpUser = wp.sales_user;
        if (typeof wpUser === "object" && wpUser !== null) {
          sUserEmail = wpUser.email || "";
        }
      }

      const userKey = sUserId || sUserName || "unassigned";
      if (!userMap.has(userKey)) {
        userMap.set(userKey, {
          userKey,
          userId: sUserId,
          userName: sUserName,
          userEmail: sUserEmail,
          dateMap: new Map(),
          totalAmount: 0,
          totalExpensesCount: 0,
          statusCounts: {},
        });
      }

      const userEntry = userMap.get(userKey)!;
      if (!userEntry.userEmail && sUserEmail) {
        userEntry.userEmail = sUserEmail;
      }

      const amount = Number(exp.amount) || 0;
      const st = exp.status || "submitted";
      userEntry.totalAmount += amount;
      userEntry.totalExpensesCount += 1;
      userEntry.statusCounts[st] = (userEntry.statusCounts[st] || 0) + 1;

      // Determine date from work plan's plan_date if linked, else expense_date / createdAt
      const rawDate = wp?.plan_date || exp.expense_date || (exp as any).createdAt;
      const ymd = extractRecordYmd(rawDate) || "unknown";

      if (!userEntry.dateMap.has(ymd)) {
        const headerInfo = formatGroupDateHeader(rawDate);
        userEntry.dateMap.set(ymd, {
          dateKey: ymd,
          mainDate: headerInfo.mainDate,
          weekday: headerInfo.weekday,
          isToday: headerInfo.isToday,
          isYesterday: headerInfo.isYesterday,
          workPlanMap: new Map(),
          hasDirectClaims: false,
          expenses: [],
          totalAmount: 0,
          statusCounts: {},
        });
      }

      const dateEntry = userEntry.dateMap.get(ymd)!;
      dateEntry.expenses.push(exp);
      dateEntry.totalAmount += amount;
      dateEntry.statusCounts[st] = (dateEntry.statusCounts[st] || 0) + 1;
      if (wp && wpId) {
        if (!dateEntry.workPlanMap.has(wpId)) {
          dateEntry.workPlanMap.set(wpId, wp);
        }
      } else if (!wpId) {
        dateEntry.hasDirectClaims = true;
      }
    }

    const result: UserExpenseGroup[] = Array.from(userMap.values()).map((u) => {
      const dateGroups: DateExpenseGroup[] = Array.from(u.dateMap.values()).map((d) => {
        const sortedExpenses = [...d.expenses].sort((a, b) => {
          const tA = new Date((a as any).createdAt || a.expense_date || 0).getTime();
          const tB = new Date((b as any).createdAt || b.expense_date || 0).getTime();
          return tB - tA;
        });

        return {
          dateKey: d.dateKey,
          mainDate: d.mainDate,
          weekday: d.weekday,
          isToday: d.isToday,
          isYesterday: d.isYesterday,
          workPlans: Array.from(d.workPlanMap.values()),
          hasDirectClaims: d.hasDirectClaims,
          expenses: sortedExpenses,
          totalAmount: d.totalAmount,
          statusCounts: d.statusCounts,
        };
      });

      // Sort dates descending within each user: latest date first
      dateGroups.sort((a, b) => {
        if (a.dateKey === "unknown") return 1;
        if (b.dateKey === "unknown") return -1;
        return b.dateKey.localeCompare(a.dateKey);
      });

      return {
        userKey: u.userKey,
        userId: u.userId,
        userName: u.userName,
        userEmail: u.userEmail,
        dateGroups,
        totalAmount: u.totalAmount,
        totalExpensesCount: u.totalExpensesCount,
        totalDatesCount: dateGroups.length,
        statusCounts: u.statusCounts,
      };
    });

    // Sort users alphabetically by name
    result.sort((a, b) => a.userName.localeCompare(b.userName));

    return result;
  }, [filteredExpenses, executiveOptions]);

  function toggleDate(dateKey: string) {
    setCollapsedDates((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey],
    }));
  }

  function toggleUser(key: string) {
    setCollapsedUsers((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  const areAllCollapsed = useMemo(() => {
    if (groupedUserExpenses.length === 0) return false;
    return groupedUserExpenses.every((u) => collapsedUsers[u.userKey]);
  }, [groupedUserExpenses, collapsedUsers]);

  function handleToggleAllCollapse() {
    if (areAllCollapsed) {
      setCollapsedUsers({});
      setCollapsedDates({});
    } else {
      const nextCollapsed: Record<string, boolean> = {};
      for (const u of groupedUserExpenses) {
        nextCollapsed[u.userKey] = true;
      }
      setCollapsedUsers(nextCollapsed);
    }
  }

  function renderExpenseRow(exp: WorkPlanExpenseRecord, idx: number, showDateAndUser: boolean) {
    const expId = exp._id || exp.id || String(idx);
    const planId =
      exp.work_plan_id ||
      (typeof exp.work_plan === "string"
        ? exp.work_plan
        : (exp.work_plan as { _id?: string; id?: string })?._id ||
        (exp.work_plan as { _id?: string; id?: string })?.id) ||
      "";
    const categoryName = EXPENSE_CATEGORY_LABELS[exp.category] || exp.category;
    const isBike = exp.category === "Travel" && exp.sub_category === "Private Bike";
    const sUserId = resolveExpenseOwnerId(exp);
    const sUserName = salesUserLabel(
      exp.sales_user || (exp as any).work_plan?.sales_user || (exp as any).work_plan,
      executiveOptions
    );

    const attList: (WorkPlanExpenseAttachment | string)[] = [];
    if (Array.isArray(exp.attachments) && exp.attachments.length > 0) {
      attList.push(...exp.attachments);
    } else if (exp.receipt_attachment) {
      attList.push(exp.receipt_attachment);
    }

    const authRemarks = Array.isArray(exp.authority_remarks) ? exp.authority_remarks : [];
    const latestRemark = authRemarks.length > 0 ? authRemarks[authRemarks.length - 1] : null;
    const hasDirective = authRemarks.length > 0 || Boolean(exp.manager_remarks?.trim());

    const canAuthorize = canAuthorizeExpenseRecord(currentUser, exp);
    const canApprove = canApproveExpenseRecord(currentUser, exp);
    const canAmendAuth = canAmendAuthorizationRecord(currentUser, exp);
    const canAmendAppr = canAmendApprovalRecord(currentUser, exp);
    const canReject = canRejectExpenseRecord(currentUser, exp);
    const canRevert = canRevertRejectedExpenseRecord(currentUser, exp);
    const isSelectable = showBulkCheckboxes && isExpenseBulkEligible(exp);
    const isChecked = isSelectable && selectedIds.has(expId);

    return (
      <tr key={expId} className={`hover:bg-surface-muted/30 transition ${isChecked ? "bg-primary/5" : ""}`}>
        {showBulkCheckboxes && (
          <td className="px-3 py-3 w-9">
            {isSelectable ? (
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleSelectId(expId)}
                className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer"
                aria-label={`Select claim ${categoryName}`}
              />
            ) : null}
          </td>
        )}
        {showDateAndUser && (
          <>
            <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
              {formatPlanDate(exp.expense_date)}
            </td>
            <td className="px-4 py-3 whitespace-nowrap font-semibold text-foreground">
              <div>{sUserName}</div>
              {exp.work_plan && typeof exp.work_plan === "object" && (
                <div className="mt-1">
                  {renderWorkPlanBadge(exp.work_plan)}
                </div>
              )}
            </td>
          </>
        )}
        <td className="px-4 py-3 whitespace-nowrap">
          <span className="font-semibold text-foreground">{categoryName}</span>
          {exp.sub_category && (
            <span className="block text-[10px] text-muted">{exp.sub_category}</span>
          )}
        </td>
        <td className="px-4 py-3 max-w-xs">
          <p className="text-xs text-foreground font-medium line-clamp-2">
            {exp.description || "—"}
          </p>
          {isBike && (exp.total_km != null || exp.rate_per_km != null) && (
            <span className="text-[10px] text-muted block mt-0.5">
              {exp.total_km ?? 0} km × ₹{exp.rate_per_km ?? 0}/km
            </span>
          )}
          {!isFinance && hasDirective && (
            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
              {(() => {
                const isObj =
                  latestRemark?.remark_type === "objection" ||
                  (!latestRemark?.remark_type && /objection/i.test(exp.manager_remarks || ""));
                const isApp =
                  latestRemark?.remark_type === "appreciation" ||
                  (!latestRemark?.remark_type && /appreciation/i.test(exp.manager_remarks || ""));
                const btnColor = isObj
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20"
                  : isApp
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20";
                const label = isObj
                  ? `⚠️ Objection (${authRemarks.length || 1})`
                  : isApp
                    ? `⭐ Appreciation (${authRemarks.length || 1})`
                    : `📋 Senior Directive (${authRemarks.length || 1})`;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      const item = buildExpenseThreadItem(exp, planId);
                      onOpenThread?.(item);
                    }}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${btnColor}`}
                    title="Click to view directive & follow-up thread"
                  >
                    <MessageSquare className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                );
              })()}
              {latestRemark?.remark ? (
                <p className="text-[10px] text-muted italic line-clamp-1 max-w-[200px]">
                  &ldquo;{stripHtml(latestRemark.remark)}&rdquo;
                </p>
              ) : exp.manager_remarks ? (
                <p className="text-[10px] text-muted italic line-clamp-1 max-w-[200px]">
                  &ldquo;{stripHtml(exp.manager_remarks)}&rdquo;
                </p>
              ) : null}
            </div>
          )}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          {attList.length > 0 ? (
            <div className="flex items-center gap-1">
              {attList.slice(0, 2).map((att, aIdx) => {
                const rawUrl = typeof att === "string" ? att : att.url || "";
                const mime = typeof att === "string" ? undefined : att.mime_type;
                const title =
                  typeof att === "string"
                    ? `Receipt ${aIdx + 1}`
                    : att.original_name || `Receipt ${aIdx + 1}`;
                const fullUrl = withFileAccessToken(
                  resolvePublicAssetUrl(rawUrl),
                  sessionToken
                );

                return (
                  <button
                    key={aIdx}
                    type="button"
                    onClick={() => onOpenPreview({ name: title, url: fullUrl, mime })}
                    className="inline-flex items-center gap-1 rounded border border-border bg-surface-muted px-2 py-1 text-[11px] text-foreground hover:bg-surface-muted/80 hover:border-primary/40 transition cursor-pointer"
                  >
                    <Eye className="h-3 w-3 text-primary" />
                    <span>View</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-muted text-[11px]">—</span>
          )}
        </td>
        <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">
          {formatCurrency(exp.amount)}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          {(exp as any).authorized_amount != null || exp.status === "authorized" || exp.status === "approved" ? (
            <div>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {formatCurrency((exp as any).authorized_amount != null ? (exp as any).authorized_amount : exp.amount)}
              </span>
              {(exp as any).authorized_amount != null && (exp as any).authorized_amount !== exp.amount && (
                <span className={`block text-[10px] font-semibold ${(exp as any).authorized_amount < exp.amount ? "text-amber-600 dark:text-amber-400" : "text-sky-600 dark:text-sky-400"}`}>
                  {(exp as any).authorized_amount < exp.amount
                    ? `-${formatCurrency(exp.amount - (exp as any).authorized_amount)}`
                    : `+${formatCurrency((exp as any).authorized_amount - exp.amount)}`}
                </span>
              )}
            </div>
          ) : exp.status === "rejected" ? (
            <span className="text-[11px] text-muted line-through">₹0.00</span>
          ) : (
            <span className="text-[11px] text-muted italic">Pending</span>
          )}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          {exp.status === "approved" ? (
            <div>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(exp.approved_amount != null ? exp.approved_amount : exp.amount)}
              </span>
              {exp.approved_amount != null && exp.approved_amount !== exp.amount && (
                <span className={`block text-[10px] font-semibold ${exp.approved_amount < exp.amount ? "text-amber-600 dark:text-amber-400" : "text-sky-600 dark:text-sky-400"}`}>
                  {exp.approved_amount < exp.amount
                    ? `-${formatCurrency(exp.amount - exp.approved_amount)}`
                    : `+${formatCurrency(exp.approved_amount - exp.amount)}`}
                </span>
              )}
            </div>
          ) : exp.status === "rejected" ? (
            <span className="text-[11px] font-semibold text-rose-500">Rejected</span>
          ) : (
            <span className="text-[11px] text-muted italic">Pending</span>
          )}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          {renderExpenseStatusBadge(exp.status, exp.is_amended, (exp as any).is_authorization_amended)}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          {(exp as any).authorized_by ? (
            <div>
              <span className="font-semibold text-foreground text-xs block">
                {typeof (exp as any).authorized_by === "object"
                  ? (exp as any).authorized_by.name || (exp as any).authorized_by.email
                  : (exp as any).authorized_by}
              </span>
              {(exp as any).authorized_at && (
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 block font-medium">
                  {formatPlanDate((exp as any).authorized_at)}
                </span>
              )}
            </div>
          ) : (exp as any).authorized_amount != null || exp.status === "authorized" ? (
            <span className="text-indigo-600 font-semibold text-xs">Manager</span>
          ) : (
            <span className="text-muted text-[11px]">—</span>
          )}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          {exp.approved_by ? (
            <div>
              <span className="font-semibold text-foreground text-xs block">
                {typeof exp.approved_by === "object"
                  ? (exp.approved_by as any).name || (exp.approved_by as any).email
                  : exp.approved_by}
              </span>
              {exp.approved_at && (
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block font-medium">
                  Approved • {formatPlanDate(exp.approved_at)}
                </span>
              )}
            </div>
          ) : exp.status === "approved" ? (
            <span className="text-emerald-600 font-semibold text-xs">Admin</span>
          ) : (
            <span className="text-muted text-[11px]">—</span>
          )}
        </td>
        <td className="px-4 py-3 text-right whitespace-nowrap">
          <div className="flex items-center justify-end gap-1.5">
            {!isFinance && (
              <button
                type="button"
                onClick={() => {
                  onOpenSeniorRemarks?.({
                    planId: planId || "standalone",
                    expenseId: expId,
                    title: `${categoryName} Claim (${formatCurrency(exp.amount)})`,
                    currentStatus: exp.status,
                    assigneeName: sUserName,
                    remarks: exp.manager_remarks || "",
                    history: exp.authority_remarks || [],
                  });
                }}
                className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                title="Add Supervisory Directive / Remark"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>Remark</span>
              </button>
            )}

            {canAuthorize && (
              <button
                type="button"
                onClick={() => onOpenAuthorizeModal?.({ planId: planId || "standalone", expense: exp })}
                className="rounded bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
              >
                Authorize
              </button>
            )}
            {canApprove && (
              <button
                type="button"
                onClick={() => onOpenApproveModal({ planId: planId || "standalone", expense: exp })}
                className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                Approve
              </button>
            )}
            {canAmendAuth && !isFinance && (
              <button
                type="button"
                onClick={() => onOpenAmendModal?.({ planId: planId || "standalone", expense: exp })}
                className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-500/20 transition cursor-pointer"
                title="Amend Authorization Amount or Revert to Submitted"
              >
                Amend Auth
              </button>
            )}
            {canAmendAppr && !isFinance && (
              <button
                type="button"
                onClick={() => onOpenAmendModal?.({ planId: planId || "standalone", expense: exp })}
                className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                title="Amend Sanctioned Amount or Revoke Approval"
              >
                Amend Approval
              </button>
            )}
            {canReject && (
              <button
                type="button"
                onClick={() => onOpenRejectModal({ planId: planId || "standalone", expenseId: expId })}
                className="rounded bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
              >
                Reject
              </button>
            )}
            {canRevert && !isFinance && onOpenRevertModal && (
              <button
                type="button"
                onClick={() => onOpenRevertModal({ planId: planId || "standalone", expense: exp })}
                className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                title="Revert rejected claim back to submitted"
              >
                Revert
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  }

  function renderExpenseMobileCard(exp: WorkPlanExpenseRecord, idx: number, showDateAndUser: boolean) {
    const expId = exp._id || exp.id || String(idx);
    const planId =
      exp.work_plan_id ||
      (typeof exp.work_plan === "string"
        ? exp.work_plan
        : (exp.work_plan as { _id?: string; id?: string })?._id ||
        (exp.work_plan as { _id?: string; id?: string })?.id) ||
      "";
    const categoryName = EXPENSE_CATEGORY_LABELS[exp.category] || exp.category;
    const isBike = exp.category === "Travel" && exp.sub_category === "Private Bike";
    const sUserId = resolveExpenseOwnerId(exp);
    const sUserName = salesUserLabel(
      exp.sales_user || (exp as any).work_plan?.sales_user || (exp as any).work_plan,
      executiveOptions
    );

    const attList: (WorkPlanExpenseAttachment | string)[] = [];
    if (Array.isArray(exp.attachments) && exp.attachments.length > 0) {
      attList.push(...exp.attachments);
    } else if (exp.receipt_attachment) {
      attList.push(exp.receipt_attachment);
    }

    const authRemarks = Array.isArray(exp.authority_remarks) ? exp.authority_remarks : [];
    const latestRemark = authRemarks.length > 0 ? authRemarks[authRemarks.length - 1] : null;
    const hasDirective = authRemarks.length > 0 || Boolean(exp.manager_remarks?.trim());

    const canAuthorize = canAuthorizeExpenseRecord(currentUser, exp);
    const canApprove = canApproveExpenseRecord(currentUser, exp);
    const canAmendAuth = canAmendAuthorizationRecord(currentUser, exp);
    const canAmendAppr = canAmendApprovalRecord(currentUser, exp);
    const canReject = canRejectExpenseRecord(currentUser, exp);
    const canRevert = canRevertRejectedExpenseRecord(currentUser, exp);
    const isSelectable = showBulkCheckboxes && isExpenseBulkEligible(exp);
    const isChecked = isSelectable && selectedIds.has(expId);

    return (
      <div key={expId} className={`p-4 space-y-2.5 hover:bg-surface-muted/30 transition ${isChecked ? "bg-primary/5" : ""}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            {showBulkCheckboxes && isSelectable && (
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleSelectId(expId)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer shrink-0"
                aria-label={`Select claim ${categoryName}`}
              />
            )}
            <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-foreground">{categoryName}</span>
              {exp.sub_category && (
                <span className="text-[11px] text-muted">• {exp.sub_category}</span>
              )}
            </div>
            {showDateAndUser && (
              <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5 flex-wrap">
                <span>{formatPlanDate(exp.expense_date)}</span>
                <span>•</span>
                <span className="font-medium text-foreground">{sUserName}</span>
                {exp.work_plan && typeof exp.work_plan === "object" && (
                  <div className="w-full mt-1">
                    {renderWorkPlanBadge(exp.work_plan)}
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
          <div className="text-right">
            <div className="text-xs font-extrabold text-foreground">{formatCurrency(exp.amount)}</div>
            {((exp as any).authorized_amount != null || exp.status === "authorized") && (
              <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                Auth: {formatCurrency((exp as any).authorized_amount ?? exp.amount)}
              </div>
            )}
            {exp.status === "approved" && (
              <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                Appr: {formatCurrency(exp.approved_amount ?? exp.amount)}
              </div>
            )}
            <div className="mt-1">{renderExpenseStatusBadge(exp.status, exp.is_amended, (exp as any).is_authorization_amended)}</div>
          </div>
        </div>

        {((exp as any).authorized_by || exp.approved_by) && (
          <div className="flex items-center gap-2 flex-wrap text-[10px] text-muted pt-0.5">
            {(exp as any).authorized_by && (
              <span className="inline-flex items-center gap-1 rounded bg-indigo-500/10 px-1.5 py-0.5 text-indigo-700 dark:text-indigo-400 font-medium">
                <span>Auth:</span>
                <span className="font-semibold">
                  {typeof (exp as any).authorized_by === "object" ? (exp as any).authorized_by.name || (exp as any).authorized_by.email : (exp as any).authorized_by}
                </span>
              </span>
            )}
            {exp.approved_by && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400 font-medium">
                <span>Appr:</span>
                <span className="font-semibold">
                  {typeof exp.approved_by === "object" ? (exp.approved_by as any).name || (exp.approved_by as any).email : exp.approved_by}
                </span>
              </span>
            )}
          </div>
        )}

        {exp.description && <p className="text-xs text-muted line-clamp-2">{exp.description}</p>}
        {isBike && (exp.total_km != null || exp.rate_per_km != null) && (
          <span className="text-[10px] text-muted block">
            {exp.total_km ?? 0} km × ₹{exp.rate_per_km ?? 0}/km
          </span>
        )}

        {/* Senior Directive Callout */}
        {!isFinance && hasDirective && (
          <div className="pt-0.5 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(() => {
                const isObj =
                  latestRemark?.remark_type === "objection" ||
                  (!latestRemark?.remark_type && /objection/i.test(exp.manager_remarks || ""));
                const isApp =
                  latestRemark?.remark_type === "appreciation" ||
                  (!latestRemark?.remark_type && /appreciation/i.test(exp.manager_remarks || ""));
                const btnColor = isObj
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20"
                  : isApp
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20";
                const label = isObj
                  ? `⚠️ Objection (${authRemarks.length || 1})`
                  : isApp
                    ? `⭐ Appreciation (${authRemarks.length || 1})`
                    : `📋 Senior Directive (${authRemarks.length || 1})`;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      const item = buildExpenseThreadItem(exp, planId);
                      onOpenThread?.(item);
                    }}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${btnColor}`}
                  >
                    <MessageSquare className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                );
              })()}
              {exp.manager_remarks && !authRemarks.length && (
                <span className="text-[10px] text-muted italic line-clamp-1">
                  &ldquo;{exp.manager_remarks}&rdquo;
                </span>
              )}
            </div>
          </div>
        )}

        {/* Receipts & Actions */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
          <div>
            {attList.length > 0 && (
              <div className="flex items-center gap-1">
                {attList.slice(0, 2).map((att, aIdx) => {
                  const rawUrl = typeof att === "string" ? att : att.url || "";
                  const mime = typeof att === "string" ? undefined : att.mime_type;
                  const title =
                    typeof att === "string"
                      ? `Receipt ${aIdx + 1}`
                      : att.original_name || `Receipt ${aIdx + 1}`;
                  const fullUrl = withFileAccessToken(
                    resolvePublicAssetUrl(rawUrl),
                    sessionToken
                  );

                  return (
                    <button
                      key={aIdx}
                      type="button"
                      onClick={() => onOpenPreview({ name: title, url: fullUrl, mime })}
                      className="inline-flex items-center gap-1 rounded border border-border bg-surface-muted px-2 py-0.5 text-[10px] text-foreground hover:border-primary/40 transition cursor-pointer"
                    >
                      <Eye className="h-3 w-3 text-primary" />
                      <span>Receipt</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isFinance && (
              <button
                type="button"
                onClick={() => {
                  onOpenSeniorRemarks?.({
                    planId: planId || "standalone",
                    expenseId: expId,
                    title: `${categoryName} Claim (${formatCurrency(exp.amount)})`,
                    currentStatus: exp.status,
                    assigneeName: sUserName,
                    remarks: exp.manager_remarks || "",
                    history: exp.authority_remarks || [],
                  });
                }}
                className="rounded-lg border border-primary/30 bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition cursor-pointer inline-flex items-center gap-1"
                title="Add Directive / Remark"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>Remark</span>
              </button>
            )}
            {canAuthorize && (
              <button
                type="button"
                onClick={() => onOpenAuthorizeModal?.({ planId: planId || "standalone", expense: exp })}
                className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
              >
                Authorize
              </button>
            )}
            {canApprove && (
              <button
                type="button"
                onClick={() => onOpenApproveModal({ planId: planId || "standalone", expense: exp })}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                Approve
              </button>
            )}
            {canAmendAuth && !isFinance && (
              <button
                type="button"
                onClick={() => onOpenAmendModal?.({ planId: planId || "standalone", expense: exp })}
                className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-500/20 transition cursor-pointer"
                title="Amend Authorization Amount or Revert to Submitted"
              >
                Amend Auth
              </button>
            )}
            {canAmendAppr && !isFinance && (
              <button
                type="button"
                onClick={() => onOpenAmendModal?.({ planId: planId || "standalone", expense: exp })}
                className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                title="Amend Sanctioned Amount or Revert Approval"
              >
                Amend Approval
              </button>
            )}
            {canReject && (
              <button
                type="button"
                onClick={() => onOpenRejectModal({ planId: planId || "standalone", expenseId: expId })}
                className="rounded-lg bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
              >
                Reject
              </button>
            )}
            {canRevert && !isFinance && onOpenRevertModal && (
              <button
                type="button"
                onClick={() => onOpenRevertModal({ planId: planId || "standalone", expense: exp })}
                className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                title="Revert rejected claim back to submitted"
              >
                Revert
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  function buildExpenseThreadItem(exp: WorkPlanExpenseRecord, pId: string): SeniorRemarkFeedItem {
    const authRemarks = Array.isArray(exp.authority_remarks) ? exp.authority_remarks : [];
    const r = authRemarks.length > 0 ? authRemarks[authRemarks.length - 1] : ({} as any);
    const sUserId = resolveExpenseOwnerId(exp);
    const sUserName = salesUserLabel(exp.sales_user || (exp as any).work_plan?.sales_user || (exp as any).work_plan, executiveOptions);
    const expId = exp._id || exp.id || "";
    const categoryName = EXPENSE_CATEGORY_LABELS[exp.category] || exp.category;
    const amountStr = exp.amount != null ? `₹${exp.amount}` : "";
    const expTitle = `${categoryName} Claim ${amountStr ? `(${amountStr})` : ""} - ${exp.description || "Expense"}`;

    const isObjectionNote =
      r.remark_type === "objection" ||
      (!r.remark_type && /objection/i.test(exp.manager_remarks || ""));
    const isAppreciationNote =
      r.remark_type === "appreciation" ||
      (!r.remark_type && /appreciation/i.test(exp.manager_remarks || ""));
    const computedRemarkType = isObjectionNote
      ? "objection"
      : isAppreciationNote
        ? "appreciation"
        : (r.remark_type || "instruction");

    return {
      id: String(r._id || `${expId}_expense`),
      remark_id: String(r._id || "latest"),
      target_type: "expense",
      plan_id: String(pId || ""),
      target_id: String(expId),
      plan_date: exp.expense_date || undefined,
      title: expTitle,
      location: exp.vendor_name || exp.sub_category || exp.bill_number || "",
      sales_user: {
        _id: sUserId,
        name: sUserName,
        email: typeof exp.sales_user === "object" ? (exp.sales_user as any).email || "" : "",
      },
      senior_user: {
        _id: String(r.user || ""),
        name: r.user_name || "Senior Authority",
        role: r.role || "Senior Authority",
      },
      remark: r.remark || exp.manager_remarks || "",
      remark_type: computedRemarkType,
      priority: computedRemarkType === "objection" ? (r.priority || "high") : (r.priority || "medium"),
      expected_followup_date: r.expected_followup_date || null,
      status: r.status || "pending_response",
      followup_remarks: Array.isArray(r.followup_remarks) ? r.followup_remarks : [],
      resolution_remarks: r.resolution_remarks || "",
      resolved_at: r.resolved_at || null,
      resolved_by: r.resolved_by || null,
      resolved_by_name: r.resolved_by_name || "",
      created_at: r.created_at || (exp as any).updatedAt || (exp as any).createdAt || new Date().toISOString(),
    };
  }

  return (
    <div className="space-y-3.5">
      {/* Status Filter Tabs */}
      <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1.5 overflow-x-auto scrollbar-none">
        {statusOptions.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              if (isFinance) return;
              setStatusFilter(st);
              setCurrentPage(1);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize whitespace-nowrap active:scale-95 transition shrink-0 cursor-pointer ${statusFilter === st
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
          >
            {st === "all" ? "All Claims" : st === "approved" && isFinance ? "Approved Claims" : st}
          </button>
        ))}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 bg-card p-3 rounded-2xl border border-border shadow-2xs flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted pointer-events-none" />
          <input
            type="text"
            value={draftSearch}
            onChange={(e) => setDraftSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyFilters();
              }
            }}
            placeholder="Search category, description, executive..."
            className="w-full rounded-lg border border-border bg-surface-muted pl-9 pr-3 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
        </div>

        {executiveOptions.length > 0 && (
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-muted shrink-0" />
            <SearchableUserSelect
              options={executiveOptions}
              value={draftExecutive}
              onChange={(val) => setDraftExecutive(val)}
              allLabel="All Users"
              buttonClassName="min-w-[155px] max-w-[210px]"
            />
          </div>
        )}

        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            type="date"
            value={draftDateFrom}
            onChange={(e) => setDraftDateFrom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyFilters();
              }
            }}
            className="rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
          <span className="text-xs text-muted">to</span>
          <input
            type="date"
            value={draftDateTo}
            onChange={(e) => setDraftDateTo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyFilters();
              }
            }}
            className="rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() => {
              const range = getCurrentMonthRange();
              setDraftDateFrom(range.from);
              setDraftDateTo(range.to);
              applyFilters({ from: range.from, to: range.to });
            }}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${isCurrentMonthActive
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-surface-muted text-muted hover:text-foreground hover:bg-card"
              }`}
            title="Filter to current month"
          >
            This Month
          </button>
          <select
            value={claimSourceFilter}
            onChange={(e) => {
              setClaimSourceFilter(e.target.value as "all" | "work_plan" | "direct");
              setCurrentPage(1);
            }}
            className="rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          >
            <option value="all">All Sources</option>
            <option value="work_plan">Work Plan Claims</option>
            <option value="direct">Direct Claims</option>
          </select>
          <button
            type="button"
            onClick={() => applyFilters()}
            disabled={isLoading}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer whitespace-nowrap shadow-2xs disabled:opacity-50"
            title="Apply search, user, and date filters"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Filter</span>
          </button>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 active:scale-95 transition cursor-pointer whitespace-nowrap"
          >
            Clear Filters
          </button>
        )}
        {!isFinance && (
          <button
            type="button"
            onClick={() => setAddDirectClaimOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer whitespace-nowrap shadow-2xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Direct Claim</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isLoading}
          className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
          title="Refresh table"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
        </button>

        {/* View mode toggle */}
        <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-muted p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("grouped")}
            className={`rounded px-2 py-1 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${viewMode === "grouped"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
              }`}
            title="Group by User & Date"
          >
            <Layers className="h-3 w-3" />
            <span className="hidden sm:inline">Grouped</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("flat")}
            className={`rounded px-2 py-1 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${viewMode === "flat"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted hover:text-foreground"
              }`}
            title="Flat table view"
          >
            <TableIcon className="h-3 w-3" />
            <span className="hidden sm:inline">Table</span>
          </button>
        </div>
      </div>

      {/* ───────────── BULK SELECTION BAR ───────────── */}
      {showBulkCheckboxes && selectedIds.size > 0 && (() => {
        const selectedExpenses = filteredExpenses.filter((e, idx) =>
          selectedIds.has(getExpenseId(e, idx))
        );
        if (selectedExpenses.length === 0) return null;
        const bulk = buildBulkSummary(selectedExpenses);
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-foreground">
                {selectedExpenses.length} claim{selectedExpenses.length !== 1 ? "s" : ""} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-[11px] font-semibold text-muted hover:text-foreground underline cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {bulk.authorizableIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenBulkModal?.({
                      mode: "authorize",
                      expenseIds: bulk.authorizableIds,
                      expenses: bulk.authorizable,
                      totalAmount: bulk.authorizableAmount,
                    })
                  }
                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                >
                  Authorize ({bulk.authorizableIds.length})
                </button>
              )}
              {bulk.approvableIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenBulkModal?.({
                      mode: "approve",
                      expenseIds: bulk.approvableIds,
                      expenses: bulk.approvable,
                      totalAmount: bulk.approvableAmount,
                    })
                  }
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                >
                  Approve ({bulk.approvableIds.length})
                </button>
              )}
              {bulk.rejectableIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenBulkModal?.({
                      mode: "reject",
                      expenseIds: bulk.rejectableIds,
                      expenses: bulk.rejectable,
                      totalAmount: bulk.rejectableAmount,
                    })
                  }
                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 transition cursor-pointer"
                >
                  Reject ({bulk.rejectableIds.length})
                </button>
              )}
              {bulk.revertableIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenBulkModal?.({
                      mode: "revert",
                      expenseIds: bulk.revertableIds,
                      expenses: bulk.revertable,
                      totalAmount: bulk.revertableAmount,
                    })
                  }
                  className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700 transition cursor-pointer"
                >
                  Restore ({bulk.revertableIds.length})
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* ───────────── GROUPED VIEW ───────────── */}
      {viewMode === "grouped" && (
        <div className="space-y-3">
          {isLoading ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted">
              Loading expense claims…
            </div>
          ) : groupedUserExpenses.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted">
              No expense claims found.
            </div>
          ) : (
            <>
              {/* Collapse-all toolbar */}
              <div className="flex items-center justify-between px-1">
                <p className="text-[11px] text-muted">
                  <span className="font-semibold text-foreground">{groupedUserExpenses.length}</span>{" "}
                  user{groupedUserExpenses.length !== 1 ? "s" : ""} ·{" "}
                  <span className="font-semibold text-foreground">{filteredExpenses.length}</span> expense
                  {filteredExpenses.length !== 1 ? "s" : ""}
                </p>
                <button
                  type="button"
                  onClick={handleToggleAllCollapse}
                  className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
                >
                  <ChevronsUpDown className="h-3 w-3" />
                  {areAllCollapsed ? "Expand All" : "Collapse All"}
                </button>
              </div>

              {groupedUserExpenses.map((userGroup) => {
                const isUserCollapsed = !!collapsedUsers[userGroup.userKey];
                const initials = userGroup.userName
                  .split(" ")
                  .slice(0, 2)
                  .map((w: string) => w[0]?.toUpperCase() || "")
                  .join("");
                const userAllExpenses = userGroup.dateGroups.flatMap((d) => d.expenses);
                const userSelectedExpenses = showBulkCheckboxes
                  ? userAllExpenses.filter((e, idx) => selectedIds.has(getExpenseId(e, idx)))
                  : [];
                const userBulk =
                  showBulkCheckboxes && userSelectedExpenses.length > 0
                    ? buildBulkSummary(userSelectedExpenses, userGroup.userName)
                    : null;

                return (
                  <div
                    key={userGroup.userKey}
                    className="rounded-xl border border-border bg-card overflow-hidden shadow-xs"
                  >
                    {/* ── USER HEADER ── */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleUser(userGroup.userKey)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleUser(userGroup.userKey);
                        }
                      }}
                      className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-surface-muted/60 hover:bg-surface-muted transition cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {showBulkCheckboxes && (() => {
                          const userEligibleIds = userAllExpenses
                            .filter((e) => isExpenseBulkEligible(e))
                            .map((e, idx) => getExpenseId(e, idx));
                          if (userEligibleIds.length === 0) return null;
                          const allUserChecked = userEligibleIds.every((id) => selectedIds.has(id));
                          return (
                            <input
                              type="checkbox"
                              checked={allUserChecked}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => toggleSelectMany(userEligibleIds)}
                              className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer shrink-0"
                              aria-label={`Select all claims for ${userGroup.userName}`}
                              title="Select all eligible claims for this user"
                            />
                          );
                        })()}
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-extrabold">
                          {initials}
                        </div>
                        <div>
                          <span className="text-sm font-bold text-foreground">
                            {userGroup.userName}
                          </span>
                          {userGroup.userEmail && (
                            <span className="block text-[10px] text-muted">
                              {userGroup.userEmail}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 ml-1 flex-wrap">
                          <span className="text-[11px] text-muted">
                            {userGroup.totalDatesCount} date{userGroup.totalDatesCount !== 1 ? "s" : ""}
                          </span>
                          <span className="text-muted">·</span>
                          <span className="text-[11px] text-muted">
                            {userGroup.totalExpensesCount} claim{userGroup.totalExpensesCount !== 1 ? "s" : ""}
                          </span>
                          <span className="text-muted">·</span>
                          <span className="text-xs font-bold text-foreground">
                            {formatCurrency(userGroup.totalAmount)}
                          </span>
                          {/* Status summary pills */}
                          <div className="hidden sm:flex items-center gap-1">
                            {Object.entries(userGroup.statusCounts).map(([st, cnt]) => (
                              <span key={st} className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-card border border-border text-muted">
                                {st} {cnt}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        {userBulk && (
                          <div
                            className="flex items-center gap-1 flex-wrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                              {userBulk.authorizableIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenBulkModal?.({
                                      mode: "authorize",
                                      expenseIds: userBulk.authorizableIds,
                                      expenses: userBulk.authorizable,
                                      totalAmount: userBulk.authorizableAmount,
                                      userName: userGroup.userName,
                                    })
                                  }
                                  className="rounded-lg bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                                >
                                  Authorize ({userBulk.authorizableIds.length})
                                </button>
                              )}
                              {userBulk.approvableIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenBulkModal?.({
                                      mode: "approve",
                                      expenseIds: userBulk.approvableIds,
                                      expenses: userBulk.approvable,
                                      totalAmount: userBulk.approvableAmount,
                                      userName: userGroup.userName,
                                    })
                                  }
                                  className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                                >
                                  Approve ({userBulk.approvableIds.length})
                                </button>
                              )}
                              {userBulk.rejectableIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenBulkModal?.({
                                      mode: "reject",
                                      expenseIds: userBulk.rejectableIds,
                                      expenses: userBulk.rejectable,
                                      totalAmount: userBulk.rejectableAmount,
                                      userName: userGroup.userName,
                                    })
                                  }
                                  className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-2 py-1 text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 transition cursor-pointer"
                                >
                                  Reject ({userBulk.rejectableIds.length})
                                </button>
                              )}
                              {userBulk.revertableIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenBulkModal?.({
                                      mode: "revert",
                                      expenseIds: userBulk.revertableIds,
                                      expenses: userBulk.revertable,
                                      totalAmount: userBulk.revertableAmount,
                                      userName: userGroup.userName,
                                    })
                                  }
                                  className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 transition cursor-pointer"
                                >
                                  Restore ({userBulk.revertableIds.length})
                                </button>
                              )}
                          </div>
                        )}
                        {isUserCollapsed ? (
                          <ChevronRight className="h-4 w-4 text-muted shrink-0" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-muted shrink-0" />
                        )}
                      </div>
                    </div>

                    {/* ── DATE GROUPS UNDER USER ── */}
                    {!isUserCollapsed && (
                      <div className="divide-y divide-border/60">
                        {userGroup.dateGroups.map((dateGroup) => {
                          const dateCollapseKey = `${userGroup.userKey}__${dateGroup.dateKey}`;
                          const isDateCollapsed = !!collapsedDates[dateCollapseKey];
                          const dateSelectedExpenses = showBulkCheckboxes
                            ? dateGroup.expenses.filter((e, idx) => selectedIds.has(getExpenseId(e, idx)))
                            : [];
                          const dateBulk =
                            showBulkCheckboxes && dateSelectedExpenses.length > 0
                              ? buildBulkSummary(dateSelectedExpenses, `${userGroup.userName} · ${dateGroup.mainDate}`)
                              : null;
                          const dateEligibleIds = showBulkCheckboxes
                            ? dateGroup.expenses
                                .filter((e) => isExpenseBulkEligible(e))
                                .map((e, idx) => getExpenseId(e, idx))
                            : [];
                          const allDateSelected =
                            dateEligibleIds.length > 0 &&
                            dateEligibleIds.every((id) => selectedIds.has(id));

                          return (
                            <div key={dateCollapseKey}>
                              {/* Date sub-header */}
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() => toggleDate(dateCollapseKey)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    toggleDate(dateCollapseKey);
                                  }
                                }}
                                className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-card hover:bg-surface-muted/40 transition cursor-pointer text-left"
                              >
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  {showBulkCheckboxes && dateEligibleIds.length > 0 && (
                                    <input
                                      type="checkbox"
                                      checked={allDateSelected}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={() => toggleSelectMany(dateEligibleIds)}
                                      className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer shrink-0"
                                      aria-label={`Select all claims for ${dateGroup.mainDate}`}
                                      title="Select all eligible claims for this date"
                                    />
                                  )}
                                  <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                                  <div className="flex items-baseline gap-2 flex-wrap">
                                    <span className="text-xs font-semibold text-foreground">
                                      {dateGroup.mainDate}
                                    </span>
                                    {dateGroup.weekday && (
                                      <span className="text-[11px] text-muted">{dateGroup.weekday}</span>
                                    )}
                                    {dateGroup.isToday && (
                                      <span className="text-[10px] font-extrabold uppercase bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded-full">
                                        Today
                                      </span>
                                    )}
                                    {dateGroup.isYesterday && (
                                      <span className="text-[10px] font-extrabold uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded-full">
                                        Yesterday
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 ml-1 flex-wrap">
                                    <span className="text-[11px] text-muted">
                                      {dateGroup.expenses.length} claim{dateGroup.expenses.length !== 1 ? "s" : ""}
                                    </span>
                                    <span className="text-muted">·</span>
                                    <span className="text-xs font-bold text-foreground">
                                      {formatCurrency(dateGroup.totalAmount)}
                                    </span>
                                    {/* Status summary pills */}
                                    <div className="hidden sm:flex items-center gap-1">
                                      {Object.entries(dateGroup.statusCounts).map(([st, cnt]) => (
                                        <span key={st} className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-surface-muted border border-border text-muted">
                                          {st} {cnt}
                                        </span>
                                      ))}
                                    </div>
                                    {/* Work Plan Badges */}
                                    <div className="hidden lg:flex items-center gap-1 ml-1">
                                      {dateGroup.workPlans.length > 0 ? (
                                        dateGroup.workPlans.map((wp) => (
                                          <React.Fragment key={String(wp._id || wp.id)}>
                                            {renderWorkPlanBadge(wp)}
                                          </React.Fragment>
                                        ))
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-muted italic bg-surface-muted/50 border border-border/50">
                                          Direct Claim
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                  {dateBulk && (
                                    <div
                                      className="flex items-center gap-1 flex-wrap"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {dateBulk.authorizableIds.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onOpenBulkModal?.({
                                              mode: "authorize",
                                              expenseIds: dateBulk.authorizableIds,
                                              expenses: dateBulk.authorizable,
                                              totalAmount: dateBulk.authorizableAmount,
                                              userName: `${userGroup.userName} · ${dateGroup.mainDate}`,
                                            })
                                          }
                                          className="rounded bg-indigo-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                                        >
                                          Authorize ({dateBulk.authorizableIds.length})
                                        </button>
                                      )}
                                      {dateBulk.approvableIds.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onOpenBulkModal?.({
                                              mode: "approve",
                                              expenseIds: dateBulk.approvableIds,
                                              expenses: dateBulk.approvable,
                                              totalAmount: dateBulk.approvableAmount,
                                              userName: `${userGroup.userName} · ${dateGroup.mainDate}`,
                                            })
                                          }
                                          className="rounded bg-emerald-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                                        >
                                          Approve ({dateBulk.approvableIds.length})
                                        </button>
                                      )}
                                      {dateBulk.rejectableIds.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onOpenBulkModal?.({
                                              mode: "reject",
                                              expenseIds: dateBulk.rejectableIds,
                                              expenses: dateBulk.rejectable,
                                              totalAmount: dateBulk.rejectableAmount,
                                              userName: `${userGroup.userName} · ${dateGroup.mainDate}`,
                                            })
                                          }
                                          className="rounded bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 transition cursor-pointer"
                                        >
                                          Reject ({dateBulk.rejectableIds.length})
                                        </button>
                                      )}
                                      {dateBulk.revertableIds.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onOpenBulkModal?.({
                                              mode: "revert",
                                              expenseIds: dateBulk.revertableIds,
                                              expenses: dateBulk.revertable,
                                              totalAmount: dateBulk.revertableAmount,
                                              userName: `${userGroup.userName} · ${dateGroup.mainDate}`,
                                            })
                                          }
                                          className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 transition cursor-pointer"
                                        >
                                          Restore ({dateBulk.revertableIds.length})
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {isDateCollapsed ? (
                                    <ChevronRight className="h-3.5 w-3.5 text-muted shrink-0" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5 text-muted shrink-0" />
                                  )}
                                </div>
                              </div>

                              {/* Expenses for this user on this date */}
                              {!isDateCollapsed && (
                                <>
                                  {/* Day Work Plan Details Bar */}
                                  <div className="flex items-center justify-between gap-3 px-4 py-2 bg-surface-muted/30 border-b border-border/60 text-xs flex-wrap">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-[11px] font-bold text-muted uppercase tracking-wider">
                                        Day Work Plan:
                                      </span>
                                      {dateGroup.workPlans.length > 0 ? (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          {dateGroup.workPlans.map((wp) => (
                                            <React.Fragment key={String(wp._id || wp.id)}>
                                              {renderWorkPlanBadge(wp)}
                                            </React.Fragment>
                                          ))}
                                          {dateGroup.hasDirectClaims && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-muted bg-surface-muted/50 border border-border/50">
                                              + Direct Claims
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-muted bg-surface-muted/50 border border-border/50">
                                          Direct Claims (No Work Plan)
                                        </span>
                                      )}
                                    </div>
                                    {dateGroup.workPlans.length === 1 && dateGroup.workPlans[0]?.status && (
                                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-card border border-border text-muted">
                                        Plan: {dateGroup.workPlans[0].status}
                                      </span>
                                    )}
                                  </div>
                                  {/* Mobile cards */}
                                  <div className="md:hidden divide-y divide-border/50 bg-surface-muted/10">
                                    {dateGroup.expenses.map((exp, idx) =>
                                      renderExpenseMobileCard(exp, idx, false)
                                    )}
                                  </div>

                                  {/* Desktop table */}
                                  <div className="hidden md:block overflow-x-auto bg-surface-muted/10">
                                    <table className="w-full text-left text-xs text-muted">
                                      <thead className="border-b border-border/60 bg-surface-muted/30 text-[10px] font-semibold uppercase text-muted">
                                        <tr>
                                          {showBulkCheckboxes && <th className="px-3 py-2 w-9" />}
                                          <th className="px-4 py-2">Category</th>
                                          <th className="px-4 py-2">Description / Breakdown</th>
                                          <th className="px-4 py-2">Receipts</th>
                                          <th className="px-4 py-2">Claimed</th>
                                          <th className="px-4 py-2">Authorized</th>
                                          <th className="px-4 py-2">Approved</th>
                                          <th className="px-4 py-2">Status</th>
                                          <th className="px-4 py-2">Authorized By</th>
                                          <th className="px-4 py-2">Approved By</th>
                                          <th className="px-4 py-2 text-right">Actions</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-border/50">
                                        {dateGroup.expenses.map((exp, idx) =>
                                          renderExpenseRow(exp, idx, false)
                                        )}
                                      </tbody>
                                      {dateGroup.expenses.length > 1 && (
                                        <tfoot className="border-t border-border/60 bg-surface-muted/20">
                                          <tr>
                                            <td colSpan={3} className="px-4 py-2 text-[11px] font-semibold text-foreground">
                                              Subtotal — {dateGroup.mainDate}
                                            </td>
                                            <td className="px-4 py-2 text-xs font-extrabold text-foreground whitespace-nowrap">
                                              {formatCurrency(dateGroup.totalAmount)}
                                            </td>
                                            <td colSpan={6} />
                                          </tr>
                                        </tfoot>
                                      )}
                                    </table>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}

                        {/* User total footer */}
                        {userGroup.totalDatesCount > 1 && (
                          <div className="px-4 py-2.5 bg-surface-muted/40 flex items-center justify-between border-t border-border/60">
                            <span className="text-[11px] text-muted font-semibold">
                              User Total — {userGroup.userName}
                            </span>
                            <span className="text-sm font-extrabold text-foreground">
                              {formatCurrency(userGroup.totalAmount)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {/* Pagination (grouped mode) */}
          {pages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs">
              <div className="text-muted">
                Page <span className="font-semibold text-foreground">{currentPage}</span> of{" "}
                <span className="font-semibold text-foreground">{pages}</span> ({total} total)
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1 || isLoading}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pages || isLoading}
                  onClick={() => setCurrentPage((p) => Math.min(pages, p + 1))}
                  className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ───────────── FLAT TABLE VIEW ───────────── */}
      {viewMode === "flat" && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {/* Mobile View */}
          <div className="md:hidden divide-y divide-border">
            {isLoading ? (
              <div className="p-8 text-center text-xs text-muted">Loading expense claims…</div>
            ) : filteredExpenses.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">No expense claims found.</div>
            ) : (
              filteredExpenses.map((exp, idx) => renderExpenseMobileCard(exp, idx, true))
            )}
          </div>

          {/* Desktop View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs text-muted">
              <thead className="border-b border-border bg-surface-muted/50 text-[11px] font-semibold uppercase text-foreground">
                <tr>
                  {showBulkCheckboxes && (() => {
                    const flatEligibleIds = filteredExpenses
                      .filter((e) => isExpenseBulkEligible(e))
                      .map((e, idx) => getExpenseId(e, idx));
                    const allFlatChecked =
                      flatEligibleIds.length > 0 &&
                      flatEligibleIds.every((id) => selectedIds.has(id));
                    return (
                      <th className="px-3 py-3 w-9">
                        {flatEligibleIds.length > 0 ? (
                          <input
                            type="checkbox"
                            checked={allFlatChecked}
                            onChange={() => toggleSelectMany(flatEligibleIds)}
                            className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer"
                            aria-label="Select all claims"
                          />
                        ) : null}
                      </th>
                    );
                  })()}
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Executive</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description / Breakdown</th>
                  <th className="px-4 py-3">Receipts</th>
                  <th className="px-4 py-3">Claimed</th>
                  <th className="px-4 py-3">Authorized</th>
                  <th className="px-4 py-3">Approved</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Authorized By</th>
                  <th className="px-4 py-3">Approved By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr>
                    <td colSpan={12} className="p-8 text-center text-xs text-muted">
                      Loading expense claims…
                    </td>
                  </tr>
                ) : filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="p-8 text-center text-xs text-muted">
                      No expense claims found.
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp, idx) => renderExpenseRow(exp, idx, true))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
              <div className="text-muted">
                Showing page <span className="font-semibold text-foreground">{currentPage}</span> of{" "}
                <span className="font-semibold text-foreground">{pages}</span> ({total} items)
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1 || isLoading}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pages || isLoading}
                  onClick={() => setCurrentPage((p) => Math.min(pages, p + 1))}
                  className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ExpenseFormModal
        open={addDirectClaimOpen}
        isSaving={creatingDirectClaim}
        directMode={true}
        userOptions={executiveOptions.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
        }))}
        onClose={() => setAddDirectClaimOpen(false)}
        onConfirm={async (payload: ExpenseFormPayload) => {
          try {
            await createDirectClaim(payload as any).unwrap();
            toast.success(payload.status === "draft" ? "Saved claim as draft" : "Direct expense claim submitted");
            setAddDirectClaimOpen(false);
            refetch();
          } catch (err: any) {
            toast.error(err?.data?.message || "Failed to create direct claim");
          }
        }}
      />
    </div>
  );
}
