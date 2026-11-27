"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Users,
  Building2,
  Layers,
  X,
  SlidersHorizontal,
  Plus,
} from "lucide-react";
import {
  useGetLeadFollowUpCalendarQuery,
  useListUsersQuery,
  type LeadFollowUpRecord,
  type LeadFollowUpType,
  type LeadFollowUpStatus,
} from "@/store/api";
import { useAppSelector } from "@/store/hooks";
import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";
import { useLeadManagerTeamScope } from "@/hooks/useLeadManagerTeamScope";
import { toast } from "@/lib/toast";
import {
  toLocalYmd,
  formatLeadDate,
  formatCurrencyINR,
  getFollowUpSalesRepName,
  getFollowUpRoleBreakdown,
  getFollowUpAssigneesDetails,
  isUserInLeadManagerPortal,
  getLeadManagerPortalRole,
} from "../leadUtils";
import { FollowUpsManageTable } from "./tables/FollowUpsManageTable";
import { CompleteFollowUpModal } from "./modals/CompleteFollowUpModal";
import { AddFollowUpCommentModal } from "./modals/AddFollowUpCommentModal";
import {
  downloadTableXlsx,
  type ExportTableColumn,
  type ExportTableRow,
} from "@/components/portal/shared/exportTableDownloads";

export type FollowUpsManageScope =
  | "organisation"
  | "global"
  | "manager"
  | "coordinator"
  | "team"
  | "my";

type Props = {
  portalHome?: string;
  scope?: FollowUpsManageScope;
};

type TabType = "all" | "today" | "overdue" | "completed" | "upcoming";

export function FollowUpsManagementPage({ portalHome = "/dashboard", scope }: Props) {
  const authUser = useAppSelector((state) => state.auth.user);
  const {
    isAdmin: isRoleAdmin,
    isManager: isRoleManager,
    isCoordinator: isRoleCoord,
    isExecutive: isRoleExec,
    user,
  } = useLeadManagerRole();

  // Resolved Scope Tier:
  // Admin -> organization
  // Manager / Coordinator -> team
  // Executive -> my
  const resolvedScope = useMemo(() => {
    if (scope === "organisation" || scope === "global") return "organization";
    if (scope === "team" || scope === "manager" || scope === "coordinator") return "team";
    if (scope === "my") return "mine";
    if (isRoleAdmin) return "organization";
    if (isRoleManager || isRoleCoord) return "team";
    return "mine";
  }, [scope, isRoleAdmin, isRoleManager, isRoleCoord]);

  const isAdmin = resolvedScope === "organization";
  const isManagerOrCoord = resolvedScope === "team";
  const isExecutive = resolvedScope === "mine";

  // Optional manual sub-scope filter for privileged roles
  const [activeScopeFilter, setActiveScopeFilter] = useState<"organization" | "team" | "mine">(() => {
    if (isAdmin) return "organization";
    if (isManagerOrCoord) return "team";
    return "mine";
  });

  const effectiveQueryScope = isExecutive ? "mine" : activeScopeFilter;

  // Active Tab state
  const [activeTab, setActiveTab] = useState<TabType>("all");

  // Filters state
  const [search, setSearch] = useState("");
  const [channelType, setChannelType] = useState<string>("all");
  const [selectedPrimaryRep, setSelectedPrimaryRep] = useState<string>("all");
  const [selectedSecondaryRep, setSelectedSecondaryRep] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);

  // Pagination state
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Modal states
  const [completeTarget, setCompleteTarget] = useState<LeadFollowUpRecord | null>(null);
  const [commentTarget, setCommentTarget] = useState<LeadFollowUpRecord | null>(null);

  // Team scope & Assignable users query
  const { filterByTeam, withSelfInList } = useLeadManagerTeamScope();
  const canFilterReps = isAdmin || isManagerOrCoord;

  const { data: usersData } = useListUsersQuery(undefined, { skip: !canFilterReps });
  const rawUsers = Array.isArray(usersData)
    ? usersData
    : (usersData as { data?: Array<{ _id: string; name: string; department?: string; portals?: Array<{ portal_code?: string; access_roles?: string[] }> }> })?.data || [];

  const assignableUsers = useMemo(() => {
    let filtered = rawUsers.filter(isUserInLeadManagerPortal);
    if (filtered.length === 0) filtered = rawUsers;
    if (isAdmin) return filtered;
    const scoped = filterByTeam(filtered);
    const selfRow = user?._id ? rawUsers.find((u) => String(u._id) === String(user._id)) : undefined;
    return withSelfInList(scoped, selfRow);
  }, [rawUsers, isAdmin, filterByTeam, withSelfInList, user]);

  // Fetch follow-ups using the calendar endpoint scoped appropriately (leads only, excluding quotations)
  const {
    data: allFollowUpsData = [],
    isLoading,
    isFetching,
    refetch,
  } = useGetLeadFollowUpCalendarQuery({
    scope: effectiveQueryScope,
    entity_type: "lead",
  });

  // Today local YYYY-MM-DD
  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);

  // Categorize follow-ups by the 5 tabs (strictly lead follow-ups)
  const categorized = useMemo(() => {
    // Filter out any quotation-related follow-ups to ensure strictly lead follow-ups
    const leadFollowUps = allFollowUpsData.filter((fu) => !fu.quotation && fu.lead);
    const all = leadFollowUps;
    const today: LeadFollowUpRecord[] = [];
    const overdue: LeadFollowUpRecord[] = [];
    const completed: LeadFollowUpRecord[] = [];
    const upcoming: LeadFollowUpRecord[] = [];

    for (const item of leadFollowUps) {
      const itemYmd = item.follow_up_date ? toLocalYmd(item.follow_up_date) : "";
      const isCompleted = item.status === "completed";
      const isCancelled = item.status === "cancelled";

      if (isCompleted) {
        completed.push(item);
        continue;
      }

      if (isCancelled) continue;

      if (itemYmd === todayYmd) {
        today.push(item);
      } else if (itemYmd < todayYmd) {
        overdue.push(item);
      } else if (itemYmd > todayYmd) {
        upcoming.push(item);
      }
    }

    return { all, today, overdue, completed, upcoming };
  }, [allFollowUpsData, todayYmd]);

  // Select dataset based on active tab
  const activeTabDataset = useMemo(() => {
    switch (activeTab) {
      case "today":
        return categorized.today;
      case "overdue":
        return categorized.overdue;
      case "completed":
        return categorized.completed;
      case "upcoming":
        return categorized.upcoming;
      case "all":
      default:
        return categorized.all;
    }
  }, [activeTab, categorized]);

  // Apply search, channel, primary assignee, secondary assignee, and status filters
  const filteredRecords = useMemo(() => {
    return activeTabDataset.filter((fu) => {
      // 1. Channel Filter
      if (channelType !== "all" && fu.type !== channelType) {
        return false;
      }

      // 2. Status Filter (active on "all" tab)
      if (activeTab === "all" && statusFilter !== "all") {
        if (statusFilter === "pending") {
          if (fu.status === "completed" || fu.status === "cancelled") return false;
        } else if (fu.status !== statusFilter) {
          return false;
        }
      }

      const { primaryAssigneeId, secondaryAssigneeIds } = getFollowUpRoleBreakdown(fu);

      // 3. Primary Assignee Filter
      if (selectedPrimaryRep !== "all") {
        if (selectedPrimaryRep === "unassigned") {
          if (primaryAssigneeId) return false;
        } else if (primaryAssigneeId !== selectedPrimaryRep) {
          return false;
        }
      }

      // 4. Secondary Assignee Filter
      if (selectedSecondaryRep !== "all") {
        if (selectedSecondaryRep === "none") {
          if (secondaryAssigneeIds.length > 0) return false;
        } else if (!secondaryAssigneeIds.includes(selectedSecondaryRep)) {
          return false;
        }
      }

      // 5. Search Text Filter
      if (search.trim()) {
        const q = search.toLowerCase();
        const leadObj = typeof fu.lead === "object" && fu.lead !== null ? (fu.lead as any) : null;

        const refNo = (leadObj?.lead_no || "").toLowerCase();
        const custName = (leadObj?.name || leadObj?.party_id?.legal_name || leadObj?.party_id?.party_name || "").toLowerCase();
        const compName = (leadObj?.company_name || leadObj?.party_id?.legal_name || "").toLowerCase();
        const phone = (leadObj?.phone || "").toLowerCase();
        const email = (leadObj?.email || "").toLowerCase();
        const notes = (fu.notes || "").toLowerCase();
        const outcome = (fu.outcome || "").toLowerCase();

        const match =
          refNo.includes(q) ||
          custName.includes(q) ||
          compName.includes(q) ||
          phone.includes(q) ||
          email.includes(q) ||
          notes.includes(q) ||
          outcome.includes(q);

        if (!match) return false;
      }

      return true;
    });
  }, [
    activeTabDataset,
    channelType,
    statusFilter,
    activeTab,
    selectedPrimaryRep,
    selectedSecondaryRep,
    search,
  ]);

  // Paginated slice
  const totalCount = filteredRecords.length;
  const paginatedRecords = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredRecords.slice(start, start + limit);
  }, [filteredRecords, page, limit]);

  const clearFilters = () => {
    setSearch("");
    setChannelType("all");
    setSelectedPrimaryRep("all");
    setSelectedSecondaryRep("all");
    setStatusFilter("all");
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    channelType !== "all" ||
    selectedPrimaryRep !== "all" ||
    selectedSecondaryRep !== "all" ||
    statusFilter !== "all";

  // Tab counters
  const tabCounts = {
    all: categorized.all.length,
    today: categorized.today.length,
    overdue: categorized.overdue.length,
    completed: categorized.completed.length,
    upcoming: categorized.upcoming.length,
  };

  // Export filtered follow-up records to Excel
  const handleExportExcel = () => {
    if (filteredRecords.length === 0) {
      toast.error("No follow-up records to export");
      return;
    }

    const cols: ExportTableColumn[] = [
      { key: "ref_no", label: "Ref No" },
      { key: "customer_name", label: "Customer / Organization" },
      { key: "company_name", label: "Company" },
      { key: "assignee_owner", label: "Assignee (Owner)" },
      { key: "created_by", label: "Created By" },
      { key: "requirements", label: "Requirements & Scope" },
      { key: "products_requirements", label: "Products Requirements" },
      { key: "last_remarks", label: "Last Remarks" },
      { key: "channel", label: "Channel" },
      { key: "status", label: "Status" },
      { key: "scheduled_date", label: "Scheduled Date" },
      { key: "scheduled_time", label: "Scheduled Time" },
      { key: "notes", label: "Notes / Context" },
      { key: "value", label: "Value (₹)" },
    ];

    const rows: ExportTableRow[] = filteredRecords.map((fu) => {
      const leadObj = typeof fu.lead === "object" && fu.lead !== null ? (fu.lead as any) : null;
      const ownerName = getFollowUpSalesRepName(fu);
      const createdByName =
        typeof leadObj?.created_by === "object" && leadObj?.created_by !== null
          ? leadObj.created_by.name || "—"
          : "—";
      const requirementText = [leadObj?.requirement_details, leadObj?.requirement, leadObj?.notes]
        .filter(Boolean)
        .join(" — ");
      const productsList = Array.isArray(leadObj?.products)
        ? leadObj.products.map((p: any) => `${p.product_name || "Product"}${p.quantity ? ` (${p.quantity})` : ""}`).join(", ")
        : "";
      const lastAction = leadObj?.last_action || (Array.isArray(fu.actions) && fu.actions.length > 0 ? fu.actions[fu.actions.length - 1] : null);
      const commercialValue = Number(leadObj?.estimated_value || 0);

      return {
        ref_no: leadObj?.lead_no ? `#${leadObj.lead_no}` : "—",
        customer_name: leadObj?.name || leadObj?.party_id?.party_name || "—",
        company_name: leadObj?.company_name || leadObj?.party_id?.legal_name || "—",
        assignee_owner: ownerName || "Unassigned",
        created_by: createdByName,
        requirements: requirementText || "—",
        products_requirements: productsList || "—",
        last_remarks: lastAction?.remarks || lastAction?.message || "—",
        channel: fu.type ? fu.type.toUpperCase() : "CALL",
        status: fu.status ? fu.status.toUpperCase() : "PENDING",
        scheduled_date: formatLeadDate(fu.follow_up_date),
        scheduled_time: fu.follow_up_time || "—",
        notes: fu.notes || "—",
        value: commercialValue > 0 ? formatCurrencyINR(commercialValue) : "—",
      };
    });

    downloadTableXlsx({
      filename: `follow_ups_${activeTab}_${todayYmd}.xlsx`,
      sheetName: `${activeTab.toUpperCase()} Follow-ups`,
      title: `Follow-ups Management Export (${activeTab.toUpperCase()} TAB - ${todayYmd})`,
      columns: cols,
      rows,
    });
    toast.success("Follow-ups Excel export downloaded successfully!");
  };

  return (
    <div className="space-y-5 pb-20">
      {/* Standalone Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400">
              <Clock className="h-4 w-4" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Follow-Up Management
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Operational tracking and execution of customer touchpoints across Leads &amp; Quotations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope Tier Switcher for privileged roles */}
          {(isAdmin || isManagerOrCoord) && (
            <div className="flex items-center rounded-xl border border-border bg-card p-1 shadow-2xs text-xs font-semibold">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveScopeFilter("organization");
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                    activeScopeFilter === "organization"
                      ? "bg-primary text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Organization
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveScopeFilter("team");
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                  activeScopeFilter === "team"
                    ? "bg-primary text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Team
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveScopeFilter("mine");
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                  activeScopeFilter === "mine"
                    ? "bg-primary text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                My Own
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground shadow-2xs hover:bg-surface-muted transition disabled:opacity-50 cursor-pointer"
            title="Refresh live data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin text-primary" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* The 5 Filter Tabs with Live Badges */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-2">
        {/* Tab 1: All Follow-ups */}
        <button
          type="button"
          onClick={() => {
            setActiveTab("all");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "all"
              ? "bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>All Follow-ups</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "all"
                ? "bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900"
                : "bg-surface-muted text-foreground"
            }`}
          >
            {tabCounts.all}
          </span>
        </button>

        {/* Tab 2: Today's Follow-ups */}
        <button
          type="button"
          onClick={() => {
            setActiveTab("today");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "today"
              ? "bg-teal-600 text-white shadow-sm shadow-teal-600/20"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <CalendarDays className="h-3.5 w-3.5 text-teal-400" />
          <span>Today&apos;s Follow-ups</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "today"
                ? "bg-white/20 text-white"
                : "bg-teal-500/10 text-teal-700 dark:text-teal-300"
            }`}
          >
            {tabCounts.today}
          </span>
        </button>

        {/* Tab 3: Overdue Follow-ups */}
        <button
          type="button"
          onClick={() => {
            setActiveTab("overdue");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "overdue"
              ? "bg-rose-600 text-white shadow-sm shadow-rose-600/20"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
          <span>Overdue Follow-ups</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "overdue"
                ? "bg-white/20 text-white"
                : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {tabCounts.overdue}
          </span>
        </button>

        {/* Tab 4: Completed Follow-ups */}
        <button
          type="button"
          onClick={() => {
            setActiveTab("completed");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "completed"
              ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>Completed</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "completed"
                ? "bg-white/20 text-white"
                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {tabCounts.completed}
          </span>
        </button>

        {/* Tab 5: Upcoming Follow-ups */}
        <button
          type="button"
          onClick={() => {
            setActiveTab("upcoming");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "upcoming"
              ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <Clock className="h-3.5 w-3.5 text-blue-400" />
          <span>Upcoming</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "upcoming"
                ? "bg-white/20 text-white"
                : "bg-blue-500/10 text-blue-700 dark:text-blue-300"
            }`}
          >
            {tabCounts.upcoming}
          </span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search bar */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Lead #, Customer, Company, Phone, Notes..."
              className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-xs font-medium text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Quick Select Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Channel Filter */}
            <select
              value={channelType}
              onChange={(e) => {
                setChannelType(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="all">All Channels</option>
              <option value="call">📞 Phone Call</option>
              <option value="meeting">👥 In-Person Meeting</option>
              <option value="whatsapp">💬 WhatsApp</option>
              <option value="email">✉️ Email</option>
              <option value="visit">📍 Field Visit</option>
              <option value="demo">🖥️ Product Demo</option>
              <option value="other">📝 Other</option>
            </select>

            {/* Primary Assignee Filter */}
            {canFilterReps && (
              <select
                value={selectedPrimaryRep}
                onChange={(e) => {
                  setSelectedPrimaryRep(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer max-w-[180px] truncate"
                title="Filter by Primary Assignee"
              >
                <option value="all">Primary: All Reps</option>
                <option value="unassigned">Primary: Unassigned</option>
                {assignableUsers.map((u) => (
                  <option key={u._id} value={u._id}>
                    Primary: {u.name}
                  </option>
                ))}
              </select>
            )}

            {/* Secondary Assignee Filter */}
            {canFilterReps && (
              <select
                value={selectedSecondaryRep}
                onChange={(e) => {
                  setSelectedSecondaryRep(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer max-w-[180px] truncate"
                title="Filter by Secondary Assignee"
              >
                <option value="all">Secondary: All</option>
                <option value="none">Secondary: None</option>
                {assignableUsers.map((u) => (
                  <option key={u._id} value={u._id}>
                    Secondary: {u.name}
                  </option>
                ))}
              </select>
            )}

            {/* Status Filter (when on "All" tab) */}
            {activeTab === "all" && (
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending Only</option>
                <option value="completed">Completed Only</option>
                <option value="rescheduled">Rescheduled</option>
                <option value="cancelled">Cancelled</option>
              </select>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Master Follow-ups Management Table */}
      <FollowUpsManageTable
        records={paginatedRecords}
        isLoading={isLoading}
        portalHome={portalHome}
        page={page}
        limit={limit}
        totalCount={totalCount}
        onPageChange={setPage}
        onLimitChange={(l) => {
          setLimit(l);
          setPage(1);
        }}
        onComplete={(fu) => setCompleteTarget(fu)}
        onAddComment={(fu) => setCommentTarget(fu)}
      />

      {/* Complete Follow-up Drawer Modal */}
      {completeTarget && (
        <CompleteFollowUpModal
          followUp={completeTarget}
          open={Boolean(completeTarget)}
          onClose={() => setCompleteTarget(null)}
          onSuccess={() => {
            setCompleteTarget(null);
            refetch();
          }}
        />
      )}

      {/* Add Follow-up Action Note Drawer Modal */}
      {commentTarget && (
        <AddFollowUpCommentModal
          followUp={commentTarget}
          open={Boolean(commentTarget)}
          onClose={() => setCommentTarget(null)}
          onSuccess={() => {
            setCommentTarget(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
