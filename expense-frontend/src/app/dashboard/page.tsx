/**
 * @fileoverview Main Dashboard page for Expense Portal featuring Global (Admin/Finance)
 * and Team (Manager/Coordinator) scopes, dual-metric summary widgets (Number & Volume),
 * quick access operational desks, interactive monthly expenses bar chart, and user-wise financial ledger table.
 * @module app/dashboard/page
 */
"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  useGetExpenseKpisQuery,
  useGetMonthlyExpenseAnalyticsQuery,
  useGetExecutiveBalancesQuery,
  useGetWorkPlannerUsersQuery,
} from "@/store/api/expenseApiSlice";
import { useExpenseRole } from "@/context/ExpenseRoleContext";
import { DashboardHeader, type DashboardScope } from "@/components/expensePortal/dashboard/DashboardHeader";
import { DashboardKpiWidgets } from "@/components/expensePortal/dashboard/DashboardKpiWidgets";
import { DashboardQuickAccess } from "@/components/expensePortal/dashboard/DashboardQuickAccess";
import { DashboardMonthlyChart } from "@/components/expensePortal/dashboard/DashboardMonthlyChart";
import { DashboardUserLedgerTable } from "@/components/expensePortal/dashboard/DashboardUserLedgerTable";

export default function ExpenseDashboardPage() {
  const {
    isAdmin,
    isFinance,
    isManager,
    isCoordinator,
    user,
  } = useExpenseRole();

  // Determine available scopes & default scope based on access roles:
  // Admin -> global, team, my (default: global)
  // Manager / Coordinator -> team, my (default: team)
  // Finance -> global (default: global)
  // Staff -> my (default: my)
  const availableScopes = useMemo<DashboardScope[]>(() => {
    if (isAdmin) return ["global", "team", "my"];
    if (isManager || isCoordinator) return ["team", "my"];
    if (isFinance) return ["global"];
    return ["my"];
  }, [isAdmin, isFinance, isManager, isCoordinator]);

  const defaultScope: DashboardScope = availableScopes[0];

  const [activeScope, setActiveScope] = useState<DashboardScope>(defaultScope);

  useEffect(() => {
    setActiveScope(defaultScope);
  }, [defaultScope]);

  // Monthly Chart State
  const currentYear = new Date().getFullYear();
  const [chartYear, setChartYear] = useState<number>(currentYear);

  // User Ledger Table Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [tableYear, setTableYear] = useState("all");
  const [tableMonth, setTableMonth] = useState("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const handleResetTableFilters = () => {
    setSearchQuery("");
    setTableYear("all");
    setTableMonth("all");
    setCustomFrom("");
    setCustomTo("");
  };

  // Queries
  const { data: kpis, isLoading: kpisLoading } = useGetExpenseKpisQuery({
    scope: activeScope,
  });

  const { data: monthlyAnalytics, isLoading: monthlyLoading } = useGetMonthlyExpenseAnalyticsQuery({
    year: chartYear,
    scope: activeScope,
  });

  const { data: balancesData, isLoading: balancesLoading } = useGetExecutiveBalancesQuery({
    scope: activeScope,
    year: tableYear !== "all" ? tableYear : undefined,
    month: tableMonth !== "all" ? tableMonth : undefined,
    from_date: customFrom || undefined,
    to_date: customTo || undefined,
    search: searchQuery || undefined,
  });

  const { data: wpUsersData } = useGetWorkPlannerUsersQuery(undefined, {
    skip: activeScope === "team" && !isAdmin,
  });

  const totalStaffCount = useMemo(() => {
    return balancesData?.total || (balancesData?.data || []).length || wpUsersData?.total || 0;
  }, [balancesData, wpUsersData]);

  const userBalances = useMemo(() => balancesData?.data || [], [balancesData]);

  return (
    <div className="space-y-6 font-sans pb-12">
      {/* 1. Header Banner & Scope Indicator */}
      <DashboardHeader
        user={user}
        activeScope={activeScope}
        availableScopes={availableScopes}
        onScopeChange={setActiveScope}
        isAdmin={isAdmin}
        isFinance={isFinance}
        isManager={isManager}
        isCoordinator={isCoordinator}
        totalStaffCount={totalStaffCount}
      />

      {/* 2. Top Summary Widgets: All Claims, Authorised, Approved, Paid, Net Balance (Number & Volume) */}
      <DashboardKpiWidgets
        kpis={kpis}
        isLoading={kpisLoading}
      />

      {/* 3. Quick Access: Pending Auth, Pending Approval, Team Ledgers, Users, Settings */}
      <DashboardQuickAccess
        kpis={kpis}
        activeScope={activeScope}
        totalUsersCount={totalStaffCount}
      />

      {/* 4. Monthly Expenses Interactive Bar Chart (Year & Metric Filters) */}
      <DashboardMonthlyChart
        analytics={monthlyAnalytics}
        isLoading={monthlyLoading}
        selectedYear={chartYear}
        onYearChange={setChartYear}
      />

      {/* 5. User-Wise Financial Ledger Table (Claimed, Authorised, Approved, Paid, Net + Filters) */}
      <DashboardUserLedgerTable
        balances={userBalances}
        isLoading={balancesLoading}
        activeScope={activeScope}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedYear={tableYear}
        onYearChange={setTableYear}
        selectedMonth={tableMonth}
        onMonthChange={setTableMonth}
        customFrom={customFrom}
        onCustomFromChange={setCustomFrom}
        customTo={customTo}
        onCustomToChange={setCustomTo}
        onResetFilters={handleResetTableFilters}
      />
    </div>
  );
}
