"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  CheckCircle2,
  FileText,
  Trophy,
  XCircle,
  Package,
  Calendar,
  ArrowUpRight,
  Phone,
  Mail,
  MessageSquare,
  MapPin,
  Tv,
  HelpCircle,
  Clock,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Banknote,
  type LucideIcon,
} from "lucide-react";

import {
  useGetLeadDashboardStatsQuery,
  useGetLeadFollowUpCalendarQuery,
  useGetUrgentFollowUpsSummaryQuery,
  useListLeadsQuery,
  type LeadDepartmentBreakdown,
  type LeadFollowUpRecord,
  type LeadFollowUpType,
  type LeadReportQueryParams,
} from "@/store/api";
import { DepartmentBarChart } from "@/components/dashboard/DepartmentPieChart";
import { LeadTrendsLineChart } from "@/components/dashboard/LeadTrendsLineChart";
import { CommercialsQuotationsList } from "@/components/dashboard/CommercialsQuotationsList";
import PeriodHeadingCaption from "@/components/portal/shared/dashboard/PeriodHeadingCaption";
import {
  dashboardPeriodToStatsQuery,
  type DashboardPeriodQuery,
} from "@/components/portal/shared/dashboard/periodFilterUtils";
import {
  formatLeadDate,
  formatLeadDateTime,
  formatCurrencyINR,
  FOLLOWUP_TYPE_CONFIG,
  LEAD_STATUS_CONFIG,
  canViewLeadPricing,
  getFollowUpSalesRepName,
  toLocalYmd,
  getFollowUpRoleBreakdown,
} from "./leadUtils";
import { canViewQuotations } from "@/components/quotations/quotationUtils";
import { useAppSelector } from "@/store/hooks";

type LeadManagerStatsWidgetsProps = {
  portalHome: "/sales" | "/admin" | "/super_admin" | string;
  assigned_to?: string;
  isExecutive?: boolean;
  isTeamScope?: boolean;
  reportQueryParams?: LeadReportQueryParams;
} & DashboardPeriodQuery;

type StatCard = {
  key: string;
  label: string;
  value: number | string;
  subValue?: string;
  href: string;
  accent: string;
  iconWrap: string;
  iconTone: string;
  Icon: LucideIcon;
};

function FollowUpTypeIcon({ type }: { type: LeadFollowUpType }) {
  switch (type) {
    case "call":
      return <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />;
    case "meeting":
      return <Users className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />;
    case "email":
      return <Mail className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />;
    case "whatsapp":
      return <MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
    case "visit":
      return <MapPin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    case "demo":
      return <Tv className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />;
    default:
      return <HelpCircle className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />;
  }
}

export default function LeadManagerStatsWidgets({
  portalHome,
  assigned_to,
  isExecutive = false,
  isTeamScope = false,
  reportQueryParams,
  dateFilter,
  customDateFrom,
  customDateTo,
  selectedYears,
  selectedMonths,
}: LeadManagerStatsWidgetsProps) {
  const [showFollowUpsTable, setShowFollowUpsTable] = useState(true);
  const authUser = useAppSelector((state) => state.auth.user);
  const showPricing = canViewLeadPricing(authUser, portalHome);
  const showQuotationsModule = canViewQuotations(authUser);

  const currentUserId = authUser?._id ? String(authUser._id) : undefined;
  const effectiveAssignedTo =
    reportQueryParams?.assigned_to ||
    assigned_to ||
    (isExecutive && currentUserId ? currentUserId : undefined);

  const hasPeriod =
    dateFilter != null || selectedYears != null || selectedMonths != null;
  const basePeriodQuery = useMemo(
    () =>
      dashboardPeriodToStatsQuery({
        dateFilter,
        customDateFrom,
        customDateTo,
        selectedYears,
        selectedMonths,
      }),
    [dateFilter, customDateFrom, customDateTo, selectedYears, selectedMonths]
  );

  const statsQuery = useMemo(() => {
    return {
      ...basePeriodQuery,
      ...(reportQueryParams || {}),
      ...(effectiveAssignedTo ? { assigned_to: effectiveAssignedTo } : {}),
    };
  }, [basePeriodQuery, reportQueryParams, effectiveAssignedTo]);

  const { data, isFetching } = useGetLeadDashboardStatsQuery(statsQuery);
  const { data: leadsListData, isFetching: isLeadsListFetching } = useListLeadsQuery(
    {
      limit: 1000,
      ...(effectiveAssignedTo ? { assigned_to: effectiveAssignedTo } : {}),
      ...(basePeriodQuery.from_date || reportQueryParams?.startDate
        ? { from_date: basePeriodQuery.from_date || reportQueryParams?.startDate }
        : {}),
      ...(basePeriodQuery.to_date || reportQueryParams?.endDate
        ? { to_date: basePeriodQuery.to_date || reportQueryParams?.endDate }
        : {}),
    },
    {
      skip: Boolean(data?.department_breakdown?.length),
    }
  );

  const { departmentBreakdown, sharedDepartmentLeads } = useMemo<{
    departmentBreakdown: LeadDepartmentBreakdown[];
    sharedDepartmentLeads: number;
  }>(() => {
    if (Array.isArray(data?.department_breakdown) && data.department_breakdown.length > 0) {
      return {
        departmentBreakdown: data.department_breakdown,
        sharedDepartmentLeads: data.shared_department_leads ?? 0,
      };
    }
    const items = leadsListData?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return { departmentBreakdown: [], sharedDepartmentLeads: 0 };
    }
    let shared = 0;
    const map = new Map<string, { department: string; count: number; value: number; won_count: number }>();
    for (const lead of items) {
      const deptCandidates: string[] =
        Array.isArray(lead.departments) && lead.departments.length > 0
          ? lead.departments.map((d: string) => String(d || "").trim()).filter(Boolean)
          : lead.department && String(lead.department).trim()
          ? [String(lead.department).trim()]
          : lead.assigned_to && typeof lead.assigned_to === "object" && lead.assigned_to.department
          ? [String(lead.assigned_to.department).trim()]
          : ["Unassigned"];

      const uniqueDepts = Array.from(new Set<string>(deptCandidates.length ? deptCandidates : ["Unassigned"]));
      if (uniqueDepts.length > 1) {
        shared += 1;
      }
      for (const dept of uniqueDepts) {
        const existing = map.get(dept) || { department: dept, count: 0, value: 0, won_count: 0 };
        existing.count += 1;
        existing.value += Number(lead.estimated_value) || 0;
        if (lead.status === "won" || lead.status === "converted") {
          existing.won_count += 1;
        }
        map.set(dept, existing);
      }
    }
    const grouped = Array.from(map.values()).filter((d) => d.count > 0);
    const total = data?.totalLeads ?? items.length;
    return {
      departmentBreakdown: grouped
        .sort((a, b) => b.count - a.count)
        .map((d) => ({
          ...d,
          percentage: total > 0 ? Math.round((d.count / total) * 1000) / 10 : 0,
        })),
      sharedDepartmentLeads: shared,
    };
  }, [data?.department_breakdown, data?.shared_department_leads, data?.totalLeads, leadsListData?.items]);

  const todayYmd = useMemo(() => {
    return toLocalYmd(new Date());
  }, []);

  // Fetch today's follow-up schedule (strictly personal scope for all users)
  const { data: followUpsData = [], isFetching: isFollowUpsFetching } =
    useGetLeadFollowUpCalendarQuery({
      from_date: todayYmd,
      to_date: todayYmd,
      scope: "mine",
    });

  const { data: urgentSummary } =
    useGetUrgentFollowUpsSummaryQuery({ scope: "mine" });

  const followUps = useMemo(() => {
    if (!Array.isArray(followUpsData)) return [];
    return followUpsData.filter((fu) => {
      const d = fu.follow_up_date ? toLocalYmd(fu.follow_up_date) : "";
      if (d !== todayYmd) return false;
      if (!currentUserId) return true;
      const { primaryAssigneeId } = getFollowUpRoleBreakdown(fu);
      if (primaryAssigneeId) {
        return primaryAssigneeId === currentUserId;
      }
      const createdById = fu.created_by
        ? typeof fu.created_by === "object"
          ? String((fu.created_by as any)._id)
          : String(fu.created_by)
        : null;
      return createdById === currentUserId;
    });
  }, [followUpsData, currentUserId, todayYmd]);

  const myTodayCount = useMemo(() => {
    if (followUps.length > 0) return followUps.length;
    if (urgentSummary?.due_today && Array.isArray(urgentSummary.due_today)) {
      return urgentSummary.due_today.filter((fu) => {
        const { primaryAssigneeId } = getFollowUpRoleBreakdown(fu);
        if (primaryAssigneeId) return primaryAssigneeId === currentUserId;
        const createdById = fu.created_by
          ? typeof fu.created_by === "object"
            ? String((fu.created_by as any)._id)
            : String(fu.created_by)
          : null;
        return createdById === currentUserId;
      }).length;
    }
    return 0;
  }, [followUps.length, urgentSummary?.due_today, currentUserId]);

  const myOverdueCount = useMemo(() => {
    if (!urgentSummary) return 0;
    const overdueList = Array.isArray(urgentSummary.overdue) ? urgentSummary.overdue : [];
    if (!currentUserId) return urgentSummary.overdue_count ?? overdueList.length;
    return overdueList.filter((fu) => {
      const { primaryAssigneeId } = getFollowUpRoleBreakdown(fu);
      if (primaryAssigneeId) {
        return primaryAssigneeId === currentUserId;
      }
      const createdById = fu.created_by
        ? typeof fu.created_by === "object"
          ? String((fu.created_by as any)._id)
          : String(fu.created_by)
        : null;
      return createdById === currentUserId;
    }).length;
  }, [urgentSummary, currentUserId]);

  const cards: StatCard[] = [
    {
      key: "total",
      label: dateFilter === "today" ? "Today's Inquiries" : "Total Inquiries",
      value: data?.totalLeads ?? 0,
      href: `${portalHome}/leads`,
      accent: "bg-sky-500",
      iconWrap: "bg-sky-50 dark:bg-sky-950/30",
      iconTone: "text-sky-600 dark:text-sky-400",
      Icon: Users,
    },
    {
      key: "in_progress",
      label: "In Progress Leads",
      value:
        (data?.newLeads ?? 0) +
        (data?.assignedLeads ?? 0) +
        (data?.followUpLeads ?? 0) +
        (data?.quotationLeads ?? 0),
      subValue: `${data?.newLeads ?? 0} new · ${data?.assignedLeads ?? 0} assigned · ${data?.followUpLeads ?? 0} follow-up · ${data?.quotationLeads ?? 0} quote`,
      href: `${portalHome}/leads`,
      accent: "bg-amber-500",
      iconWrap: "bg-amber-50 dark:bg-amber-950/30",
      iconTone: "text-amber-600 dark:text-amber-400",
      Icon: Clock,
    },
    {
      key: "won_converted",
      label: "Won & Converted Leads",
      value: (data?.wonLeads ?? 0) + (data?.convertedLeads ?? 0),
      subValue: `${data?.wonLeads ?? 0} won · ${data?.convertedLeads ?? 0} converted`,
      href: `${portalHome}/leads?status=won`,
      accent: "bg-emerald-500",
      iconWrap: "bg-emerald-50 dark:bg-emerald-950/30",
      iconTone: "text-emerald-600 dark:text-emerald-400",
      Icon: Trophy,
    },
    {
      key: "lost",
      label: "Lost Inquiries",
      value: data?.lostLeads ?? 0,
      href: `${portalHome}/leads?status=lost`,
      accent: "bg-rose-500",
      iconWrap: "bg-rose-50 dark:bg-rose-950/30",
      iconTone: "text-rose-600 dark:text-rose-400",
      Icon: XCircle,
    },
    {
      key: "pipeline_qty",
      label: "Pipeline Qty",
      value: (data?.totalPipelineQuantity ?? 0).toLocaleString(),
      subValue: "units / items",
      href: `${portalHome}/leads/reports`,
      accent: "bg-violet-500",
      iconWrap: "bg-violet-50 dark:bg-violet-950/30",
      iconTone: "text-violet-600 dark:text-violet-400",
      Icon: Package,
    },
    ...(showPricing
      ? [
          {
            key: "pipeline_value",
            label: "Pipeline Value",
            value: formatCurrencyINR(data?.totalPipelineValue),
            href: `${portalHome}/leads/reports`,
            accent: "bg-indigo-500",
            iconWrap: "bg-indigo-50 dark:bg-indigo-950/30",
            iconTone: "text-indigo-600 dark:text-indigo-400",
            Icon: Banknote,
          } satisfies StatCard,
          {
            key: "won_value",
            label: "Won Value",
            value: formatCurrencyINR(data?.totalWonValue),
            href: `${portalHome}/leads?status=won`,
            accent: "bg-emerald-600",
            iconWrap: "bg-emerald-50 dark:bg-emerald-950/30",
            iconTone: "text-emerald-600 dark:text-emerald-400",
            Icon: Banknote,
          } satisfies StatCard,
        ]
      : []),
    {
      key: "followups",
      label: "My Today's Follow-ups",
      value: myTodayCount,
      subValue: myOverdueCount > 0 ? `${myOverdueCount} overdue` : "0 overdue",
      href: `${portalHome}/leads/follow-ups`,
      accent: myOverdueCount > 0 ? "bg-rose-500" : "bg-teal-500",
      iconWrap: myOverdueCount > 0 ? "bg-rose-50 dark:bg-rose-950/30" : "bg-teal-50 dark:bg-teal-950/30",
      iconTone: myOverdueCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-teal-600 dark:text-teal-400",
      Icon: Calendar,
    },
  ];

  return (
    <div className="space-y-2.5 font-sans w-full">
      {/* Header and Filter Info */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isExecutive ? "My leads & follow-ups" : isTeamScope ? "Team pipeline KPIs" : "Leads & inquiries"}
          </h3>
          {hasPeriod ? (
            <PeriodHeadingCaption
              dateFilter={dateFilter}
              customDateFrom={customDateFrom}
              customDateTo={customDateTo}
              selectedYears={selectedYears ?? []}
              selectedMonths={selectedMonths}
            />
          ) : (
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Pipeline inquiries, follow-ups & conversion performance
            </p>
          )}
        </div>
        <Link
          href={`${portalHome}/leads`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
          Open Leads Manager
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Full-width KPI List (4 per row) */}
      <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4">
        {cards.map(
          ({
            key,
            label,
            value,
            subValue,
            href,
            accent,
            iconWrap,
            iconTone,
            Icon,
          }) => (
            <Link
              key={key}
              href={href}
              className="group relative flex items-center justify-between gap-2 bg-card px-3 py-2 border-b border-r border-border/60 transition-colors hover:bg-surface-muted/40"
            >
              <div
                className={`absolute inset-y-0 left-0 w-1 ${accent} opacity-70 transition-opacity group-hover:opacity-100`}
              />
              <div className="flex items-center gap-2 min-w-0 pl-1">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform group-hover:scale-105 ${iconWrap}`}
                >
                  <Icon className={`h-3.5 w-3.5 ${iconTone}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {label}
                  </p>
                  {subValue && (
                    <p
                      className={`text-[10px] font-medium truncate ${
                        key === "followups" && myOverdueCount > 0
                          ? "text-rose-600 dark:text-rose-400 font-semibold"
                          : "text-muted-foreground"
                      }`}
                    >
                      {subValue}
                    </p>
                  )}
                </div>
              </div>
              <span
                className={`text-base font-bold tracking-tight text-foreground shrink-0 tabular-nums ${
                  isFetching ? "opacity-40" : ""
                }`}
              >
                {value}
              </span>
            </Link>
          )
        )}
      </div>

      {/* Monthly Lead Trends Line Graph - Full Content Width */}
      <LeadTrendsLineChart
        assigned_to={effectiveAssignedTo}
        queryParams={reportQueryParams}
      />

      {/* Below Trends: Leads Linked by Department & Commercials & Quotations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className={showQuotationsModule ? "lg:col-span-5" : "lg:col-span-12"}>
          <DepartmentBarChart
            data={departmentBreakdown}
            totalLeads={data?.totalLeads ?? leadsListData?.total}
            sharedLeadsCount={sharedDepartmentLeads}
            isLoading={isFetching || isLeadsListFetching}
            showPricing={showPricing}
          />
        </div>

        {showQuotationsModule && (
          <div className="lg:col-span-7">
            <CommercialsQuotationsList
              portalHome={portalHome}
              queryParams={
                reportQueryParams || effectiveAssignedTo
                  ? {
                      ...(reportQueryParams || {}),
                      ...(effectiveAssignedTo ? { assigned_to: effectiveAssignedTo } : {}),
                    }
                  : undefined
              }
            />
          </div>
        )}
      </div>

      {/* Today's Follow-up Schedule Table */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex items-center justify-between border-b border-border/70 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-teal-500/20 bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-bold text-foreground">
                  My Today&apos;s Follow-up Schedule
                </h4>
                <span className="rounded-full border border-teal-500/20 bg-teal-500/5 px-2.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                  {myTodayCount} Scheduled
                </span>
                {myOverdueCount > 0 && (
                  <span className="rounded-full border border-rose-500/20 bg-rose-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                    {myOverdueCount} Overdue
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Actionable interactions scheduled for today where you are primary assignee ({new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={`${portalHome}/leads/follow-ups`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Full Agenda</span>
              <ArrowUpRight className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={() => setShowFollowUpsTable((prev) => !prev)}
              className="rounded-lg p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
              title={showFollowUpsTable ? "Collapse table" : "Expand table"}
            >
              {showFollowUpsTable ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {showFollowUpsTable && (
          <div className="mt-3 overflow-x-auto">
            {isFollowUpsFetching ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Loading today&apos;s follow-up schedule...
              </div>
            ) : followUps.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CheckCircle className="h-8 w-8 text-emerald-500/70 mb-2" />
                <p className="text-xs font-bold text-foreground">
                  No follow-ups scheduled for today.
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  All communications are up to date. You can schedule new follow-ups directly from any lead.
                </p>
                <Link
                  href={`${portalHome}/leads`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted/60 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-muted transition-colors shadow-2xs"
                >
                  View Active Leads
                </Link>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border/80 bg-surface-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5">Time / Type</th>
                    <th className="px-3.5 py-2.5">Lead / Quotation</th>
                    <th className="px-3.5 py-2.5">Phone / Email</th>
                    <th className="px-3.5 py-2.5">Sales rep</th>
                    <th className="px-3.5 py-2.5 min-w-[200px]">Agenda &amp; Objectives</th>
                    <th className="px-3.5 py-2.5 text-center w-28">Status</th>
                    <th className="px-3.5 py-2.5 text-right w-24">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {followUps.map((fu: LeadFollowUpRecord) => {
                    const leadObj =
                      typeof fu.lead === "object" && fu.lead !== null
                        ? fu.lead
                        : null;
                    const quoteObj =
                      typeof fu.quotation === "object" && fu.quotation !== null
                        ? fu.quotation
                        : null;
                    const isQuoteFollowUp = Boolean(quoteObj);
                    const leadId = leadObj?._id || (typeof fu.lead === "string" ? fu.lead : "");
                    const quoteId = quoteObj?._id || (typeof fu.quotation === "string" ? fu.quotation : "");
                    const leadNo = leadObj?.lead_no || "Lead";
                    const leadName = leadObj?.name || "—";
                    const companyName = leadObj?.company_name;
                    const quoteNo = quoteObj?.quotation_no || "Quote";
                    const customerName = quoteObj?.customer_name || quoteObj?.kind_attn || companyName;
                    const phone =
                      leadObj?.phone ||
                      (quoteObj as { phone?: string; cell?: string })?.phone ||
                      (quoteObj as { cell?: string })?.cell;
                    const email = leadObj?.email || (quoteObj as { email?: string })?.email;
                    const typeLabel =
                      FOLLOWUP_TYPE_CONFIG[fu.type]?.label || fu.type;

                    const isDone = fu.status === "completed";

                    return (
                      <tr
                        key={fu._id || fu.id}
                        className="hover:bg-surface-muted/40 transition-colors"
                      >
                        {/* Time & Type */}
                        <td className="px-3.5 py-2.5 font-medium">
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-surface-muted/60">
                              <FollowUpTypeIcon type={fu.type} />
                            </div>
                            <div>
                              <div className="font-semibold text-foreground text-xs">
                                {typeLabel}
                              </div>
                              <div className="text-[10px] text-muted-foreground flex items-center gap-1 font-mono">
                                <Clock className="h-2.5 w-2.5" />
                                {fu.follow_up_time || "Today"}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Lead / Quotation */}
                        <td className="px-3.5 py-2.5">
                          {isQuoteFollowUp && quoteId ? (
                            <Link
                              href={`${portalHome}/quotations/${quoteId}`}
                              className="font-bold text-foreground hover:text-primary transition-colors text-xs"
                            >
                              {customerName || "Customer"}
                              <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                Quote #{quoteNo}
                              </div>
                            </Link>
                          ) : leadId ? (
                            <Link
                              href={`${portalHome}/leads/${leadId}`}
                              className="font-bold text-foreground hover:text-primary transition-colors text-xs"
                            >
                              {leadName}
                              {companyName && (
                                <span className="font-normal text-muted-foreground ml-1">
                                  ({companyName})
                                </span>
                              )}
                              <div className="text-[10px] font-mono text-primary">
                                #{leadNo}
                              </div>
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>

                        {/* Phone / Email */}
                        <td className="px-3.5 py-2.5 space-y-0.5 text-[11px]">
                          {phone && (
                            <div className="flex items-center gap-1 text-foreground">
                              <Phone className="h-3 w-3 text-muted-foreground" />
                              <span className="font-mono">{phone}</span>
                            </div>
                          )}
                          {email && (
                            <div className="flex items-center gap-1 text-muted-foreground">
                              <Mail className="h-3 w-3 text-muted-foreground" />
                              <span className="truncate max-w-[140px]">{email}</span>
                            </div>
                          )}
                          {!phone && !email && <span className="text-muted-foreground">—</span>}
                        </td>

                        {/* Executive / Sales Rep (Owner) */}
                        <td className="px-3.5 py-2.5">
                          {getFollowUpSalesRepName(fu) === "Unassigned" ? (
                            <span className="text-muted-foreground italic text-xs">Unassigned</span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-foreground max-w-[160px] truncate"
                              title={getFollowUpSalesRepName(fu)}
                            >
                              <UserCheck className="h-3 w-3 shrink-0 text-primary" />
                              <span className="truncate">{getFollowUpSalesRepName(fu)}</span>
                            </span>
                          )}
                        </td>

                        {/* Agenda / Notes */}
                        <td className="px-3.5 py-2.5">
                          <p className="text-xs text-foreground line-clamp-2">
                            {fu.notes || "Routine lead follow-up & requirement review"}
                          </p>
                          {fu.outcome && (
                            <p className="mt-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              Outcome: {fu.outcome}
                            </p>
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-3.5 py-2.5 text-center">
                          {isDone ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Done
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              Pending
                            </span>
                          )}
                        </td>

                        {/* Action */}
                        <td className="px-3.5 py-2.5 text-right">
                          {isQuoteFollowUp && quoteId ? (
                            <Link
                              href={`${portalHome}/quotations/${quoteId}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/20 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300 transition-colors shadow-2xs"
                            >
                              <span>Quote</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </Link>
                          ) : leadId ? (
                            <Link
                              href={`${portalHome}/leads/${leadId}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted/60 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-muted transition-colors shadow-2xs"
                            >
                              <span>Open</span>
                              <ExternalLink className="h-2.5 w-2.5 text-muted-foreground" />
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
