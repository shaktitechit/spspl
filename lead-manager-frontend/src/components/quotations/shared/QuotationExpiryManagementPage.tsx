"use client";

import React, { useMemo, useState } from "react";
import {
  Clock,
  AlertCircle,
  CalendarDays,
  Search,
  RefreshCw,
  FileSpreadsheet,
  X,
} from "lucide-react";
import {
  useGetQuotationExpiryManagementQuery,
  useListUsersQuery,
  type QuotationExpiryRecord,
  type QuotationManagementScope,
} from "@/store/api";
import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";
import { useLeadManagerTeamScope } from "@/hooks/useLeadManagerTeamScope";
import { toast } from "@/lib/toast";
import {
  toLocalYmd,
  formatLeadDate,
  isUserInLeadManagerPortal,
} from "@/components/leads/leadUtils";
import {
  formatCurrencyINR,
  getQuotationPrimaryAssignee,
  getQuotationSignatory,
} from "../quotationUtils";
import { QuotationExpiryManageTable } from "./tables/QuotationExpiryManageTable";
import {
  QuotationExpiryActionModal,
  type ExpiryActionKind,
} from "./modals/QuotationExpiryActionModal";
import { CustomerRejectQuotationModal } from "./modals/CustomerRejectQuotationModal";
import { ExtendQuotationValidityModal } from "./modals/ExtendQuotationValidityModal";
import {
  downloadTableXlsx,
  type ExportTableColumn,
  type ExportTableRow,
} from "@/components/portal/shared/exportTableDownloads";

export type QuotationManageScopeProp =
  | "organisation"
  | "global"
  | "manager"
  | "coordinator"
  | "team"
  | "my";

type Props = {
  portalHome?: string;
  scope?: QuotationManageScopeProp;
};

type ExpiryTabType = "today" | "overdue";

export function QuotationExpiryManagementPage({ portalHome = "/dashboard", scope }: Props) {
  const {
    isAdmin: isRoleAdmin,
    isManager: isRoleManager,
    isCoordinator: isRoleCoord,
    user,
  } = useLeadManagerRole();

  const resolvedScope = useMemo<QuotationManagementScope>(() => {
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

  const [activeScopeFilter, setActiveScopeFilter] = useState<QuotationManagementScope>(() => {
    if (isAdmin) return "organization";
    if (isManagerOrCoord) return "team";
    return "mine";
  });

  const effectiveQueryScope: QuotationManagementScope = isExecutive ? "mine" : activeScopeFilter;

  const [activeTab, setActiveTab] = useState<ExpiryTabType>("today");
  const [search, setSearch] = useState("");
  const [selectedPrimaryRep, setSelectedPrimaryRep] = useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Action modal states
  const [statusModalTarget, setStatusModalTarget] = useState<{
    quotation: QuotationExpiryRecord;
    action: ExpiryActionKind;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<QuotationExpiryRecord | null>(null);
  const [extendTarget, setExtendTarget] = useState<QuotationExpiryRecord | null>(null);

  // Team scope & assignable users for Primary Assignee filter dropdown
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

  const clientTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    } catch {
      return "Asia/Kolkata";
    }
  }, []);

  const { data, isLoading, isFetching, refetch } = useGetQuotationExpiryManagementQuery({
    scope: effectiveQueryScope,
    tz: clientTz,
  });

  const allItems = data?.items || [];

  const categorized = useMemo(() => {
    const today: QuotationExpiryRecord[] = [];
    const overdue: QuotationExpiryRecord[] = [];
    for (const item of allItems) {
      if (item.expiry_bucket === "today") {
        today.push(item);
      } else {
        overdue.push(item);
      }
    }
    return { today, overdue };
  }, [allItems]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of allItems) {
      if (item.department) {
        item.department
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean)
          .forEach((d) => set.add(d));
      }
    }
    return Array.from(set).sort();
  }, [allItems]);

  const activeTabDataset = activeTab === "today" ? categorized.today : categorized.overdue;

  const filteredRecords = useMemo(() => {
    return activeTabDataset.filter((q) => {
      if (selectedPrimaryRep !== "all") {
        const primary = getQuotationPrimaryAssignee(q);
        if (selectedPrimaryRep === "unassigned") {
          if (primary.id) return false;
        } else if (primary.id !== selectedPrimaryRep) {
          return false;
        }
      }

      if (selectedDepartment !== "all") {
        const deptStr = (q.department || "").toLowerCase();
        if (!deptStr.includes(selectedDepartment.toLowerCase())) {
          return false;
        }
      }

      if (search.trim()) {
        const needle = search.toLowerCase().trim();
        const leadObj = typeof q.lead === "object" && q.lead !== null ? (q.lead as any) : null;
        const primary = getQuotationPrimaryAssignee(q);
        const signatory = getQuotationSignatory(q);

        const haystacks = [
          q.quotation_no,
          q.ref_no,
          q.customer_name,
          q.subject,
          q.phone,
          q.cell,
          q.email,
          leadObj?.lead_no,
          primary.name,
          signatory.name,
        ]
          .filter(Boolean)
          .map((v) => String(v).toLowerCase());

        if (!haystacks.some((h) => h.includes(needle))) {
          return false;
        }
      }

      return true;
    });
  }, [activeTabDataset, selectedPrimaryRep, selectedDepartment, search]);

  const totalCount = filteredRecords.length;
  const paginatedRecords = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredRecords.slice(start, start + limit);
  }, [filteredRecords, page, limit]);

  const clearFilters = () => {
    setSearch("");
    setSelectedPrimaryRep("all");
    setSelectedDepartment("all");
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) || selectedPrimaryRep !== "all" || selectedDepartment !== "all";

  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);

  const handleExportExcel = () => {
    if (filteredRecords.length === 0) {
      toast.error("No quotation expiry records to export");
      return;
    }

    const cols: ExportTableColumn[] = [
      { key: "ref_no", label: "Ref No" },
      { key: "quotation_no", label: "Quotation No" },
      { key: "lead_no", label: "Lead No" },
      { key: "customer_name", label: "Customer" },
      { key: "subject", label: "Subject" },
      { key: "primary_assignee", label: "Primary Assignee" },
      { key: "signatory", label: "Signatory" },
      { key: "department", label: "Department" },
      { key: "expiry_state", label: "Expiry State" },
      { key: "status", label: "Status" },
      { key: "valid_until", label: "Valid Until" },
      { key: "grand_total", label: "Grand Total (₹)" },
      { key: "created_by", label: "Created By" },
    ];

    const rows: ExportTableRow[] = filteredRecords.map((q) => {
      const leadObj = typeof q.lead === "object" && q.lead !== null ? (q.lead as any) : null;
      const primary = getQuotationPrimaryAssignee(q);
      const signatory = getQuotationSignatory(q);
      const createdByName =
        typeof q.created_by === "object" && q.created_by !== null ? q.created_by.name || "—" : "—";

      return {
        ref_no: q.ref_no || "—",
        quotation_no: q.quotation_no || "—",
        lead_no: leadObj?.lead_no ? `#${leadObj.lead_no}` : "Direct",
        customer_name: q.customer_name || "—",
        subject: q.subject || "—",
        primary_assignee: primary.name,
        signatory: signatory.name,
        department: q.department || "—",
        expiry_state:
          q.expiry_bucket === "overdue"
            ? q.days_overdue
              ? `Overdue (${q.days_overdue}d)`
              : "Overdue"
            : "Expiring Today",
        status: (q.status || "").toUpperCase(),
        valid_until: q.valid_until ? formatLeadDate(q.valid_until) : "—",
        grand_total: formatCurrencyINR(q.grand_total || 0),
        created_by: createdByName,
      };
    });

    downloadTableXlsx({
      filename: `quotation_expiry_${activeTab}_${todayYmd}.xlsx`,
      sheetName: activeTab === "today" ? "Today Expiring" : "Overdue Expiries",
      title: `Quotation Expiry Management (${activeTab === "today" ? "TODAY EXPIRING" : "OVERDUE EXPIRIES"} - ${todayYmd})`,
      columns: cols,
      rows,
    });
    toast.success("Quotation expiry Excel export downloaded!");
  };

  return (
    <div className="space-y-5 pb-20">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Quotation Expiry Management
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Track and action expiring &amp; overdue quotations scoped by{" "}
            <strong className="text-foreground">Primary Assignee</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope Tier Switcher */}
          {(isAdmin || isManagerOrCoord) && (
            <div className="flex items-center rounded-xl border border-border bg-card p-1 shadow-2xs text-xs font-semibold">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveScopeFilter("organization");
                    setSelectedPrimaryRep("all");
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
                  setSelectedPrimaryRep("all");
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
                  setSelectedPrimaryRep("all");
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

      {/* 2 Expiry Tabs with Live Badges */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab("today");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "today"
              ? "bg-amber-600 text-white shadow-sm shadow-amber-600/20"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <CalendarDays className={`h-3.5 w-3.5 ${activeTab === "today" ? "text-amber-100" : "text-amber-500"}`} />
          <span>Today Expiring</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "today"
                ? "bg-white/20 text-white"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
            }`}
          >
            {categorized.today.length}
          </span>
        </button>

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
          <AlertCircle className={`h-3.5 w-3.5 ${activeTab === "overdue" ? "text-rose-100" : "text-rose-500"}`} />
          <span>Overdue Expiries</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "overdue"
                ? "bg-white/20 text-white"
                : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {categorized.overdue.length}
          </span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Quote #, Ref #, Lead #, Customer, Subject..."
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

          <div className="flex flex-wrap items-center gap-2">
            {canFilterReps && effectiveQueryScope !== "mine" && (
              <select
                value={selectedPrimaryRep}
                onChange={(e) => {
                  setSelectedPrimaryRep(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer max-w-[200px] truncate"
                title="Filter by Primary Assignee"
              >
                <option value="all">Primary Assignee: All</option>
                <option value="unassigned">Primary Assignee: Unassigned</option>
                {assignableUsers.map((u) => (
                  <option key={u._id} value={u._id}>
                    Primary: {u.name}
                  </option>
                ))}
              </select>
            )}

            {departmentOptions.length > 0 && (
              <select
                value={selectedDepartment}
                onChange={(e) => {
                  setSelectedDepartment(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer"
              >
                <option value="all">All Departments</option>
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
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

      {/* Expiry Management Table */}
      <QuotationExpiryManageTable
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
        onAccept={(q) => setStatusModalTarget({ quotation: q, action: "accepted" })}
        onReject={(q) => setRejectTarget(q)}
        onHold={(q) => setStatusModalTarget({ quotation: q, action: "on_hold" })}
        onExtend={(q) => setExtendTarget(q)}
      />

      {/* Mark Accepted / Mark On Hold Modal */}
      {statusModalTarget && (
        <QuotationExpiryActionModal
          open={Boolean(statusModalTarget)}
          action={statusModalTarget.action}
          quotation={statusModalTarget.quotation}
          onClose={() => setStatusModalTarget(null)}
          onSuccess={() => {
            setStatusModalTarget(null);
            refetch();
          }}
        />
      )}

      {/* Mark Rejected Modal */}
      {rejectTarget && (
        <CustomerRejectQuotationModal
          open={Boolean(rejectTarget)}
          quotation={rejectTarget}
          onClose={() => setRejectTarget(null)}
          onSuccess={() => {
            setRejectTarget(null);
            refetch();
          }}
        />
      )}

      {/* Extend Expiry Modal */}
      {extendTarget && (
        <ExtendQuotationValidityModal
          open={Boolean(extendTarget)}
          quotation={extendTarget}
          onClose={() => setExtendTarget(null)}
          onSuccess={() => {
            setExtendTarget(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
