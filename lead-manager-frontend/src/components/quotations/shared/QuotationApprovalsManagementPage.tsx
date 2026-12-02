"use client";

import React, { useMemo, useState } from "react";
import {
  ShieldCheck,
  FileText,
  Clock,
  Search,
  RefreshCw,
  FileSpreadsheet,
  X,
} from "lucide-react";
import {
  useGetQuotationApprovalsManagementQuery,
  useListUsersQuery,
  type QuotationRecord,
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
import { QuotationApprovalsManageTable } from "./tables/QuotationApprovalsManageTable";
import {
  QuotationApprovalActionModal,
  type ApprovalActionKind,
} from "./modals/QuotationApprovalActionModal";
import type { QuotationManageScopeProp } from "./QuotationExpiryManagementPage";
import {
  downloadTableXlsx,
  type ExportTableColumn,
  type ExportTableRow,
} from "@/components/portal/shared/exportTableDownloads";

type Props = {
  portalHome?: string;
  scope?: QuotationManageScopeProp;
};

type ApprovalTabType = "draft" | "pending_approval";

export function QuotationApprovalsManagementPage({ portalHome = "/dashboard", scope }: Props) {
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

  const [activeTab, setActiveTab] = useState<ApprovalTabType>("pending_approval");
  const [search, setSearch] = useState("");
  const [selectedSignatory, setSelectedSignatory] = useState<string>("all");
  const [selectedPrimaryRep, setSelectedPrimaryRep] = useState<string>("all");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Action modal state
  const [actionTarget, setActionTarget] = useState<{
    quotation: QuotationRecord;
    action: ApprovalActionKind;
  } | null>(null);

  const { filterByTeam, withSelfInList } = useLeadManagerTeamScope();
  const canFilterUsers = isAdmin || isManagerOrCoord;

  const { data: usersData } = useListUsersQuery(undefined, { skip: !canFilterUsers });
  const rawUsers = Array.isArray(usersData)
    ? usersData
    : (usersData as { data?: Array<{ _id: string; name: string; department?: string; portals?: Array<{ portal_code?: string; access_roles?: string[] }> }> })?.data || [];

  const scopedUsers = useMemo(() => {
    let filtered = rawUsers.filter(isUserInLeadManagerPortal);
    if (filtered.length === 0) filtered = rawUsers;
    if (isAdmin) return filtered;
    const scoped = filterByTeam(filtered);
    const selfRow = user?._id ? rawUsers.find((u) => String(u._id) === String(user._id)) : undefined;
    return withSelfInList(scoped, selfRow);
  }, [rawUsers, isAdmin, filterByTeam, withSelfInList, user]);

  const { data, isLoading, isFetching, refetch } = useGetQuotationApprovalsManagementQuery({
    scope: effectiveQueryScope,
  });

  const allItems = data?.items || [];

  const categorized = useMemo(() => {
    const draft: QuotationRecord[] = [];
    const pending_approval: QuotationRecord[] = [];
    for (const item of allItems) {
      if (item.status === "draft") {
        draft.push(item);
      } else if (item.status === "pending_approval") {
        pending_approval.push(item);
      }
    }
    return { draft, pending_approval };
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

  const activeTabDataset =
    activeTab === "draft" ? categorized.draft : categorized.pending_approval;

  const filteredRecords = useMemo(() => {
    return activeTabDataset.filter((q) => {
      if (selectedSignatory !== "all") {
        const sig = getQuotationSignatory(q);
        if (selectedSignatory === "unassigned") {
          if (sig.id) return false;
        } else if (sig.id !== selectedSignatory) {
          return false;
        }
      }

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
          q.email,
          leadObj?.lead_no,
          signatory.name,
          primary.name,
        ]
          .filter(Boolean)
          .map((v) => String(v).toLowerCase());

        if (!haystacks.some((h) => h.includes(needle))) {
          return false;
        }
      }

      return true;
    });
  }, [activeTabDataset, selectedSignatory, selectedPrimaryRep, selectedDepartment, search]);

  const totalCount = filteredRecords.length;
  const paginatedRecords = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredRecords.slice(start, start + limit);
  }, [filteredRecords, page, limit]);

  const clearFilters = () => {
    setSearch("");
    setSelectedSignatory("all");
    setSelectedPrimaryRep("all");
    setSelectedDepartment("all");
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    selectedSignatory !== "all" ||
    selectedPrimaryRep !== "all" ||
    selectedDepartment !== "all";

  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);

  const handleExportExcel = () => {
    if (filteredRecords.length === 0) {
      toast.error("No quotation approval records to export");
      return;
    }

    const cols: ExportTableColumn[] = [
      { key: "ref_no", label: "Ref No" },
      { key: "quotation_no", label: "Quotation No" },
      { key: "lead_no", label: "Lead No" },
      { key: "customer_name", label: "Customer" },
      { key: "subject", label: "Subject" },
      { key: "signatory", label: "Signatory" },
      { key: "primary_assignee", label: "Primary Assignee" },
      { key: "department", label: "Department" },
      { key: "status", label: "Status" },
      { key: "valid_until", label: "Valid Until" },
      { key: "grand_total", label: "Grand Total (₹)" },
      { key: "created_by", label: "Created By" },
      { key: "created_at", label: "Created Date" },
    ];

    const rows: ExportTableRow[] = filteredRecords.map((q) => {
      const leadObj = typeof q.lead === "object" && q.lead !== null ? (q.lead as any) : null;
      const signatory = getQuotationSignatory(q);
      const primary = getQuotationPrimaryAssignee(q);
      const createdByName =
        typeof q.created_by === "object" && q.created_by !== null ? q.created_by.name || "—" : "—";

      return {
        ref_no: q.ref_no || "—",
        quotation_no: q.quotation_no || "—",
        lead_no: leadObj?.lead_no ? `#${leadObj.lead_no}` : "Direct",
        customer_name: q.customer_name || "—",
        subject: q.subject || "—",
        signatory: signatory.name,
        primary_assignee: primary.name,
        department: q.department || "—",
        status: q.status === "pending_approval" ? "PENDING APPROVAL" : "DRAFT",
        valid_until: q.valid_until ? formatLeadDate(q.valid_until) : "—",
        grand_total: formatCurrencyINR(q.grand_total || 0),
        created_by: createdByName,
        created_at: q.createdAt ? formatLeadDate(q.createdAt) : "—",
      };
    });

    downloadTableXlsx({
      filename: `quotation_approvals_${activeTab}_${todayYmd}.xlsx`,
      sheetName: activeTab === "draft" ? "Draft Quotations" : "Pending Approvals",
      title: `Quotation Approvals Management (${activeTab === "draft" ? "DRAFT" : "PENDING APPROVALS"} - ${todayYmd})`,
      columns: cols,
      rows,
    });
    toast.success("Quotation approvals Excel export downloaded!");
  };

  return (
    <div className="space-y-5 pb-20">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Quotation Approvals Management
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Manage quotation drafts and signatory approval queues scoped by{" "}
            <strong className="text-foreground">Signatory</strong>.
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
                    setSelectedSignatory("all");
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
                  setSelectedSignatory("all");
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
                  setSelectedSignatory("all");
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

      {/* 2 Approval Tabs with Live Badges */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab("draft");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "draft"
              ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <FileText className={`h-3.5 w-3.5 ${activeTab === "draft" ? "text-indigo-100" : "text-indigo-500"}`} />
          <span>Draft</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "draft"
                ? "bg-white/20 text-white"
                : "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
            }`}
          >
            {categorized.draft.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("pending_approval");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            activeTab === "pending_approval"
              ? "bg-amber-600 text-white shadow-sm shadow-amber-600/20"
              : "bg-card text-muted-foreground border border-border hover:bg-surface-muted hover:text-foreground"
          }`}
        >
          <Clock className={`h-3.5 w-3.5 ${activeTab === "pending_approval" ? "text-amber-100" : "text-amber-500"}`} />
          <span>Pending Approvals</span>
          <span
            className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
              activeTab === "pending_approval"
                ? "bg-white/20 text-white"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
            }`}
          >
            {categorized.pending_approval.length}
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
              placeholder="Search by Quote #, Ref #, Lead #, Customer, Signatory..."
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
            {canFilterUsers && effectiveQueryScope !== "mine" && (
              <select
                value={selectedSignatory}
                onChange={(e) => {
                  setSelectedSignatory(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer max-w-[190px] truncate"
                title="Filter by Signatory"
              >
                <option value="all">Signatory: All</option>
                <option value="unassigned">Signatory: Unassigned</option>
                {scopedUsers.map((u) => (
                  <option key={u._id} value={u._id}>
                    Signatory: {u.name}
                  </option>
                ))}
              </select>
            )}

            {canFilterUsers && (
              <select
                value={selectedPrimaryRep}
                onChange={(e) => {
                  setSelectedPrimaryRep(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer max-w-[190px] truncate"
                title="Filter by Primary Assignee"
              >
                <option value="all">Primary Rep: All</option>
                <option value="unassigned">Primary Rep: Unassigned</option>
                {scopedUsers.map((u) => (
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

      {/* Approvals Management Table */}
      <QuotationApprovalsManageTable
        records={paginatedRecords}
        activeTab={activeTab}
        currentUser={user}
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
        onSubmitForApproval={(q) => setActionTarget({ quotation: q, action: "submit" })}
        onApprove={(q) => setActionTarget({ quotation: q, action: "approve" })}
        onReject={(q) => setActionTarget({ quotation: q, action: "reject" })}
      />

      {/* Approval Action Modal (Submit / Approve / Reject) */}
      {actionTarget && (
        <QuotationApprovalActionModal
          open={Boolean(actionTarget)}
          action={actionTarget.action}
          quotation={actionTarget.quotation}
          onClose={() => setActionTarget(null)}
          onSuccess={() => {
            setActionTarget(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
