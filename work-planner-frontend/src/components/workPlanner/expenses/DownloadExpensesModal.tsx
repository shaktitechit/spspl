"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  X,
  Download,
  FileSpreadsheet,
  Filter,
  Search,
  RefreshCw,
  Calendar,
  IndianRupee,
  ShieldCheck,
  Wallet,
  Table,
  SlidersHorizontal,
  RotateCcw,
  Users,
  CreditCard,
  Building2,
  Receipt,
  FileText,
  ExternalLink,
  Eye,
  Layers,
  List,
} from "lucide-react";
import {
  useLazyGetExpensesQuery,
  useLazyGetTourAdvancesQuery,
  useLazyGetExpenseSettlementsQuery,
  useGetTeamTreeQuery,
  useGetMyTeamQuery,
} from "@/store/api/workPlannerApiSlice";
import {
  WORK_PLAN_EXPENSE_CATEGORIES,
  WORK_PLAN_EXPENSE_PAYMENT_MODES,
  WORK_PLAN_TRAVEL_SUB_CATEGORIES,
  type WorkPlanExpenseRecord,
  type WorkPlanTourAdvanceRecord,
  type WorkPlanExpenseSettlementRecord,
  type ExpenseAttachmentItem,
} from "@/types/workPlanner";
import {
  formatPlanDate,
  salesUserLabel,
  WORK_PLAN_EXPENSE_STATUS_TABS,
  renderExpenseStatusBadge,
  renderWorkPlanBadge,
  formatWorkPlanTasksVisits,
  formatWorkPlanLocation,
  formatWorkPlanSummaryText,
} from "../shared/workPlanUtils";
import { calculateDateRange, type DateFilterPreset, toYmdString } from "../dashboard/DashboardDateFilter";
import { getAllowedScopesForUser, getDefaultScopeForUser } from "../dashboard/DashboardFilterBar";
import type { DashboardScope } from "../dashboard/types";
import { usePdfCompanyLetterhead } from "../shared/pdfCompanyLetterhead";
import { downloadPdfReport } from "../shared/exportPdfReport";
import { downloadExcelReport } from "../shared/exportExcelReport";
import { isWpAdmin, isWpElevated, readSessionFromStorage } from "@/utils/authStorage";
import { FilePreviewModal, useFilePreview } from "../shared/FilePreviewModal";

export type DownloadExpensesModalProps = {
  open: boolean;
  expenses?: WorkPlanExpenseRecord[];
  onClose: () => void;
  lockToUserId?: string;
  initialScope?: DashboardScope;
  defaultTab?: ReportTab;
  title?: string;
};

type ReportDatePreset = "all" | DateFilterPreset;
type ReportTab = "claims";

function formatMoney(n?: number) {
  const v = Number(n) || 0;
  return v.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function resolveExpenseSalesUser(e?: WorkPlanExpenseRecord | null) {
  if (!e) return "";
  if (typeof e.work_plan === "object" && e.work_plan !== null && e.work_plan.sales_user) {
    return salesUserLabel(e.work_plan.sales_user);
  }
  return salesUserLabel(e.sales_user);
}

function extractRecordYmd(dateVal: any): string {
  if (!dateVal) return "";
  const s = String(dateVal);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  try {
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  } catch { }
  return "";
}

function formatModalDateHeader(rawDate: any): {
  mainDate: string;
  weekday: string;
  isToday: boolean;
  isYesterday: boolean;
} {
  const ymd = extractRecordYmd(rawDate);
  const now = new Date();
  const todayYmd = now.toISOString().slice(0, 10);
  const yest = new Date(now.getTime() - 86400000);
  const yesterdayYmd = yest.toISOString().slice(0, 10);

  const isToday = ymd === todayYmd;
  const isYesterday = ymd === yesterdayYmd;

  if (!rawDate) {
    return { mainDate: "Unknown Date", weekday: "", isToday: false, isYesterday: false };
  }
  try {
    const d = new Date(rawDate);
    if (isNaN(d.getTime())) {
      return { mainDate: String(rawDate), weekday: "", isToday, isYesterday };
    }
    const weekday = d.toLocaleDateString("en-IN", { weekday: "long" });
    const mainDate = d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    return { mainDate, weekday, isToday, isYesterday };
  } catch {
    return { mainDate: String(rawDate), weekday: "", isToday, isYesterday };
  }
}

export function DownloadExpensesModal({
  open,
  expenses: initialExpenses = [],
  onClose,
  lockToUserId,
  initialScope,
  defaultTab = "claims",
  title,
}: DownloadExpensesModalProps) {
  const letterhead = usePdfCompanyLetterhead();
  const sessionUser = useMemo(() => readSessionFromStorage()?.user, []);
  const adminRole = isWpAdmin(sessionUser);
  const elevatedRole = isWpElevated(sessionUser);
  const allowedScopes = useMemo(() => getAllowedScopesForUser(sessionUser), [sessionUser]);
  const [reportScope, setReportScope] = useState<DashboardScope>(
    () => initialScope || getDefaultScopeForUser(sessionUser)
  );

  useEffect(() => {
    if (open && initialScope) {
      setReportScope(initialScope);
    }
  }, [open, initialScope]);

  const [activeTab, setActiveTab] = useState<ReportTab>(defaultTab);

  useEffect(() => {
    if (open && defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [open, defaultTab]);

  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [loading, setLoading] = useState(false);

  // Data sets
  const [claimsItems, setClaimsItems] = useState<WorkPlanExpenseRecord[]>([]);
  const [advancesItems, setAdvancesItems] = useState<WorkPlanTourAdvanceRecord[]>([]);
  const [settlementsItems, setSettlementsItems] = useState<WorkPlanExpenseSettlementRecord[]>([]);

  // File Preview Hook
  const { previewDoc, previewBlobUrl, previewLoading, openPreview, closePreview, downloadFile } =
    useFilePreview();

  // Filter Panel Toggle & States
  const [showFilterPanel, setShowFilterPanel] = useState(true);
  const [datePreset, setDatePreset] = useState<ReportDatePreset>("all");
  const todayYmd = toYmdString(new Date());
  const [customFrom, setCustomFrom] = useState(todayYmd);
  const [customTo, setCustomTo] = useState(todayYmd);

  // Common & specific filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subCategoryFilter, setSubCategoryFilter] = useState("all");
  const [paymentModeFilter, setPaymentModeFilter] = useState("all");
  const [claimSourceFilter, setClaimSourceFilter] = useState<"all" | "work_plan" | "direct">("all");
  const [vendorLocationFilter, setVendorLocationFilter] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [executiveFilter, setExecutiveFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [claimsViewMode, setClaimsViewMode] = useState<"grouped" | "flat">("grouped");

  // Hierarchy Queries (Strict portal role filtered)
  const { data: tree } = useGetTeamTreeQuery(undefined, { skip: !adminRole });
  const { data: myTeamData } = useGetMyTeamQuery(undefined, { skip: !elevatedRole || adminRole });

  // Build team options
  const teamOptions = useMemo<Array<{ id: string; name: string; memberIds: string[] }>>(() => {
    if (!elevatedRole) return [];
    if (adminRole && tree) {
      const mgrs = [...(tree?.managers || []), ...(tree?.coordinators || [])] as Array<{
        _id?: string;
        id?: string;
        name: string;
        report_ids?: string[];
      }>;
      return mgrs.map((m) => {
        const mId = String(m._id || m.id || "");
        const reportIds = (m.report_ids || []).map(String);
        return { id: mId, name: `${m.name}'s Team`, memberIds: [mId, ...reportIds] };
      });
    }
    if (elevatedRole && !adminRole && sessionUser?._id) {
      const myTeamMembers = (myTeamData?.members || []) as Array<{ _id?: string; id?: string }>;
      const memberIds = [
        String(sessionUser._id),
        ...myTeamMembers.map((m) => String(m._id || m.id || "")),
      ];
      return [{ id: String(sessionUser._id), name: "My Reporting Team", memberIds }];
    }
    return [];
  }, [adminRole, elevatedRole, tree, myTeamData, sessionUser]);

  // Executive dropdown list from hierarchy
  const executiveOptions = useMemo<Array<{ id: string; name: string }>>(() => {
    if (!elevatedRole) return [];
    if (adminRole && tree) {
      const all: Array<{ _id?: string; id?: string; name: string }> = [
        ...(tree.executives || []),
        ...(tree.managers || []),
        ...(tree.coordinators || []),
      ];
      const seen = new Set<string>();
      return all
        .filter((u) => {
          const id = String(u._id || u.id || "");
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        .map((u) => ({ id: String(u._id || u.id), name: u.name }));
    }
    if (myTeamData?.members) {
      return (myTeamData.members as Array<{ _id?: string; id?: string; name: string }>).map((m) => ({
        id: String(m._id || m.id),
        name: m.name,
      }));
    }
    return [];
  }, [adminRole, elevatedRole, tree, myTeamData]);

  // Selected team member IDs
  const selectedTeamMemberIds = useMemo<Set<string> | null>(() => {
    if (teamFilter === "all") return null;
    const found = teamOptions.find((t) => t.id === teamFilter);
    return found ? new Set(found.memberIds) : null;
  }, [teamFilter, teamOptions]);

  const [fetchExpenses] = useLazyGetExpensesQuery();
  const [fetchTourAdvances] = useLazyGetTourAdvancesQuery();
  const [fetchExpenseSettlements] = useLazyGetExpenseSettlementsQuery();

  // Fetch report data based on active tab and filters
  const loadReportData = async () => {
    if (!open) return;
    setLoading(true);
    try {
      const params: Record<string, string | number | undefined> = { limit: 1000 };

      if (datePreset !== "all") {
        const range = calculateDateRange(datePreset as DateFilterPreset, customFrom, customTo);
        params.from = range.from;
        params.to = range.to;
      }
      if (lockToUserId) {
        params.sales_user = lockToUserId;
        params.scope = "mine";
      } else {
        params.scope = reportScope;
      }

      if (activeTab === "claims") {
        if (statusFilter !== "all") params.status = statusFilter;
        if (categoryFilter !== "all") params.category = categoryFilter;
        const res = await fetchExpenses(params).unwrap();
        setClaimsItems(res.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch report data:", err);
      if (activeTab === "claims" && initialExpenses && initialExpenses.length > 0) {
        setClaimsItems(initialExpenses);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadReportData();
    }
  }, [open, reportScope, activeTab, datePreset, customFrom, customTo, statusFilter, categoryFilter]);

  // Reset All Filters
  const resetFilters = () => {
    setDatePreset("all");
    setCustomFrom(todayYmd);
    setCustomTo(todayYmd);
    setStatusFilter("all");
    setCategoryFilter("all");
    setSubCategoryFilter("all");
    setPaymentModeFilter("all");
    setClaimSourceFilter("all");
    setVendorLocationFilter("");
    setTeamFilter("all");
    setExecutiveFilter("all");
    setSearchQuery("");
  };

  // Helper to extract executive ID from records
  const extractOwnerId = (record: any): string => {
    if (!record) return "";
    if (typeof record.sales_user === "object" && record.sales_user !== null) {
      return String(record.sales_user._id || record.sales_user.id || "");
    }
    if (typeof record.sales_user === "string") return record.sales_user;
    if (typeof record.work_plan === "object" && record.work_plan !== null) {
      const su = record.work_plan.sales_user;
      return String(typeof su === "object" && su !== null ? su._id || su.id : su || "");
    }
    return "";
  };

  // Filtered Claims
  const filteredClaims = useMemo(() => {
    return claimsItems.filter((e) => {
      const uid = extractOwnerId(e);
      if (lockToUserId && uid && uid !== lockToUserId) return false;
      if (selectedTeamMemberIds && uid && !selectedTeamMemberIds.has(uid)) return false;
      if (executiveFilter !== "all" && uid !== executiveFilter) return false;
      if (subCategoryFilter !== "all" && e.sub_category !== subCategoryFilter) return false;
      if (paymentModeFilter !== "all" && e.payment_mode !== paymentModeFilter) return false;
      if (claimSourceFilter === "direct" && e.work_plan) return false;
      if (claimSourceFilter === "work_plan" && !e.work_plan) return false;
      if (
        vendorLocationFilter.trim() &&
        !(e.vendor_name || "").toLowerCase().includes(vendorLocationFilter.trim().toLowerCase())
      ) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const user = resolveExpenseSalesUser(e);
        const cat = (e.category || "").toLowerCase();
        const sub = (e.sub_category || "").toLowerCase();
        const vendor = (e.vendor_name || "").toLowerCase();
        const bill = (e.bill_number || "").toLowerCase();
        const desc = (e.description || "").toLowerCase();
        const st = (e.status || "").toLowerCase();
        const dt = formatPlanDate(e.expense_date).toLowerCase();
        const amt = String(e.amount || "");
        const match =
          user.toLowerCase().includes(q) ||
          cat.includes(q) ||
          sub.includes(q) ||
          vendor.includes(q) ||
          bill.includes(q) ||
          desc.includes(q) ||
          st.includes(q) ||
          dt.includes(q) ||
          amt.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    claimsItems,
    lockToUserId,
    selectedTeamMemberIds,
    executiveFilter,
    subCategoryFilter,
    paymentModeFilter,
    vendorLocationFilter,
    searchQuery,
    claimSourceFilter,
  ]);

  // Group claims by date (latest to oldest), and per user under each date
  const groupedDateClaims = useMemo(() => {
    const dateMap = new Map<
      string,
      {
        dateKey: string;
        mainDate: string;
        weekday: string;
        isToday: boolean;
        isYesterday: boolean;
        userMap: Map<
          string,
          {
            userId: string;
            userName: string;
            workPlanId?: string;
            expenses: WorkPlanExpenseRecord[];
            totalAmount: number;
            totalClaimedAmount: number;
            totalAuthorizedAmount: number;
            totalApprovedAmount: number;
            workPlan?: any;
          }
        >;
        totalAmount: number;
        totalClaimedAmount: number;
        totalAuthorizedAmount: number;
        totalApprovedAmount: number;
        totalExpensesCount: number;
      }
    >();

    for (const e of filteredClaims) {
      const wp = e.work_plan && typeof e.work_plan === "object" ? e.work_plan : null;
      const rawDate = wp?.plan_date || e.expense_date || e.bill_date || (e as any).createdAt;
      const ymd = extractRecordYmd(rawDate) || "unknown";

      if (!dateMap.has(ymd)) {
        const headerInfo = formatModalDateHeader(rawDate);
        dateMap.set(ymd, {
          dateKey: ymd,
          mainDate: headerInfo.mainDate,
          weekday: headerInfo.weekday,
          isToday: headerInfo.isToday,
          isYesterday: headerInfo.isYesterday,
          userMap: new Map(),
          totalAmount: 0,
          totalClaimedAmount: 0,
          totalAuthorizedAmount: 0,
          totalApprovedAmount: 0,
          totalExpensesCount: 0,
        });
      }

      const dateEntry = dateMap.get(ymd)!;
      const claimedAmt = Number(e.amount) || 0;
      const isAuth = e.status === "authorized" || e.status === "approved";
      const authorizedAmt = isAuth
        ? (e.authorized_amount != null
            ? Number(e.authorized_amount)
            : (e.status === "approved" && e.approved_amount != null
                ? Number(e.approved_amount)
                : Number(e.amount) || 0))
        : 0;
      const approvedAmt =
        e.status === "approved" ? (Number(e.approved_amount ?? e.amount) || 0) : 0;
      dateEntry.totalAmount += claimedAmt;
      dateEntry.totalClaimedAmount += claimedAmt;
      dateEntry.totalAuthorizedAmount += authorizedAmt;
      dateEntry.totalApprovedAmount += approvedAmt;
      dateEntry.totalExpensesCount += 1;

      const userName = resolveExpenseSalesUser(e) || "Unassigned";
      const userId = extractOwnerId(e) || userName;
      const wpId = wp?._id || (typeof e.work_plan === "string" ? e.work_plan : "");
      const userGroupKey = `${userId}__${wpId || "direct"}`;

      if (!dateEntry.userMap.has(userGroupKey)) {
        dateEntry.userMap.set(userGroupKey, {
          userId,
          userName,
          workPlanId: wpId,
          expenses: [],
          totalAmount: 0,
          totalClaimedAmount: 0,
          totalAuthorizedAmount: 0,
          totalApprovedAmount: 0,
          workPlan: wp,
        });
      }

      const userEntry = dateEntry.userMap.get(userGroupKey)!;
      userEntry.expenses.push(e);
      userEntry.totalAmount += claimedAmt;
      userEntry.totalClaimedAmount += claimedAmt;
      userEntry.totalAuthorizedAmount += authorizedAmt;
      userEntry.totalApprovedAmount += approvedAmt;
      if (!userEntry.workPlan && wp) {
        userEntry.workPlan = wp;
      }
    }

    const result = Array.from(dateMap.values()).map((d) => {
      const userGroups = Array.from(d.userMap.values()).sort((a, b) =>
        a.userName.localeCompare(b.userName)
      );
      return {
        ...d,
        userGroups,
        totalClaimedAmount: d.totalClaimedAmount,
        totalAuthorizedAmount: d.totalAuthorizedAmount,
        totalApprovedAmount: d.totalApprovedAmount,
        totalUsersCount: userGroups.length,
      };
    });

    return result.sort((a, b) => {
      if (a.dateKey === "unknown") return 1;
      if (b.dateKey === "unknown") return -1;
      return b.dateKey.localeCompare(a.dateKey);
    });
  }, [filteredClaims]);

  const groupedUserDateClaims = useMemo(() => {
    const userMap = new Map<
      string,
      {
        userId: string;
        userName: string;
        totalClaimedAmount: number;
        totalAuthorizedAmount: number;
        totalApprovedAmount: number;
        totalExpensesCount: number;
        dateMap: Map<
          string,
          {
            dateKey: string;
            mainDate: string;
            weekday: string;
            isToday: boolean;
            isYesterday: boolean;
            workPlan?: any;
            expenses: WorkPlanExpenseRecord[];
            totalClaimedAmount: number;
            totalAuthorizedAmount: number;
            totalApprovedAmount: number;
          }
        >;
      }
    >();

    for (const e of filteredClaims) {
      const wp = e.work_plan && typeof e.work_plan === "object" ? e.work_plan : null;
      const rawDate = wp?.plan_date || e.expense_date || e.bill_date || (e as any).createdAt;
      const ymd = extractRecordYmd(rawDate) || "unknown";
      const headerInfo = formatModalDateHeader(rawDate);
      const uName = resolveExpenseSalesUser(e) || "Executive";
      const uid =
        (wp?.sales_user && typeof wp.sales_user === "object"
          ? String((wp.sales_user as any)._id || (wp.sales_user as any).id || "")
          : wp?.sales_user
            ? String(wp.sales_user)
            : "") ||
        (typeof e.sales_user === "object" && e.sales_user
          ? String((e.sales_user as any)._id || (e.sales_user as any).id || "")
          : e.sales_user
            ? String(e.sales_user)
            : "") ||
        uName;

      const claimedAmt = Number(e.amount) || 0;
      const isAuth = e.status === "authorized" || e.status === "approved";
      const authorizedAmt = isAuth
        ? e.authorized_amount != null
          ? Number(e.authorized_amount)
          : e.status === "approved" && e.approved_amount != null
            ? Number(e.approved_amount)
            : claimedAmt
        : 0;
      const approvedAmt =
        e.status === "approved"
          ? e.approved_amount != null
            ? Number(e.approved_amount)
            : claimedAmt
          : 0;

      if (!userMap.has(uid)) {
        userMap.set(uid, {
          userId: uid,
          userName: uName,
          totalClaimedAmount: 0,
          totalAuthorizedAmount: 0,
          totalApprovedAmount: 0,
          totalExpensesCount: 0,
          dateMap: new Map(),
        });
      }
      const ug = userMap.get(uid)!;
      ug.totalClaimedAmount += claimedAmt;
      ug.totalAuthorizedAmount += authorizedAmt;
      ug.totalApprovedAmount += approvedAmt;
      ug.totalExpensesCount += 1;

      if (!ug.dateMap.has(ymd)) {
        ug.dateMap.set(ymd, {
          dateKey: ymd,
          mainDate: headerInfo.mainDate,
          weekday: headerInfo.weekday,
          isToday: headerInfo.isToday,
          isYesterday: headerInfo.isYesterday,
          workPlan: wp,
          expenses: [],
          totalClaimedAmount: 0,
          totalAuthorizedAmount: 0,
          totalApprovedAmount: 0,
        });
      }
      const dg = ug.dateMap.get(ymd)!;
      dg.expenses.push(e);
      dg.totalClaimedAmount += claimedAmt;
      dg.totalAuthorizedAmount += authorizedAmt;
      dg.totalApprovedAmount += approvedAmt;
      if (!dg.workPlan && wp) dg.workPlan = wp;
    }

    return Array.from(userMap.values())
      .sort((a, b) => a.userName.localeCompare(b.userName))
      .map((ug) => ({
        ...ug,
        dateGroups: Array.from(ug.dateMap.values()).sort((a, b) => {
          if (a.dateKey === "unknown") return 1;
          if (b.dateKey === "unknown") return -1;
          return b.dateKey.localeCompare(a.dateKey);
        }),
      }));
  }, [filteredClaims]);

  // Filtered Advances
  const filteredAdvances = useMemo(() => {
    return advancesItems.filter((adv) => {
      const uid = extractOwnerId(adv);
      if (lockToUserId && uid && uid !== lockToUserId) return false;
      if (selectedTeamMemberIds && uid && !selectedTeamMemberIds.has(uid)) return false;
      if (executiveFilter !== "all" && uid !== executiveFilter) return false;
      if (paymentModeFilter !== "all" && adv.payment_method !== paymentModeFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const user = salesUserLabel(adv.sales_user);
        const advNum = (adv.advance_number || "").toLowerCase();
        const purpose = (adv.purpose || "").toLowerCase();
        const txn = (adv.transaction_reference || "").toLowerCase();
        const st = (adv.status || "").toLowerCase();
        const match =
          user.toLowerCase().includes(q) ||
          advNum.includes(q) ||
          purpose.includes(q) ||
          txn.includes(q) ||
          st.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [advancesItems, lockToUserId, selectedTeamMemberIds, executiveFilter, paymentModeFilter, searchQuery]);

  // Filtered Settlements
  const filteredSettlements = useMemo(() => {
    return settlementsItems.filter((set) => {
      const uid = extractOwnerId(set);
      if (lockToUserId && uid && uid !== lockToUserId) return false;
      if (selectedTeamMemberIds && uid && !selectedTeamMemberIds.has(uid)) return false;
      if (executiveFilter !== "all" && uid !== executiveFilter) return false;
      if (paymentModeFilter !== "all" && set.payment_method !== paymentModeFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const user = salesUserLabel(set.sales_user);
        const setNum = (set.settlement_number || "").toLowerCase();
        const txn = (set.transaction_reference || "").toLowerCase();
        const notes = (set.settlement_notes || "").toLowerCase();
        const match =
          user.toLowerCase().includes(q) ||
          setNum.includes(q) ||
          txn.includes(q) ||
          notes.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [settlementsItems, lockToUserId, selectedTeamMemberIds, executiveFilter, paymentModeFilter, searchQuery]);

  // Active filters count badge
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (datePreset !== "all") count++;
    if (statusFilter !== "all") count++;
    if (categoryFilter !== "all") count++;
    if (subCategoryFilter !== "all") count++;
    if (paymentModeFilter !== "all") count++;
    if (vendorLocationFilter.trim()) count++;
    if (teamFilter !== "all") count++;
    if (executiveFilter !== "all") count++;
    if (searchQuery.trim()) count++;
    return count;
  }, [
    datePreset,
    statusFilter,
    categoryFilter,
    subCategoryFilter,
    paymentModeFilter,
    vendorLocationFilter,
    teamFilter,
    executiveFilter,
    searchQuery,
    claimSourceFilter,
  ]);

  // Summary Metrics for current tab
  const summaryMetrics = useMemo(() => {
    if (activeTab === "claims") {
      const totalCount = filteredClaims.length;
      const totalAmount = filteredClaims.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const authorizedAmount = filteredClaims
        .filter((e) => e.status === "authorized" || e.status === "approved")
        .reduce((sum, e) => {
          const val =
            e.authorized_amount != null
              ? Number(e.authorized_amount)
              : e.status === "approved" && e.approved_amount != null
                ? Number(e.approved_amount)
                : Number(e.amount) || 0;
          return sum + (Number.isFinite(val) ? val : 0);
        }, 0);
      const approvedAmount = filteredClaims
        .filter((e) => e.status === "approved")
        .reduce((sum, e) => sum + (Number(e.approved_amount ?? e.amount) || 0), 0);
      const pendingCount = filteredClaims.filter((e) => e.status === "submitted").length;
      return { label1: "Claims", totalCount, totalAmount, authorizedAmount, approvedAmount, pendingCount };
    }
    if (activeTab === "advances") {
      const totalCount = filteredAdvances.length;
      const totalAmount = filteredAdvances.reduce(
        (sum, a) => sum + (Number(a.disbursed_amount || a.amount) || 0),
        0
      );
      const remainingBalance = filteredAdvances.reduce(
        (sum, a) => sum + (Number(a.remaining_balance) || 0),
        0
      );
      const pendingCount = filteredAdvances.filter((a) => a.status === "pending" || a.status === "approved").length;
      return { label1: "Advances", totalCount, totalAmount, remainingBalance, pendingCount };
    }
    const totalCount = filteredSettlements.length;
    const totalAmount = filteredSettlements.reduce(
      (sum, s) => sum + (Number(s.total_claim_amount) || 0),
      0
    );
    const directPaid = filteredSettlements.reduce(
      (sum, s) => sum + (Number(s.direct_payment_amount) || 0),
      0
    );
    const advanceDeducted = filteredSettlements.reduce(
      (sum, s) => sum + (Number(s.advance_deduction_amount) || 0),
      0
    );
    return { label1: "Settlements", totalCount, totalAmount, directPaid, advanceDeducted };
  }, [activeTab, filteredClaims, filteredAdvances, filteredSettlements]);

  if (!open) return null;

  // ----------------------------------------------------
  // Export CSV
  // ----------------------------------------------------
  function exportCsv() {
    setDownloadingCsv(true);
    try {
      let headers: string[] = [];
      let rows: (string | number)[][] = [];
      const timestamp = new Date().toISOString().slice(0, 10);

      if (activeTab === "claims") {
        if (claimsViewMode === "grouped") {
          headers = [
            "Row #",
            "Category",
            "Sub Category",
            "Claimed (₹)",
            "Authorized (₹)",
            "Approved (₹)",
            "Payment Mode",
            "Vendor",
            "Bill No",
            "Bill Date",
            "Start Odometer",
            "Closing Odometer",
            "Total KM",
            "Attachments Count",
            "Status",
            "Authorized By",
            "Approved By",
            "Description",
          ];
          let globalIdx = 0;
          for (const dateGroup of groupedDateClaims) {
            const weekdayStr = dateGroup.weekday ? ` (${dateGroup.weekday.toUpperCase()})` : "";
            rows.push([
              `"--- DATE: ${dateGroup.mainDate.toUpperCase()}${weekdayStr} | ${dateGroup.totalUsersCount} Executives | ${dateGroup.totalExpensesCount} Claims | Daily Claimed: Rs. ${formatMoney(dateGroup.totalClaimedAmount)} | Daily Authorized: Rs. ${formatMoney(dateGroup.totalAuthorizedAmount)} | Daily Approved: Rs. ${formatMoney(dateGroup.totalApprovedAmount)} ---"`,
            ]);
            for (const userGroup of dateGroup.userGroups) {
              const wp = userGroup.workPlan;
              const wpSummary = wp ? formatWorkPlanSummaryText(wp) : "";
              const planSnippet = wpSummary && wpSummary !== "—" ? ` | Plan: ${wpSummary}` : " | Direct Claims (No Work Plan)";
              rows.push([
                `"--- Executive: ${userGroup.userName}${planSnippet} | ${userGroup.expenses.length} Claims | Claimed: Rs. ${formatMoney(userGroup.totalClaimedAmount)} | Authorized: Rs. ${formatMoney(userGroup.totalAuthorizedAmount)} | Approved: Rs. ${formatMoney(userGroup.totalApprovedAmount)} ---"`,
              ]);
              for (const e of userGroup.expenses) {
                globalIdx++;
                const attCount = Array.isArray(e.attachments)
                  ? e.attachments.length
                  : e.receipt_attachment
                    ? 1
                    : 0;
                const isAuth = e.status === "authorized" || e.status === "approved";
                const authAmt = isAuth
                  ? e.authorized_amount != null
                    ? e.authorized_amount
                    : e.status === "approved" && e.approved_amount != null
                      ? e.approved_amount
                      : e.amount
                  : "—";
                const authBy = (e as any).authorized_by
                  ? typeof (e as any).authorized_by === "object"
                    ? (e as any).authorized_by.name || (e as any).authorized_by.email || "—"
                    : String((e as any).authorized_by)
                  : "—";
                const approvedBy = e.approved_by
                  ? typeof e.approved_by === "object"
                    ? (e.approved_by as any).name || (e.approved_by as any).email || "—"
                    : String(e.approved_by)
                  : "—";

                rows.push([
                  globalIdx,
                  `"${(e.category || "Other").replace(/"/g, '""')}"`,
                  `"${(e.sub_category || "—").replace(/"/g, '""')}"`,
                  e.amount || 0,
                  authAmt,
                  e.status === "approved" ? (e.approved_amount != null ? e.approved_amount : e.amount) : "—",
                  e.payment_mode || "Cash",
                  `"${(e.vendor_name || "—").replace(/"/g, '""')}"`,
                  `"${(e.bill_number || "—").replace(/"/g, '""')}"`,
                  e.bill_date ? formatPlanDate(e.bill_date) : "—",
                  e.start_reading ?? "—",
                  e.closing_reading ?? "—",
                  e.total_km ?? "—",
                  attCount,
                  e.status,
                  `"${authBy.replace(/"/g, '""')}"`,
                  `"${approvedBy.replace(/"/g, '""')}"`,
                  `"${(e.description || "—").replace(/"/g, '""')}"`,
                ]);
              }
              if (userGroup.expenses.length > 1) {
                rows.push([
                  "",
                  `"Subtotal — ${userGroup.userName}"`,
                  "",
                  userGroup.totalClaimedAmount,
                  userGroup.totalAuthorizedAmount,
                  userGroup.totalApprovedAmount,
                ]);
              }
            }
            if (dateGroup.totalUsersCount > 1) {
              rows.push([
                "",
                `"Daily Total — ${dateGroup.mainDate}"`,
                "",
                dateGroup.totalClaimedAmount,
                dateGroup.totalAuthorizedAmount,
                dateGroup.totalApprovedAmount,
              ]);
            }
          }
        } else {
          headers = [
            "Row #",
            "Expense Date",
            "Sales Executive",
            "Day Plan Type",
            "Tasks / Visits",
            "Plan Location",
            "Category",
            "Sub Category",
            "Claimed Amount (₹)",
            "Authorized Amount (₹)",
            "Approved Amount (₹)",
            "Payment Mode",
            "Vendor",
            "Bill No",
            "Bill Date",
            "Start Odometer",
            "Closing Odometer",
            "Total KM",
            "Attachments Count",
            "Status",
            "Authorized By",
            "Approved By",
            "Description",
          ];
          rows = filteredClaims.map((e, idx) => {
            const user = resolveExpenseSalesUser(e);
            const attCount = Array.isArray(e.attachments)
              ? e.attachments.length
              : e.receipt_attachment
                ? 1
                : 0;
            const wp = e.work_plan && typeof e.work_plan === "object" ? e.work_plan : null;
            const isAuth = e.status === "authorized" || e.status === "approved";
            const authAmt = isAuth
              ? e.authorized_amount != null
                ? e.authorized_amount
                : e.status === "approved" && e.approved_amount != null
                  ? e.approved_amount
                  : e.amount
              : "—";
            const authBy = (e as any).authorized_by
              ? typeof (e as any).authorized_by === "object"
                ? (e as any).authorized_by.name || (e as any).authorized_by.email || "—"
                : String((e as any).authorized_by)
              : "—";
            const approvedBy = e.approved_by
              ? typeof e.approved_by === "object"
                ? (e.approved_by as any).name || (e.approved_by as any).email || "—"
                : String(e.approved_by)
              : "—";

            return [
              idx + 1,
              formatPlanDate(e.expense_date),
              `"${user.replace(/"/g, '""')}"`,
              `"${(wp?.plan_type || "Direct Claim").replace(/"/g, '""')}"`,
              `"${(formatWorkPlanTasksVisits(wp) || "—").replace(/"/g, '""')}"`,
              `"${(formatWorkPlanLocation(wp) || "—").replace(/"/g, '""')}"`,
              e.category || "Other",
              e.sub_category || "—",
              e.amount || 0,
              authAmt,
              e.status === "approved" ? (e.approved_amount != null ? e.approved_amount : e.amount) : "—",
              e.payment_mode || "Cash",
              `"${(e.vendor_name || "").replace(/"/g, '""')}"`,
              `"${(e.bill_number || "").replace(/"/g, '""')}"`,
              e.bill_date ? formatPlanDate(e.bill_date) : "—",
              e.start_reading ?? "—",
              e.closing_reading ?? "—",
              e.total_km ?? "—",
              attCount,
              e.status,
              `"${authBy.replace(/"/g, '""')}"`,
              `"${approvedBy.replace(/"/g, '""')}"`,
              `"${(e.description || "").replace(/"/g, '""')}"`,
            ];
          });
        }
      } else if (activeTab === "advances") {
        headers = [
          "Row #",
          "Advance #",
          "Date",
          "Sales Executive",
          "Requested (₹)",
          "Approved (₹)",
          "Disbursed (₹)",
          "Settled (₹)",
          "Remaining Balance (₹)",
          "Payment Method",
          "Txn Ref",
          "Status",
          "Purpose",
        ];
        rows = filteredAdvances.map((adv, idx) => {
          const user = salesUserLabel(adv.sales_user);
          return [
            idx + 1,
            adv.advance_number,
            formatPlanDate(adv.request_date || adv.createdAt),
            `"${user.replace(/"/g, '""')}"`,
            adv.amount || 0,
            adv.status !== "pending" && adv.status !== "rejected"
              ? (adv.approved_amount != null ? adv.approved_amount : adv.amount)
              : "—",
            adv.disbursed_amount || 0,
            adv.settled_amount || 0,
            adv.remaining_balance || 0,
            adv.payment_method || "Bank Transfer",
            `"${(adv.transaction_reference || "").replace(/"/g, '""')}"`,
            adv.status,
            `"${(adv.purpose || "").replace(/"/g, '""')}"`,
          ];
        });
      } else {
        headers = [
          "Row #",
          "Settlement #",
          "Date",
          "Sales Executive",
          "Mode",
          "Total Claimed (₹)",
          "Advance Deducted (₹)",
          "Direct Paid (₹)",
          "Payment Method",
          "Txn Ref",
          "Bank Name",
          "Claims Count",
          "Notes",
        ];
        rows = filteredSettlements.map((set, idx) => {
          const user = salesUserLabel(set.sales_user);
          return [
            idx + 1,
            set.settlement_number,
            formatPlanDate(set.settlement_date),
            `"${user.replace(/"/g, '""')}"`,
            set.settlement_mode,
            set.total_claim_amount || 0,
            set.advance_deduction_amount || 0,
            set.direct_payment_amount || 0,
            set.payment_method || "Bank Transfer",
            `"${(set.transaction_reference || "").replace(/"/g, '""')}"`,
            `"${(set.bank_name || "").replace(/"/g, '""')}"`,
            Array.isArray(set.claims) ? set.claims.length : 0,
            `"${(set.settlement_notes || "").replace(/"/g, '""')}"`,
          ];
        });
      }

      const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `work_planner_${activeTab}_report_${timestamp}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export CSV failed:", err);
    } finally {
      setDownloadingCsv(false);
    }
  }

  // ----------------------------------------------------
  // Export Excel
  // ----------------------------------------------------
  async function exportExcel() {
    setDownloadingExcel(true);
    try {
      const timestamp = new Date().toISOString().slice(0, 10);

      if (activeTab === "claims") {
        if (claimsViewMode === "grouped") {
          const columns = [
            { key: "rowNum", label: "#" },
            { key: "category", label: "Category" },
            { key: "sub_category", label: "Sub Category" },
            { key: "amount", label: "Claimed (₹)" },
            { key: "authorized_amount", label: "Authorized (₹)" },
            { key: "approved_amount", label: "Approved (₹)" },
            { key: "payment_mode", label: "Payment Mode" },
            { key: "vendor_name", label: "Vendor" },
            { key: "bill_number", label: "Bill #" },
            { key: "bill_date", label: "Bill Date" },
            { key: "start_reading", label: "Start KM" },
            { key: "closing_reading", label: "Closing KM" },
            { key: "total_km", label: "Total Distance" },
            { key: "attachments_count", label: "Attachments" },
            { key: "status", label: "Status" },
            { key: "authorized_by", label: "Authorized By" },
            { key: "approved_by", label: "Approved By" },
            { key: "description", label: "Description" },
          ];
          const rows: any[] = [];
          let globalIdx = 0;
          for (const dateGroup of groupedDateClaims) {
            const weekdayStr = dateGroup.weekday ? ` (${dateGroup.weekday.toUpperCase()})` : "";
            rows.push({
              rowNum: "",
              category: `DATE: ${dateGroup.mainDate.toUpperCase()}${weekdayStr} — ${dateGroup.totalUsersCount} Executives | ${dateGroup.totalExpensesCount} Claims`,
              sub_category: "Daily Total",
              amount: dateGroup.totalClaimedAmount,
              authorized_amount: dateGroup.totalAuthorizedAmount,
              approved_amount: dateGroup.totalApprovedAmount,
            });
            for (const userGroup of dateGroup.userGroups) {
              const wp = userGroup.workPlan;
              const wpSummary = wp ? formatWorkPlanSummaryText(wp) : "";
              const planSnippet = wpSummary && wpSummary !== "—" ? ` | Plan: ${wpSummary}` : " — Direct Claims (No Work Plan)";
              rows.push({
                rowNum: "",
                category: `Executive: ${userGroup.userName}${planSnippet} — ${userGroup.expenses.length} Claims`,
                sub_category: "User Subtotal",
                amount: userGroup.totalClaimedAmount,
                authorized_amount: userGroup.totalAuthorizedAmount,
                approved_amount: userGroup.totalApprovedAmount,
              });
              for (const r of userGroup.expenses) {
                globalIdx++;
                const attCount = Array.isArray(r.attachments)
                  ? r.attachments.length
                  : r.receipt_attachment
                    ? 1
                    : 0;
                const isAuth = r.status === "authorized" || r.status === "approved";
                const authAmt = isAuth
                  ? r.authorized_amount != null
                    ? Number(r.authorized_amount)
                    : r.status === "approved" && r.approved_amount != null
                      ? Number(r.approved_amount)
                      : Number(r.amount) || 0
                  : "—";
                const authBy = (r as any).authorized_by
                  ? typeof (r as any).authorized_by === "object"
                    ? (r as any).authorized_by.name || (r as any).authorized_by.email || "—"
                    : String((r as any).authorized_by)
                  : "—";
                const approvedBy = r.approved_by
                  ? typeof r.approved_by === "object"
                    ? (r.approved_by as any).name || (r.approved_by as any).email || "—"
                    : String(r.approved_by)
                  : "—";

                rows.push({
                  rowNum: globalIdx,
                  category: r.category || "Other",
                  sub_category: r.sub_category || "—",
                  amount: Number(r.amount) || 0,
                  authorized_amount: authAmt,
                  approved_amount: r.status === "approved" ? (r.approved_amount != null ? r.approved_amount : (Number(r.amount) || 0)) : "—",
                  payment_mode: r.payment_mode || "Cash",
                  vendor_name: r.vendor_name || "—",
                  bill_number: r.bill_number || "—",
                  bill_date: formatPlanDate(r.bill_date),
                  start_reading: r.start_reading ?? "—",
                  closing_reading: r.closing_reading ?? "—",
                  total_km: r.total_km ?? "—",
                  attachments_count: attCount > 0 ? `${attCount} file(s)` : "None",
                  status: (r.status || "draft").toUpperCase(),
                  authorized_by: authBy,
                  approved_by: approvedBy,
                  description: r.description || "—",
                });
              }
              if (userGroup.expenses.length > 1) {
                rows.push({
                  rowNum: "",
                  category: `Subtotal — ${userGroup.userName}`,
                  sub_category: "",
                  amount: userGroup.totalClaimedAmount,
                  authorized_amount: userGroup.totalAuthorizedAmount,
                  approved_amount: userGroup.totalApprovedAmount,
                });
              }
            }
            if (dateGroup.totalUsersCount > 1) {
              rows.push({
                rowNum: "",
                category: `Daily Total — ${dateGroup.mainDate}`,
                sub_category: "",
                amount: dateGroup.totalClaimedAmount,
                authorized_amount: dateGroup.totalAuthorizedAmount,
                approved_amount: dateGroup.totalApprovedAmount,
              });
            }
          }
          // Grand Total
          rows.push({
            rowNum: "",
            category: "GRAND TOTAL",
            sub_category: "",
            amount: summaryMetrics.totalAmount,
            authorized_amount: summaryMetrics.authorizedAmount,
            approved_amount: summaryMetrics.approvedAmount,
          });

          downloadExcelReport({
            filename: `expense_claims_grouped_report_${timestamp}.xlsx`,
            sheetName: "Grouped Claims",
            title: "Expense Claims Master Sheet (Grouped by Date & Executive)",
            columns,
            rows,
          });
        } else {
          const columns = [
            { key: "rowNum", label: "#" },
            { key: "expense_date", label: "Date" },
            { key: "sales_user", label: "Executive" },
            { key: "plan_type", label: "Day Plan Type" },
            { key: "plan_tasks_visits", label: "Tasks / Visits" },
            { key: "plan_location", label: "Plan Location" },
            { key: "category", label: "Category" },
            { key: "sub_category", label: "Sub Category" },
            { key: "amount", label: "Claimed (₹)" },
            { key: "authorized_amount", label: "Authorized (₹)" },
            { key: "approved_amount", label: "Approved (₹)" },
            { key: "payment_mode", label: "Payment Mode" },
            { key: "vendor_name", label: "Vendor" },
            { key: "bill_number", label: "Bill #" },
            { key: "bill_date", label: "Bill Date" },
            { key: "start_reading", label: "Start KM" },
            { key: "closing_reading", label: "Closing KM" },
            { key: "total_km", label: "Total Distance" },
            { key: "attachments_count", label: "Attachments" },
            { key: "status", label: "Status" },
            { key: "authorized_by", label: "Authorized By" },
            { key: "approved_by", label: "Approved By" },
            { key: "description", label: "Description" },
          ];
          const rows = filteredClaims.map((r, i) => {
            const attCount = Array.isArray(r.attachments)
              ? r.attachments.length
              : r.receipt_attachment
                ? 1
                : 0;
            const wp = r.work_plan && typeof r.work_plan === "object" ? r.work_plan : null;
            const isAuth = r.status === "authorized" || r.status === "approved";
            const authAmt = isAuth
              ? r.authorized_amount != null
                ? Number(r.authorized_amount)
                : r.status === "approved" && r.approved_amount != null
                  ? Number(r.approved_amount)
                  : Number(r.amount) || 0
              : "—";
            const authBy = (r as any).authorized_by
              ? typeof (r as any).authorized_by === "object"
                ? (r as any).authorized_by.name || (r as any).authorized_by.email || "—"
                : String((r as any).authorized_by)
              : "—";
            const approvedBy = r.approved_by
              ? typeof r.approved_by === "object"
                ? (r.approved_by as any).name || (r.approved_by as any).email || "—"
                : String(r.approved_by)
              : "—";

            return {
              rowNum: i + 1,
              expense_date: formatPlanDate(r.expense_date),
              sales_user: resolveExpenseSalesUser(r),
              plan_type: wp?.plan_type || "—",
              plan_tasks_visits: formatWorkPlanTasksVisits(wp) || "—",
              plan_location: formatWorkPlanLocation(wp) || "—",
              category: r.category || "Other",
              sub_category: r.sub_category || "—",
              amount: Number(r.amount) || 0,
              authorized_amount: authAmt,
              approved_amount: r.status === "approved" ? (Number(r.approved_amount ?? r.amount) || 0) : "—",
              payment_mode: r.payment_mode || "Cash",
              vendor_name: r.vendor_name || "—",
              bill_number: r.bill_number || "—",
              bill_date: formatPlanDate(r.bill_date),
              start_reading: r.start_reading ?? "—",
              closing_reading: r.closing_reading ?? "—",
              total_km: r.total_km ?? "—",
              attachments_count: attCount > 0 ? `${attCount} file(s)` : "None",
              status: (r.status || "draft").toUpperCase(),
              authorized_by: authBy,
              approved_by: approvedBy,
              description: r.description || "—",
            };
          });

          downloadExcelReport({
            filename: `expense_claims_report_${timestamp}.xlsx`,
            sheetName: "Expense Claims",
            title: "Expense Claims Master Sheet",
            columns,
            rows,
          });
        }
      } else if (activeTab === "advances") {
        const columns = [
          { key: "rowNum", label: "#" },
          { key: "advance_number", label: "Advance #" },
          { key: "date", label: "Date" },
          { key: "sales_user", label: "Executive" },
          { key: "amount", label: "Requested (₹)" },
          { key: "approved_amount", label: "Approved (₹)" },
          { key: "disbursed_amount", label: "Disbursed (₹)" },
          { key: "settled_amount", label: "Settled (₹)" },
          { key: "remaining_balance", label: "Balance (₹)" },
          { key: "payment_method", label: "Payment Mode" },
          { key: "transaction_reference", label: "Txn Ref" },
          { key: "status", label: "Status" },
          { key: "purpose", label: "Purpose" },
        ];
        const rows = filteredAdvances.map((a, i) => ({
          rowNum: i + 1,
          advance_number: a.advance_number,
          date: formatPlanDate(a.request_date || a.createdAt),
          sales_user: salesUserLabel(a.sales_user),
          amount: Number(a.amount) || 0,
          approved_amount: a.status !== "pending" && a.status !== "rejected" ? (Number(a.approved_amount ?? a.amount) || 0) : "—",
          disbursed_amount: Number(a.disbursed_amount) || 0,
          settled_amount: Number(a.settled_amount) || 0,
          remaining_balance: Number(a.remaining_balance) || 0,
          payment_method: a.payment_method || "Bank Transfer",
          transaction_reference: a.transaction_reference || "—",
          status: (a.status || "").toUpperCase(),
          purpose: a.purpose || "—",
        }));

        downloadExcelReport({
          filename: `tour_advances_report_${timestamp}.xlsx`,
          sheetName: "Tour Advances",
          title: "Tour Advances & Balances Sheet",
          columns,
          rows,
        });
      } else {
        const columns = [
          { key: "rowNum", label: "#" },
          { key: "settlement_number", label: "Settlement #" },
          { key: "date", label: "Settlement Date" },
          { key: "sales_user", label: "Executive" },
          { key: "settlement_mode", label: "Mode" },
          { key: "total_claim_amount", label: "Total Claimed (₹)" },
          { key: "advance_deduction_amount", label: "Advance Deducted (₹)" },
          { key: "direct_payment_amount", label: "Direct Paid (₹)" },
          { key: "payment_method", label: "Payment Mode" },
          { key: "transaction_reference", label: "Txn Ref" },
          { key: "bank_name", label: "Bank Name" },
          { key: "claims_count", label: "Claims Settled" },
          { key: "settlement_notes", label: "Notes" },
        ];
        const rows = filteredSettlements.map((s, i) => ({
          rowNum: i + 1,
          settlement_number: s.settlement_number,
          date: formatPlanDate(s.settlement_date),
          sales_user: salesUserLabel(s.sales_user),
          settlement_mode: s.settlement_mode,
          total_claim_amount: Number(s.total_claim_amount) || 0,
          advance_deduction_amount: Number(s.advance_deduction_amount) || 0,
          direct_payment_amount: Number(s.direct_payment_amount) || 0,
          payment_method: s.payment_method || "Bank Transfer",
          transaction_reference: s.transaction_reference || "—",
          bank_name: s.bank_name || "—",
          claims_count: Array.isArray(s.claims) ? s.claims.length : 0,
          settlement_notes: s.settlement_notes || "—",
        }));

        downloadExcelReport({
          filename: `expense_settlements_report_${timestamp}.xlsx`,
          sheetName: "Settlements",
          title: "Expense Settlements & Vouchers Sheet",
          columns,
          rows,
        });
      }
    } catch (err) {
      console.error("Export Excel failed:", err);
    } finally {
      setDownloadingExcel(false);
    }
  }

  // ----------------------------------------------------
  // Export PDF
  // ----------------------------------------------------
  async function exportPdf() {
    setDownloadingPdf(true);
    try {
      const timestamp = new Date().toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
      const user = readSessionFromStorage()?.user;
      const downloadedBy = user?.name
        ? `${user.name} (${user.email || user.department || "Executive"})`
        : user?.email || "System User";

      const activeFilterPanel: Array<{ label: string; value: string }> = [
        {
          label: "Date Filter",
          value:
            datePreset === "custom"
              ? `${customFrom} to ${customTo}`
              : datePreset.toUpperCase(),
        },
        ...(lockToUserId
          ? [{ label: "Scope", value: "Personal Records Only (Self)" }]
          : [
            {
              label: "Team Filter",
              value: teamFilter === "all" ? "All Teams" : "Selected Team",
            },
            {
              label: "Executive",
              value: executiveFilter === "all" ? "All Representatives" : executiveFilter,
            },
          ]),
        {
          label: "Payment Mode",
          value: paymentModeFilter === "all" ? "All Modes" : paymentModeFilter.toUpperCase(),
        },
        { label: "Search Query", value: searchQuery.trim() || "None" },
      ];

      if (activeTab === "claims") {
        const rows: any[] = [];
        let globalIndex = 0;

        if (claimsViewMode === "grouped") {
          for (const userGroup of groupedUserDateClaims) {
            const userTitle = `EXECUTIVE: ${userGroup.userName.toUpperCase()}`;
            const userSummary = `${userGroup.dateGroups.length} Date${userGroup.dateGroups.length !== 1 ? "s" : ""}  |  ${userGroup.totalExpensesCount} Claim${userGroup.totalExpensesCount !== 1 ? "s" : ""}`;
            const userTotal = `Total Claimed: ₹${formatMoney(userGroup.totalClaimedAmount)} | Authorized: ₹${formatMoney(userGroup.totalAuthorizedAmount)} | Approved: ₹${formatMoney(userGroup.totalApprovedAmount)}`;

            rows.push({
              _rowType: "USER_HEADER",
              title: `${userTitle}  —  ${userSummary}`,
              summaryRight: userTotal,
            });

            for (const dateGroup of userGroup.dateGroups) {
              const weekdayStr = dateGroup.weekday ? ` (${dateGroup.weekday.toUpperCase()})` : "";
              const wp = dateGroup.workPlan;
              const wpSummary = wp ? formatWorkPlanSummaryText(wp) : "";
              const planSnippet = wpSummary && wpSummary !== "—" ? `  |  Plan: ${wpSummary}` : "  |  Direct Claims";
              const dateTitle = `Date: ${dateGroup.mainDate}${weekdayStr}${planSnippet}`;
              const dateSummary = `${dateGroup.expenses.length} Claim${dateGroup.expenses.length !== 1 ? "s" : ""}`;
              const dateTotal = `Claimed: ₹${formatMoney(dateGroup.totalClaimedAmount)} | Authorized: ₹${formatMoney(dateGroup.totalAuthorizedAmount)} | Approved: ₹${formatMoney(dateGroup.totalApprovedAmount)}`;

              rows.push({
                _rowType: "DATE_HEADER",
                title: `${dateTitle}  —  ${dateSummary}`,
                summaryRight: dateTotal,
              });

              for (const e of dateGroup.expenses) {
                globalIndex++;
                const attCount = Array.isArray(e.attachments)
                  ? e.attachments.length
                  : e.receipt_attachment
                    ? 1
                    : 0;
                const startKm = e.start_reading ?? null;
                const closeKm = e.closing_reading ?? null;
                const odoText =
                  startKm != null && closeKm != null
                    ? `${startKm} → ${closeKm} (${(closeKm - startKm)} KM)`
                    : e.total_km != null
                      ? `${e.total_km} KM`
                      : "—";

                const billDateStr = e.bill_date ? formatPlanDate(e.bill_date) : "";
                const billInfo = e.bill_number
                  ? billDateStr
                    ? `${e.bill_number} (${billDateStr})`
                    : e.bill_number
                  : billDateStr || "—";

                const isAuth = e.status === "authorized" || e.status === "approved";
                const authAmt = isAuth
                  ? e.authorized_amount != null
                    ? Number(e.authorized_amount)
                    : e.status === "approved" && e.approved_amount != null
                      ? Number(e.approved_amount)
                      : Number(e.amount) || 0
                  : null;
                const authBy = (e as any).authorized_by
                  ? typeof (e as any).authorized_by === "object"
                    ? (e as any).authorized_by.name || (e as any).authorized_by.email || "—"
                    : String((e as any).authorized_by)
                  : "—";
                const approvedBy = e.approved_by
                  ? typeof e.approved_by === "object"
                    ? (e.approved_by as any).name || (e.approved_by as any).email || "—"
                    : String(e.approved_by)
                  : "—";

                rows.push({
                  rowNum: globalIndex,
                  category: (e.category || "").toUpperCase(),
                  subCategory: e.sub_category || "—",
                  claimed: `₹${formatMoney(e.amount)}`,
                  authorized: authAmt != null ? `₹${formatMoney(authAmt)}` : "—",
                  approved: e.status === "approved" ? `₹${formatMoney(e.approved_amount ?? e.amount)}` : "—",
                  paymentMode: (e.payment_mode || "cash").toUpperCase(),
                  vendor: e.vendor_name || "—",
                  billInfo,
                  distance: odoText,
                  attachments: attCount > 0 ? `${attCount} doc(s)` : "—",
                  status: (e.status || "").toUpperCase(),
                  authorizedBy: authBy,
                  approvedBy: approvedBy,
                  description: e.description || "—",
                });
              }

              // Date Subtotal row if date has > 1 claim
              if (dateGroup.expenses.length > 1) {
                rows.push({
                  _rowType: "DATE_TOTAL",
                  title: `Subtotal — ${dateGroup.mainDate} (${dateGroup.expenses.length} claims)`,
                  claimed: `₹${formatMoney(dateGroup.totalClaimedAmount)}`,
                  authorized: `₹${formatMoney(dateGroup.totalAuthorizedAmount)}`,
                  approved: `₹${formatMoney(dateGroup.totalApprovedAmount)}`,
                });
              }
            }

            // User Total footer if user has > 1 date
            if (userGroup.dateGroups.length > 1) {
              rows.push({
                _rowType: "USER_SUBTOTAL",
                title: `User Total — ${userGroup.userName} (${userGroup.totalExpensesCount} claims across ${userGroup.dateGroups.length} dates)`,
                claimed: `₹${formatMoney(userGroup.totalClaimedAmount)}`,
                authorized: `₹${formatMoney(userGroup.totalAuthorizedAmount)}`,
                approved: `₹${formatMoney(userGroup.totalApprovedAmount)}`,
              });
            }
          }

          // Grand Total row
          rows.push({
            _rowType: "TOTAL",
            title: "GRAND TOTAL",
            claimed: `₹${formatMoney(summaryMetrics.totalAmount)}`,
            authorized: `₹${formatMoney(summaryMetrics.authorizedAmount)}`,
            approved: `₹${formatMoney(summaryMetrics.approvedAmount)}`,
          });

          await downloadPdfReport({
            letterhead,
            filename: `expenses_report_${new Date().toISOString().slice(0, 10)}.pdf`,
            title: "Work Planner Expense Claims Master Report (Grouped)",
            subtitle: "Claims & Reimbursements Summary with Day Work Plan Details (Vehicle Rate: ₹3.50/KM)",
            downloadedBy,
            timestamp,
            filterPanel: activeFilterPanel,
            metadata: [
              { label: "Total Claims", value: String(summaryMetrics.totalCount) },
              { label: "Total Amount", value: `₹${formatMoney(summaryMetrics.totalAmount)}` },
              {
                label: "Authorized Amount",
                value: `₹${formatMoney(summaryMetrics.authorizedAmount)}`,
              },
              {
                label: "Approved Amount",
                value: `₹${formatMoney(summaryMetrics.approvedAmount)}`,
              },
              { label: "Pending Claims", value: String(summaryMetrics.pendingCount) },
            ],
            columns: [
              { key: "rowNum", label: "#", width: 0.45, align: "center" },
              { key: "category", label: "Category", width: 1.05, align: "left" },
              { key: "subCategory", label: "Sub Category", width: 1.05, align: "left" },
              { key: "claimed", label: "Claimed", width: 1.0, align: "right" },
              { key: "authorized", label: "Authorized", width: 1.0, align: "right" },
              { key: "approved", label: "Approved", width: 1.0, align: "right" },
              { key: "paymentMode", label: "Pay Mode", width: 0.75, align: "center" },
              { key: "vendor", label: "Vendor", width: 1.2, align: "left" },
              { key: "billInfo", label: "Bill / Date", width: 1.15, align: "left" },
              { key: "distance", label: "Distance", width: 1.0, align: "left" },
              { key: "attachments", label: "Docs", width: 0.55, align: "center" },
              { key: "status", label: "Status", width: 0.8, align: "center" },
              { key: "authorizedBy", label: "Authorized By", width: 1.05, align: "left" },
              { key: "approvedBy", label: "Approved By", width: 1.05, align: "left" },
              { key: "description", label: "Description", width: 1.8, align: "left" },
            ],
            rows,
          });
        } else {
          // Flat list format
          for (const e of filteredClaims) {
            globalIndex++;
            const attCount = Array.isArray(e.attachments)
              ? e.attachments.length
              : e.receipt_attachment
                ? 1
                : 0;
            const wpRow = e.work_plan && typeof e.work_plan === "object" ? e.work_plan : null;
            const startKm = e.start_reading ?? null;
            const closeKm = e.closing_reading ?? null;
            const odoText =
              startKm != null && closeKm != null
                ? `${startKm} → ${closeKm} (${(closeKm - startKm)} KM)`
                : e.total_km != null
                  ? `${e.total_km} KM`
                  : "—";

            const isAuth = e.status === "authorized" || e.status === "approved";
            const authAmt = isAuth
              ? e.authorized_amount != null
                ? Number(e.authorized_amount)
                : e.status === "approved" && e.approved_amount != null
                  ? Number(e.approved_amount)
                  : Number(e.amount) || 0
              : null;
            const authBy = (e as any).authorized_by
              ? typeof (e as any).authorized_by === "object"
                ? (e as any).authorized_by.name || (e as any).authorized_by.email || "—"
                : String((e as any).authorized_by)
              : "—";
            const approvedBy = e.approved_by
              ? typeof e.approved_by === "object"
                ? (e.approved_by as any).name || (e.approved_by as any).email || "—"
                : String(e.approved_by)
              : "—";

            rows.push({
              rowNum: globalIndex,
              date: formatPlanDate(e.expense_date),
              executive: resolveExpenseSalesUser(e),
              planType: wpRow?.plan_type || "—",
              planLocation: formatWorkPlanLocation(wpRow),
              category: (e.category || "").toUpperCase(),
              subCategory: e.sub_category || "—",
              claimed: `₹${formatMoney(e.amount)}`,
              authorized: authAmt != null ? `₹${formatMoney(authAmt)}` : "—",
              approved: e.status === "approved" ? `₹${formatMoney(e.approved_amount ?? e.amount)}` : "—",
              paymentMode: (e.payment_mode || "cash").toUpperCase(),
              vendor: e.vendor_name || "—",
              distance: odoText,
              attachments: attCount > 0 ? `${attCount} doc(s)` : "—",
              status: (e.status || "").toUpperCase(),
              authorizedBy: authBy,
              approvedBy: approvedBy,
              description: e.description || "—",
            });
          }

          rows.push({
            _rowType: "TOTAL",
            title: "GRAND TOTAL",
            claimed: `₹${formatMoney(summaryMetrics.totalAmount)}`,
            authorized: `₹${formatMoney(summaryMetrics.authorizedAmount)}`,
            approved: `₹${formatMoney(summaryMetrics.approvedAmount)}`,
          });

          await downloadPdfReport({
            letterhead,
            filename: `expenses_flat_report_${new Date().toISOString().slice(0, 10)}.pdf`,
            title: "Work Planner Expense Claims Master Report (Flat)",
            subtitle: "Claims & Reimbursements Ledger (Vehicle Rate: ₹3.50/KM)",
            downloadedBy,
            timestamp,
            filterPanel: activeFilterPanel,
            metadata: [
              { label: "Total Claims", value: String(summaryMetrics.totalCount) },
              { label: "Total Amount", value: `₹${formatMoney(summaryMetrics.totalAmount)}` },
              {
                label: "Authorized Amount",
                value: `₹${formatMoney(summaryMetrics.authorizedAmount)}`,
              },
              {
                label: "Approved Amount",
                value: `₹${formatMoney(summaryMetrics.approvedAmount)}`,
              },
              { label: "Pending Claims", value: String(summaryMetrics.pendingCount) },
            ],
            columns: [
              { key: "rowNum", label: "#", width: 0.45, align: "center" },
              { key: "date", label: "Date", width: 0.9, align: "left" },
              { key: "executive", label: "Executive", width: 1.25, align: "left" },
              { key: "planType", label: "Plan", width: 0.85, align: "left" },
              { key: "planLocation", label: "Location", width: 0.95, align: "left" },
              { key: "category", label: "Category", width: 0.95, align: "left" },
              { key: "subCategory", label: "Sub Category", width: 0.95, align: "left" },
              { key: "claimed", label: "Claimed", width: 0.95, align: "right" },
              { key: "authorized", label: "Authorized", width: 0.95, align: "right" },
              { key: "approved", label: "Approved", width: 0.95, align: "right" },
              { key: "paymentMode", label: "Pay Mode", width: 0.75, align: "center" },
              { key: "vendor", label: "Vendor", width: 1.05, align: "left" },
              { key: "distance", label: "KM", width: 0.9, align: "left" },
              { key: "attachments", label: "Docs", width: 0.55, align: "center" },
              { key: "status", label: "Status", width: 0.75, align: "center" },
              { key: "authorizedBy", label: "Authorized By", width: 1.05, align: "left" },
              { key: "approvedBy", label: "Approved By", width: 1.0, align: "left" },
              { key: "description", label: "Description", width: 1.5, align: "left" },
            ],
            rows,
          });
        }
      } else if (activeTab === "advances") {
        const rows = filteredAdvances.map((adv, idx) => ({
          rowNum: idx + 1,
          advNo: adv.advance_number,
          date: formatPlanDate(adv.request_date || adv.createdAt),
          executive: salesUserLabel(adv.sales_user),
          requested: `₹${formatMoney(adv.amount)}`,
          approved: adv.status !== "pending" && adv.status !== "rejected" ? `₹${formatMoney(adv.approved_amount ?? adv.amount)}` : "—",
          disbursed: `₹${formatMoney(adv.disbursed_amount)}`,
          settled: `₹${formatMoney(adv.settled_amount)}`,
          balance: `₹${formatMoney(adv.remaining_balance)}`,
          method: adv.payment_method || "Bank Transfer",
          status: (adv.status || "").toUpperCase(),
          purpose: adv.purpose || "—",
        }));

        await downloadPdfReport({
          letterhead,
          filename: `tour_advances_report_${new Date().toISOString().slice(0, 10)}.pdf`,
          title: "Work Planner Tour Advances & Balances Report",
          subtitle: "Tour Advances Issuance & Ledger Reconciliation",
          downloadedBy,
          timestamp,
          filterPanel: activeFilterPanel,
          metadata: [
            { label: "Total Advances", value: String(summaryMetrics.totalCount) },
            { label: "Total Disbursed", value: `₹${formatMoney(summaryMetrics.totalAmount)}` },
            {
              label: "Outstanding Balance",
              value: `₹${formatMoney((summaryMetrics as any).remainingBalance)}`,
            },
            { label: "Pending Requests", value: String(summaryMetrics.pendingCount) },
          ],
          columns: [
            { key: "rowNum", label: "#", width: 0.5, align: "left" },
            { key: "advNo", label: "Adv #", width: 1.2, align: "left" },
            { key: "date", label: "Date", width: 1.1, align: "left" },
            { key: "executive", label: "Executive", width: 1.5, align: "left" },
            { key: "requested", label: "Req (₹)", width: 1.0, align: "right" },
            { key: "approved", label: "Apprv (₹)", width: 1.0, align: "right" },
            { key: "disbursed", label: "Disb (₹)", width: 1.0, align: "right" },
            { key: "settled", label: "Settled (₹)", width: 1.0, align: "right" },
            { key: "balance", label: "Balance (₹)", width: 1.0, align: "right" },
            { key: "method", label: "Mode", width: 1.1, align: "center" },
            { key: "status", label: "Status", width: 1.0, align: "center" },
            { key: "purpose", label: "Purpose", width: 1.6, align: "left" },
          ],
          rows,
        });
      } else {
        const rows = filteredSettlements.map((set, idx) => ({
          rowNum: idx + 1,
          setNo: set.settlement_number,
          date: formatPlanDate(set.settlement_date),
          executive: salesUserLabel(set.sales_user),
          mode: set.settlement_mode?.toUpperCase(),
          claimed: `₹${formatMoney(set.total_claim_amount)}`,
          advanceDeducted: `₹${formatMoney(set.advance_deduction_amount)}`,
          directPaid: `₹${formatMoney(set.direct_payment_amount)}`,
          method: set.payment_method || "Bank Transfer",
          txn: set.transaction_reference || "—",
          notes: set.settlement_notes || "—",
        }));

        await downloadPdfReport({
          letterhead,
          filename: `expense_settlements_report_${new Date().toISOString().slice(0, 10)}.pdf`,
          title: "Work Planner Expense Settlements & Vouchers Report",
          subtitle: "Completed Financial Settlements & Direct Payment Vouchers",
          downloadedBy,
          timestamp,
          filterPanel: activeFilterPanel,
          metadata: [
            { label: "Total Settlements", value: String(summaryMetrics.totalCount) },
            { label: "Total Claimed", value: `₹${formatMoney(summaryMetrics.totalAmount)}` },
            {
              label: "Advance Deducted",
              value: `₹${formatMoney((summaryMetrics as any).advanceDeducted)}`,
            },
            {
              label: "Direct Paid",
              value: `₹${formatMoney((summaryMetrics as any).directPaid)}`,
            },
          ],
          columns: [
            { key: "rowNum", label: "#", width: 0.5, align: "left" },
            { key: "setNo", label: "Voucher #", width: 1.3, align: "left" },
            { key: "date", label: "Date", width: 1.1, align: "left" },
            { key: "executive", label: "Executive", width: 1.5, align: "left" },
            { key: "mode", label: "Mode", width: 1.2, align: "center" },
            { key: "claimed", label: "Claimed (₹)", width: 1.2, align: "right" },
            { key: "advanceDeducted", label: "Adv Ded (₹)", width: 1.2, align: "right" },
            { key: "directPaid", label: "Paid (₹)", width: 1.2, align: "right" },
            { key: "method", label: "Method", width: 1.1, align: "center" },
            { key: "txn", label: "Txn Ref", width: 1.2, align: "left" },
            { key: "notes", label: "Notes", width: 1.5, align: "left" },
          ],
          rows,
        });
      }
    } catch (err) {
      console.error("Export PDF failed:", err);
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-sm"
        role="presentation"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full h-full max-w-[98vw] max-h-[96vh] flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border bg-surface-muted/40 px-4 sm:px-5 py-3 shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 shrink-0">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-foreground truncate">
                    {title || "Financial & Expenses Master Hub"}
                  </h2>
                  <span className="rounded bg-teal-500/10 text-teal-600 dark:text-teal-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    {lockToUserId ? "My Personal Records" : "Interactive Sheet"}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-muted truncate">
                  Displaying {summaryMetrics.totalCount} {summaryMetrics.label1.toLowerCase()} entries
                </p>
              </div>
            </div>

            {/* Claims Header Badge */}
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-surface-muted px-3 py-1.5 border border-border text-xs font-semibold text-foreground">
              <FileSpreadsheet className="h-3.5 w-3.5 text-teal-500" />
              Claims ({filteredClaims.length})
            </div>

            {/* Actions Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setShowFilterPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold active:scale-95 transition ${showFilterPanel
                    ? "border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400"
                    : "border-border bg-card text-foreground hover:bg-surface-muted"
                  }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Filters
                {activeFiltersCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-teal-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {activeFiltersCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={loadReportData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition disabled:opacity-50"
                title="Refresh sheet data"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <button
                type="button"
                disabled={downloadingCsv || summaryMetrics.totalCount === 0}
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/30 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 active:scale-95 disabled:opacity-50 transition shadow-xs"
              >
                <Download className="h-4 w-4" />
                {downloadingCsv ? "Exporting…" : "CSV"}
              </button>
              <button
                type="button"
                disabled={downloadingExcel || summaryMetrics.totalCount === 0}
                onClick={exportExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/40 bg-teal-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-teal-700 active:scale-95 disabled:opacity-50 transition shadow-xs"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {downloadingExcel ? "Generating…" : "Excel"}
              </button>
              <button
                type="button"
                disabled={downloadingPdf || summaryMetrics.totalCount === 0}
                onClick={exportPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 active:scale-95 disabled:opacity-50 transition shadow-xs"
              >
                <Download className="h-4 w-4" />
                {downloadingPdf ? "Generating…" : "PDF"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground active:scale-90 transition ml-auto sm:ml-0"
                title="Close report modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Expandable Filter Panel */}
          {showFilterPanel && (
            <div className="border-b border-border bg-card p-4 space-y-3 shadow-inner">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Filter className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {activeTab === "claims"
                      ? "Expense Claims Filters"
                      : activeTab === "advances"
                        ? "Tour Advances Filters"
                        : "Expense Settlement Filters"}
                  </h4>
                  {activeFiltersCount > 0 && (
                    <span className="text-[11px] text-muted">
                      ({activeFiltersCount} filters applied)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  {!lockToUserId && allowedScopes.length > 1 && (
                    <div className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5">
                      {allowedScopes.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setReportScope(s.id);
                            setTeamFilter("all");
                            setExecutiveFilter("all");
                          }}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            reportScope === s.id
                              ? "bg-teal-600 text-white shadow-xs"
                              : "text-muted hover:text-foreground"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 text-xs text-rose-500 hover:underline font-semibold"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset All Filters
                  </button>
                </div>
              </div>

              {/* Filter Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {/* 1. Date Range Preset */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted">Date Range</label>
                  <select
                    value={datePreset}
                    onChange={(e) => setDatePreset(e.target.value as ReportDatePreset)}
                    className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                  >
                    <option value="all">All Time</option>
                    <option value="today">Today</option>
                    <option value="7d">Last 7 Days</option>
                    <option value="current_month">Current Month</option>
                    <option value="last_month">Last Month</option>
                    <option value="custom">Custom Date Range</option>
                  </select>
                </div>

                {/* 2. Hierarchy Team Filter */}
                {!lockToUserId && reportScope !== "mine" && elevatedRole && teamOptions.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted">Reporting Team</label>
                    <select
                      value={teamFilter}
                      onChange={(e) => {
                        setTeamFilter(e.target.value);
                        setExecutiveFilter("all");
                      }}
                      className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                    >
                      <option value="all">All Visible Teams</option>
                      {teamOptions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* 3. Executive Filter */}
                {!lockToUserId && elevatedRole && executiveOptions.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted">Sales Executive</label>
                    <select
                      value={executiveFilter}
                      onChange={(e) => setExecutiveFilter(e.target.value)}
                      className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                    >
                      <option value="all">All Representatives</option>
                      {executiveOptions.map((exec) => (
                        <option key={exec.id} value={exec.id}>
                          {exec.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Claims-Specific: Category & Sub-Category */}
                {activeTab === "claims" && (
                  <>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted">Category</label>
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                      >
                        <option value="all">All Categories</option>
                        {WORK_PLAN_EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted">Sub-Category</label>
                      <select
                        value={subCategoryFilter}
                        onChange={(e) => setSubCategoryFilter(e.target.value)}
                        className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                      >
                        <option value="all">All Sub-Categories</option>
                        {WORK_PLAN_TRAVEL_SUB_CATEGORIES.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted">Claim Source</label>
                      <select
                        value={claimSourceFilter}
                        onChange={(e) => setClaimSourceFilter(e.target.value as "all" | "work_plan" | "direct")}
                        className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                      >
                        <option value="all">All Claims</option>
                        <option value="work_plan">Work Plan Claims</option>
                        <option value="direct">Direct Claims (No Work Plan)</option>
                      </select>
                    </div>
                  </>
                )}

                {/* Payment Mode */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted">Payment Mode</label>
                  <select
                    value={paymentModeFilter}
                    onChange={(e) => setPaymentModeFilter(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                  >
                    <option value="all">All Modes</option>
                    {WORK_PLAN_EXPENSE_PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Corporate Card">Corporate Card</option>
                  </select>
                </div>

                {/* Status Filter */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted">Status</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                  >
                    <option value="all">All Statuses</option>
                    {activeTab === "claims" ? (
                      WORK_PLAN_EXPENSE_STATUS_TABS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))
                    ) : activeTab === "advances" ? (
                      <>
                        <option value="pending">Pending Approval</option>
                        <option value="approved">Approved</option>
                        <option value="disbursed">Disbursed</option>
                        <option value="settled">Settled</option>
                        <option value="refunded">Refunded</option>
                        <option value="rejected">Rejected</option>
                      </>
                    ) : (
                      <option value="settled">Settled</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Custom Dates & Search */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {datePreset === "custom" && (
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-xs">
                    <span className="text-muted text-[11px] font-semibold">From:</span>
                    <input
                      type="date"
                      value={customFrom}
                      max={customTo || undefined}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="bg-transparent text-foreground outline-none text-xs"
                    />
                    <span className="text-muted text-[11px] font-semibold ml-2">To:</span>
                    <input
                      type="date"
                      value={customTo}
                      min={customFrom || undefined}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="bg-transparent text-foreground outline-none text-xs"
                    />
                  </div>
                )}

                {/* View Mode Toggle when on Claims tab */}
                {activeTab === "claims" && (
                  <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-muted/80 p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setClaimsViewMode("grouped")}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${claimsViewMode === "grouped"
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted hover:text-foreground"
                        }`}
                      title="Group claims day-wide by date with day work plan details"
                    >
                      <Layers className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Grouped by Date</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setClaimsViewMode("flat")}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${claimsViewMode === "flat"
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted hover:text-foreground"
                        }`}
                      title="Flat list of all individual claims"
                    >
                      <List className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Flat List</span>
                    </button>
                  </div>
                )}

                <div className="relative min-w-[280px] flex-1 max-w-md">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
                  <input
                    type="text"
                    placeholder={`Search ${activeTab} records, executive, reference, notes...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface-muted pl-9 pr-3 py-1.5 text-xs text-foreground outline-none focus:border-teal-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Sheet Table View */}
          <div className="flex-1 overflow-auto bg-card">
            {loading ? (
              <div className="flex h-64 items-center justify-center text-xs text-muted gap-2">
                <RefreshCw className="h-4 w-4 animate-spin text-teal-500" />
                Loading {activeTab} spreadsheet data…
              </div>
            ) : summaryMetrics.totalCount === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center text-muted p-6 text-center">
                <Table className="h-10 w-10 text-muted/50 mb-2" />
                <p className="text-sm font-semibold text-foreground">No matching {activeTab} found</p>
                <p className="text-xs text-muted mt-1">
                  Try adjusting or resetting your filter criteria.
                </p>
              </div>
            ) : activeTab === "claims" ? (
              /* Claims Sheet */
              <table className="w-full border-collapse text-left text-xs font-sans">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/80 text-[11px] font-bold text-muted uppercase tracking-wider select-none sticky top-0 z-10 shadow-xs">
                    <th className="w-12 border-r border-border px-3 py-2 text-center bg-surface-muted">
                      #
                    </th>
                    {claimsViewMode === "flat" && (
                      <>
                        <th className="border-r border-border px-3 py-2 w-32">Expense Date</th>
                        <th className="border-r border-border px-3 py-2 w-44">Sales Executive</th>
                        <th className="border-r border-border px-3 py-2 min-w-[200px]">Day Work Plan</th>
                      </>
                    )}
                    <th className="border-r border-border px-3 py-2 w-32">Category</th>
                    <th className="border-r border-border px-3 py-2 w-36">Sub Category</th>
                    <th className="border-r border-border px-3 py-2 w-28 text-right">Claimed (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-28 text-right">Authorized (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-28 text-right">Approved (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-32">Payment Mode</th>
                    <th className="border-r border-border px-3 py-2 w-40">Vendor Name</th>
                    <th className="border-r border-border px-3 py-2 w-32">Bill No</th>
                    <th className="border-r border-border px-3 py-2 w-36 font-mono">
                      Odometer / Distance
                    </th>
                    <th className="border-r border-border px-3 py-2 w-28 text-center">Attachments</th>
                    <th className="border-r border-border px-3 py-2 w-32">Status</th>
                    <th className="border-r border-border px-3 py-2 w-36">Authorized By</th>
                    <th className="border-r border-border px-3 py-2 w-36">Approved By</th>
                    <th className="px-3 py-2 min-w-[200px]">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {claimsViewMode === "grouped" ? (
                    groupedUserDateClaims.map((userGroup) => (
                      <Fragment key={userGroup.userId}>
                        {/* User Header Row */}
                        <tr className="border-y-2 border-border/80 bg-surface-muted/90 text-foreground sticky top-8 z-[5]">
                          <td colSpan={15} className="px-4 py-2">
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <div className="h-6 w-6 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-400 text-xs font-bold flex items-center justify-center shrink-0">
                                  {userGroup.userName.charAt(0).toUpperCase()}
                                </div>
                                <span className="text-xs sm:text-sm font-bold">{userGroup.userName}</span>
                                <span className="text-muted text-[11px] font-normal ml-1">
                                  ({userGroup.dateGroups.length} {userGroup.dateGroups.length === 1 ? "date" : "dates"} · {userGroup.totalExpensesCount} {userGroup.totalExpensesCount === 1 ? "claim" : "claims"})
                                </span>
                              </div>
                              <div className="text-right text-xs sm:text-sm font-extrabold text-foreground whitespace-nowrap flex items-center gap-3">
                                <div>
                                  <span className="text-[11px] text-muted font-normal mr-1.5">Total Claimed:</span>
                                  ₹{formatMoney(userGroup.totalClaimedAmount)}
                                </div>
                                <div className="text-teal-600 dark:text-teal-400">
                                  <span className="text-[11px] text-muted font-normal mr-1.5">Authorized:</span>
                                  ₹{formatMoney(userGroup.totalAuthorizedAmount)}
                                </div>
                                <div className="text-emerald-600 dark:text-emerald-400">
                                  <span className="text-[11px] text-muted font-normal mr-1.5">Approved:</span>
                                  ₹{formatMoney(userGroup.totalApprovedAmount)}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Date Groups under this User */}
                        {userGroup.dateGroups.map((dateGroup) => (
                          <Fragment key={`${userGroup.userId}__${dateGroup.dateKey}`}>
                            {/* Date Sub-Header Row */}
                            <tr className="border-b border-border/70 bg-card hover:bg-surface-muted/20">
                              <td colSpan={15} className="px-5 py-2">
                                <div className="flex items-center justify-between gap-3 flex-wrap">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Calendar className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                    <span className="font-bold text-xs text-foreground">{dateGroup.mainDate}</span>
                                    {dateGroup.weekday && (
                                      <span className="text-[11px] text-muted font-medium">({dateGroup.weekday})</span>
                                    )}
                                    {dateGroup.isToday && (
                                      <span className="text-[10px] uppercase font-extrabold px-1.5 py-0.5 rounded-full bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                                        Today
                                      </span>
                                    )}
                                    <span className="text-[11px] text-muted font-normal">
                                      ({dateGroup.expenses.length} {dateGroup.expenses.length === 1 ? "claim" : "claims"})
                                    </span>
                                    <div className="ml-2">
                                      {dateGroup.workPlan ? (
                                        renderWorkPlanBadge(dateGroup.workPlan)
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-muted italic bg-surface-muted/50 border border-border/50">
                                          Direct Claims
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="text-xs font-bold text-foreground whitespace-nowrap flex items-center gap-3">
                                    <div>
                                      <span className="text-[10px] text-muted font-normal mr-1.5">Claimed:</span>
                                      ₹{formatMoney(dateGroup.totalClaimedAmount)}
                                    </div>
                                    <div className="text-teal-600 dark:text-teal-400">
                                      <span className="text-[10px] text-muted font-normal mr-1.5">Authorized:</span>
                                      ₹{formatMoney(dateGroup.totalAuthorizedAmount)}
                                    </div>
                                    <div className="text-emerald-600 dark:text-emerald-400">
                                      <span className="text-[10px] text-muted font-normal mr-1.5">Approved:</span>
                                      ₹{formatMoney(dateGroup.totalApprovedAmount)}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>

                            {/* Date Claims */}
                            {dateGroup.expenses.map((e, idx) => {
                              const isBike = e.category === "Travel" && e.sub_category === "Private Bike";
                              const isCar = e.category === "Travel" && e.sub_category === "Private Car";
                              const startKm = e.start_reading ?? null;
                              const closeKm = e.closing_reading ?? null;
                              const rateTag = isBike || isCar ? ` @ ₹${(e as any).rate_per_km ?? (isCar ? 6 : 3.5)}` : "";
                              const odoText =
                                startKm != null && closeKm != null
                                  ? `${startKm.toLocaleString()} → ${closeKm.toLocaleString()} (${(closeKm - startKm).toLocaleString()} KM${rateTag})`
                                  : "—";

                              const isAuth = e.status === "authorized" || e.status === "approved";
                              const authAmt = isAuth
                                ? e.authorized_amount != null
                                  ? Number(e.authorized_amount)
                                  : e.status === "approved" && e.approved_amount != null
                                    ? Number(e.approved_amount)
                                    : Number(e.amount) || 0
                                : null;
                              const authBy = (e as any).authorized_by
                                ? typeof (e as any).authorized_by === "object"
                                  ? (e as any).authorized_by.name || (e as any).authorized_by.email || "—"
                                  : String((e as any).authorized_by)
                                : "—";
                              const approvedBy = e.approved_by
                                ? typeof e.approved_by === "object"
                                  ? (e.approved_by as any).name || (e.approved_by as any).email || "—"
                                  : String(e.approved_by)
                                : "—";

                              const rawAtts = (Array.isArray(e.attachments) && e.attachments.length > 0)
                                ? e.attachments
                                : e.receipt_attachment
                                  ? [e.receipt_attachment]
                                  : [];
                              const attachmentsList = rawAtts
                                .map((attItem: any, attIdx: number) => {
                                  if (typeof attItem === "string") {
                                    return {
                                      original_name: `Attachment #${attIdx + 1}`,
                                      filename: `Attachment #${attIdx + 1}`,
                                      name: `Attachment #${attIdx + 1}`,
                                      url: `/api/work-planner/attachments/${attItem}/preview`,
                                      mime_type: "",
                                      mime: "",
                                    };
                                  }
                                  const id =
                                    attItem?._id || attItem?.attachment_id || attItem?.file_id || attItem?.id;
                                  const resolvedUrl =
                                    typeof attItem?.url === "string"
                                      ? attItem.url
                                      : (attItem?.url && typeof attItem.url.url === "string")
                                        ? attItem.url.url
                                        : id
                                          ? `/api/work-planner/attachments/${id}/preview`
                                          : "";
                                  const name =
                                    attItem?.original_name ||
                                    attItem?.filename ||
                                    attItem?.name ||
                                    `Attachment #${attIdx + 1}`;
                                  const mime = attItem?.mime_type || attItem?.mime || "";
                                  return {
                                    original_name: name,
                                    filename: name,
                                    name,
                                    url: resolvedUrl,
                                    mime_type: mime,
                                    mime,
                                  };
                                })
                                .filter((a) => Boolean(a.url));

                              return (
                                <tr
                                  key={e._id || e.id || idx}
                                  className="hover:bg-surface-muted/60 transition group"
                                >
                                  <td className="border-r border-border/60 px-3 py-2 text-center text-muted font-mono font-medium bg-surface-muted/30 group-hover:bg-surface-muted">
                                    {idx + 1}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 whitespace-nowrap">
                                    <span className="rounded bg-teal-500/10 text-teal-600 dark:text-teal-400 px-2 py-0.5 text-[11px] font-bold">
                                      {e.category || "Other"}
                                    </span>
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                                    {e.sub_category || "—"}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-right font-medium text-foreground tabular-nums">
                                    ₹{formatMoney(e.amount)}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-right font-bold tabular-nums">
                                    {authAmt != null ? (
                                      <span className="text-teal-600 dark:text-teal-400">
                                        ₹{formatMoney(authAmt)}
                                      </span>
                                    ) : (
                                      <span className="text-muted">—</span>
                                    )}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-right font-bold tabular-nums">
                                    {e.status === "approved" ? (
                                      <span className="text-emerald-600 dark:text-emerald-400">
                                        ₹{formatMoney(e.approved_amount ?? e.amount)}
                                      </span>
                                    ) : (
                                      <span className="text-muted">—</span>
                                    )}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                                    {e.payment_mode || "Cash"}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-foreground truncate max-w-[160px]">
                                    {e.vendor_name || "—"}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 font-mono text-muted whitespace-nowrap">
                                    {e.bill_number || "—"}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-muted font-mono text-[11px] whitespace-nowrap">
                                    {odoText}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-center whitespace-nowrap">
                                    {attachmentsList.length > 0 && attachmentsList[0]?.url ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const a0 = attachmentsList[0];
                                          openPreview({
                                            name: a0.original_name || a0.filename || (a0 as any).name || "Expense Attachment",
                                            url: typeof a0.url === "string" ? a0.url : "",
                                            mime: a0.mime_type || (a0 as any).mime,
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 rounded bg-teal-500/10 hover:bg-teal-500/20 px-2 py-0.5 text-[11px] font-bold text-teal-600 dark:text-teal-400 transition"
                                        title="Click to preview attachment"
                                      >
                                        <Eye className="h-3 w-3" />
                                        {attachmentsList.length} file{attachmentsList.length > 1 ? "s" : ""}
                                      </button>
                                    ) : (
                                      <span className="text-muted">—</span>
                                    )}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 whitespace-nowrap">
                                    {renderExpenseStatusBadge(e.status)}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                                    {authBy}
                                  </td>
                                  <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                                    {approvedBy}
                                  </td>
                                  <td className="px-3 py-2 text-muted truncate max-w-[250px]">
                                    {e.description || "—"}
                                  </td>
                                </tr>
                              );
                            })}

                            {/* Date Subtotal row if > 1 claim */}
                            {dateGroup.expenses.length > 1 && (
                              <tr className="bg-surface-muted/30 border-b border-border/60 text-xs">
                                <td colSpan={3} className="px-3 py-1.5 text-right font-semibold text-muted">
                                  Subtotal — {dateGroup.mainDate}:
                                </td>
                                <td className="px-3 py-1.5 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                                  ₹{formatMoney(dateGroup.totalClaimedAmount)}
                                </td>
                                <td className="px-3 py-1.5 text-right font-extrabold text-teal-600 dark:text-teal-400 tabular-nums whitespace-nowrap">
                                  ₹{formatMoney(dateGroup.totalAuthorizedAmount)}
                                </td>
                                <td className="px-3 py-1.5 text-right font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                                  ₹{formatMoney(dateGroup.totalApprovedAmount)}
                                </td>
                                <td colSpan={9} />
                              </tr>
                            )}
                          </Fragment>
                        ))}

                        {/* User Total Footer if > 1 date */}
                        {userGroup.dateGroups.length > 1 && (
                          <tr className="bg-surface-muted/60 border-b-2 border-border text-xs font-bold">
                            <td colSpan={3} className="px-3 py-2 text-right text-foreground">
                              User Total — {userGroup.userName}:
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                              ₹{formatMoney(userGroup.totalClaimedAmount)}
                            </td>
                            <td className="px-3 py-2 text-right font-extrabold text-teal-600 dark:text-teal-400 tabular-nums whitespace-nowrap">
                              ₹{formatMoney(userGroup.totalAuthorizedAmount)}
                            </td>
                            <td className="px-3 py-2 text-right font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                              ₹{formatMoney(userGroup.totalApprovedAmount)}
                            </td>
                            <td colSpan={9} />
                          </tr>
                        )}
                      </Fragment>
                    ))
                  ) : (
                    filteredClaims.map((e, idx) => {
                      const exec = resolveExpenseSalesUser(e);
                      const isBike = e.category === "Travel" && e.sub_category === "Private Bike";
                      const isCar = e.category === "Travel" && e.sub_category === "Private Car";
                      const startKm = e.start_reading ?? null;
                      const closeKm = e.closing_reading ?? null;
                      const rateTag = isBike || isCar ? ` @ ₹${(e as any).rate_per_km ?? (isCar ? 6 : 3.5)}` : "";
                      const odoText =
                        startKm != null && closeKm != null
                          ? `${startKm.toLocaleString()} → ${closeKm.toLocaleString()} (${(closeKm - startKm).toLocaleString()} KM${rateTag})`
                          : "—";

                      const isAuth = e.status === "authorized" || e.status === "approved";
                      const authAmt = isAuth
                        ? e.authorized_amount != null
                          ? Number(e.authorized_amount)
                          : e.status === "approved" && e.approved_amount != null
                            ? Number(e.approved_amount)
                            : Number(e.amount) || 0
                        : null;
                      const authBy = (e as any).authorized_by
                        ? typeof (e as any).authorized_by === "object"
                          ? (e as any).authorized_by.name || (e as any).authorized_by.email || "—"
                          : String((e as any).authorized_by)
                        : "—";
                      const approvedBy = e.approved_by
                        ? typeof e.approved_by === "object"
                          ? (e.approved_by as any).name || (e.approved_by as any).email || "—"
                          : String(e.approved_by)
                        : "—";

                      const rawAtts = (Array.isArray(e.attachments) && e.attachments.length > 0)
                        ? e.attachments
                        : e.receipt_attachment
                          ? [e.receipt_attachment]
                          : [];
                      const attachmentsList = rawAtts
                        .map((attItem: any, attIdx: number) => {
                          if (typeof attItem === "string") {
                            return {
                              original_name: `Attachment #${attIdx + 1}`,
                              filename: `Attachment #${attIdx + 1}`,
                              name: `Attachment #${attIdx + 1}`,
                              url: `/api/work-planner/attachments/${attItem}/preview`,
                              mime_type: "",
                              mime: "",
                            };
                          }
                          const id =
                            attItem?._id || attItem?.attachment_id || attItem?.file_id || attItem?.id;
                          const resolvedUrl =
                            typeof attItem?.url === "string"
                              ? attItem.url
                              : (attItem?.url && typeof attItem.url.url === "string")
                                ? attItem.url.url
                                : id
                                  ? `/api/work-planner/attachments/${id}/preview`
                                  : "";
                          const name =
                            attItem?.original_name ||
                            attItem?.filename ||
                            attItem?.name ||
                            `Attachment #${attIdx + 1}`;
                          const mime = attItem?.mime_type || attItem?.mime || "";
                          return {
                            original_name: name,
                            filename: name,
                            name,
                            url: resolvedUrl,
                            mime_type: mime,
                            mime,
                          };
                        })
                        .filter((a) => Boolean(a.url));

                      return (
                        <tr
                          key={e._id || e.id || idx}
                          className="hover:bg-surface-muted/60 transition group"
                        >
                          <td className="border-r border-border/60 px-3 py-2 text-center text-muted font-mono font-medium bg-surface-muted/30 group-hover:bg-surface-muted">
                            {idx + 1}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground whitespace-nowrap">
                            {formatPlanDate(e.expense_date)}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 font-semibold text-foreground whitespace-nowrap">
                            {exec}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2">
                            {renderWorkPlanBadge(e.work_plan)}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 whitespace-nowrap">
                            <span className="rounded bg-teal-500/10 text-teal-600 dark:text-teal-400 px-2 py-0.5 text-[11px] font-bold">
                              {e.category || "Other"}
                            </span>
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                            {e.sub_category || "—"}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-right font-medium text-foreground tabular-nums">
                            ₹{formatMoney(e.amount)}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-right font-bold tabular-nums">
                            {authAmt != null ? (
                              <span className="text-teal-600 dark:text-teal-400">
                                ₹{formatMoney(authAmt)}
                              </span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-right font-bold tabular-nums">
                            {e.status === "approved" ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                ₹{formatMoney(e.approved_amount ?? e.amount)}
                              </span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                            {e.payment_mode || "Cash"}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-foreground truncate max-w-[160px]">
                            {e.vendor_name || "—"}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 font-mono text-muted whitespace-nowrap">
                            {e.bill_number || "—"}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-muted font-mono text-[11px] whitespace-nowrap">
                            {odoText}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-center whitespace-nowrap">
                            {attachmentsList.length > 0 && attachmentsList[0]?.url ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const a0 = attachmentsList[0];
                                  openPreview({
                                    name: a0.original_name || a0.filename || (a0 as any).name || "Expense Attachment",
                                    url: typeof a0.url === "string" ? a0.url : "",
                                    mime: a0.mime_type || (a0 as any).mime,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded bg-teal-500/10 hover:bg-teal-500/20 px-2 py-0.5 text-[11px] font-bold text-teal-600 dark:text-teal-400 transition"
                                title="Click to preview attachment"
                              >
                                <Eye className="h-3 w-3" />
                                {attachmentsList.length} file{attachmentsList.length > 1 ? "s" : ""}
                              </button>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 whitespace-nowrap">
                            {renderExpenseStatusBadge(e.status)}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                            {authBy}
                          </td>
                          <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                            {approvedBy}
                          </td>
                          <td className="px-3 py-2 text-muted truncate max-w-[250px]">
                            {e.description || "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : activeTab === "advances" ? (
              /* Advances Sheet */
              <table className="w-full border-collapse text-left text-xs font-sans">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/80 text-[11px] font-bold text-muted uppercase tracking-wider select-none sticky top-0 z-10 shadow-xs">
                    <th className="w-12 border-r border-border px-3 py-2 text-center bg-surface-muted">
                      #
                    </th>
                    <th className="border-r border-border px-3 py-2 w-32">Advance #</th>
                    <th className="border-r border-border px-3 py-2 w-32">Date</th>
                    <th className="border-r border-border px-3 py-2 w-44">Sales Executive</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-right">Requested (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-right">Approved (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-right">Disbursed (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-right">Balance (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-36">Payment Mode</th>
                    <th className="border-r border-border px-3 py-2 w-36 font-mono">Txn Ref</th>
                    <th className="border-r border-border px-3 py-2 w-28 text-center">Receipts</th>
                    <th className="border-r border-border px-3 py-2 w-32">Status</th>
                    <th className="px-3 py-2 min-w-[200px]">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredAdvances.map((adv, idx) => {
                    const exec = salesUserLabel(adv.sales_user);
                    const rawAdvAtts = Array.isArray(adv.attachments) ? adv.attachments : [];
                    const atts = rawAdvAtts
                      .map((attItem: any, attIdx: number) => {
                        if (typeof attItem === "string") {
                          return {
                            name: `Disbursement Proof #${attIdx + 1}`,
                            url: `/api/work-planner/attachments/${attItem}/preview`,
                            mime: "",
                          };
                        }
                        const id =
                          attItem?._id || attItem?.attachment_id || attItem?.file_id || attItem?.id;
                        const resolvedUrl =
                          typeof attItem?.url === "string"
                            ? attItem.url
                            : (attItem?.url && typeof attItem.url.url === "string")
                              ? attItem.url.url
                              : id
                                ? `/api/work-planner/attachments/${id}/preview`
                                : "";
                        const name =
                          attItem?.original_name ||
                          attItem?.filename ||
                          attItem?.name ||
                          `Disbursement Proof #${attIdx + 1}`;
                        const mime = attItem?.mime_type || attItem?.mime || "";
                        return { name, url: resolvedUrl, mime };
                      })
                      .filter((a) => Boolean(a.url));

                    return (
                      <tr
                        key={adv._id || adv.id || idx}
                        className="hover:bg-surface-muted/60 transition group"
                      >
                        <td className="border-r border-border/60 px-3 py-2 text-center text-muted font-mono font-medium bg-surface-muted/30 group-hover:bg-surface-muted">
                          {idx + 1}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-mono font-semibold text-foreground whitespace-nowrap">
                          {adv.advance_number}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground whitespace-nowrap">
                          {formatPlanDate(adv.request_date || adv.createdAt)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-semibold text-foreground whitespace-nowrap">
                          {exec}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-right font-medium text-foreground tabular-nums">
                          ₹{formatMoney(adv.amount)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-foreground tabular-nums">
                          {adv.status !== "pending" && adv.status !== "rejected" ? (
                            `₹${formatMoney(adv.approved_amount != null ? adv.approved_amount : adv.amount)}`
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          ₹{formatMoney(adv.disbursed_amount)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          ₹{formatMoney(adv.remaining_balance)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                          {adv.payment_method || "Bank Transfer"}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-mono text-muted text-[11px] whitespace-nowrap">
                          {adv.transaction_reference || "—"}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-center whitespace-nowrap">
                          {atts.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                const a0 = atts[0];
                                openPreview({
                                  name: a0.name || "Disbursement Proof",
                                  url: typeof a0.url === "string" ? a0.url : "",
                                  mime: a0.mime,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded bg-indigo-500/10 hover:bg-indigo-500/20 px-2 py-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 transition"
                            >
                              <Eye className="h-3 w-3" />
                              {atts.length} proof{atts.length > 1 ? "s" : ""}
                            </button>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 whitespace-nowrap">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${adv.status === "disbursed"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : adv.status === "settled"
                                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                  : adv.status === "approved"
                                    ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
                                    : adv.status === "rejected"
                                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              }`}
                          >
                            {adv.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-muted truncate max-w-[250px]">
                          {adv.purpose || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              /* Settlements Sheet */
              <table className="w-full border-collapse text-left text-xs font-sans">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/80 text-[11px] font-bold text-muted uppercase tracking-wider select-none sticky top-0 z-10 shadow-xs">
                    <th className="w-12 border-r border-border px-3 py-2 text-center bg-surface-muted">
                      #
                    </th>
                    <th className="border-r border-border px-3 py-2 w-36">Voucher #</th>
                    <th className="border-r border-border px-3 py-2 w-32">Date</th>
                    <th className="border-r border-border px-3 py-2 w-44">Sales Executive</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-center">Mode</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-right">Total Claimed (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-right">Adv Deducted (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-32 text-right">Direct Paid (₹)</th>
                    <th className="border-r border-border px-3 py-2 w-36">Payment Mode</th>
                    <th className="border-r border-border px-3 py-2 w-36 font-mono">Txn / Bank</th>
                    <th className="border-r border-border px-3 py-2 w-28 text-center">Claims Count</th>
                    <th className="px-3 py-2 min-w-[200px]">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredSettlements.map((set, idx) => {
                    const exec = salesUserLabel(set.sales_user);
                    return (
                      <tr
                        key={set._id || set.id || idx}
                        className="hover:bg-surface-muted/60 transition group"
                      >
                        <td className="border-r border-border/60 px-3 py-2 text-center text-muted font-mono font-medium bg-surface-muted/30 group-hover:bg-surface-muted">
                          {idx + 1}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-mono font-semibold text-foreground whitespace-nowrap">
                          {set.settlement_number}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground whitespace-nowrap">
                          {formatPlanDate(set.settlement_date)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-semibold text-foreground whitespace-nowrap">
                          {exec}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-center whitespace-nowrap">
                          <span className="rounded bg-surface-muted px-2 py-0.5 text-[10px] font-bold uppercase">
                            {set.settlement_mode}
                          </span>
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-foreground tabular-nums">
                          ₹{formatMoney(set.total_claim_amount)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-right font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
                          ₹{formatMoney(set.advance_deduction_amount)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          ₹{formatMoney(set.direct_payment_amount)}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-muted whitespace-nowrap">
                          {set.payment_method || "Bank Transfer"}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 font-mono text-muted text-[11px] whitespace-nowrap">
                          {set.transaction_reference || set.bank_name || "—"}
                        </td>
                        <td className="border-r border-border/60 px-3 py-2 text-center whitespace-nowrap">
                          <span className="rounded bg-teal-500/10 text-teal-600 dark:text-teal-400 px-2 py-0.5 text-[11px] font-bold">
                            {Array.isArray(set.claims) ? set.claims.length : 0} claims
                          </span>
                        </td>
                        <td className="px-3 py-2 text-muted truncate max-w-[250px]">
                          {set.settlement_notes || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Status Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-muted/50 px-5 py-3 text-xs">
            <div className="flex items-center gap-4 text-muted">
              <span className="flex items-center gap-1.5 font-semibold text-foreground">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                Sheet Active
              </span>
              <span>
                Total Records: <strong className="text-foreground">{summaryMetrics.totalCount}</strong>
              </span>
              <span>
                Total Volume:{" "}
                <strong className="text-foreground">₹{formatMoney(summaryMetrics.totalAmount)}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded bg-card border border-border px-2.5 py-1 text-[11px] font-bold text-muted">
                Active Tab: {activeTab.toUpperCase()}
              </span>
              <button
                type="button"
                disabled={downloadingCsv || summaryMetrics.totalCount === 0}
                onClick={exportCsv}
                className="inline-flex items-center gap-1 rounded bg-surface-muted border border-border px-3 py-1 text-xs font-semibold text-foreground hover:bg-card disabled:opacity-50 transition"
              >
                <Download className="h-3.5 w-3.5 text-muted" />
                Export CSV
              </button>
              <button
                type="button"
                disabled={downloadingExcel || summaryMetrics.totalCount === 0}
                onClick={exportExcel}
                className="inline-flex items-center gap-1 rounded bg-teal-600 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export Excel (.xlsx)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Attachment Preview Modal */}
      <FilePreviewModal
        doc={previewDoc}
        blobUrl={previewBlobUrl}
        loading={previewLoading}
        onClose={closePreview}
        onDownload={downloadFile}
        subtitle="Financial Attachment Preview"
      />
    </>
  );
}

export default DownloadExpensesModal;
