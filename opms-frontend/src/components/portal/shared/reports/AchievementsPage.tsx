"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BarChart3, UserCheck, FileSpreadsheet } from "lucide-react";
import {
  useGetPartyPerformanceReportQuery,
  useGetRepPerformanceReportQuery,
} from "@/store/api";
import type {
  ProjectionMode,
  ProjectionDataType,
  ProjectionGstMode,
  SalesAttributionMode,
  GridDensity,
  SelectedCellInfo,
  ProductGroupColumn,
  ReportDateFilterPreset,
} from "./types/projectionsAchievements.types";
import {
  FINANCIAL_MONTHS,
  toggleMonthInFYOrder,
} from "./types/projectionsAchievements.types";
import { SheetToolbar } from "./components/SheetToolbar";
import {
  resolveDateFilterBounds,
  formatDateFilterSummary,
} from "./components/PerformanceDateFilter";
import { SheetTable } from "./components/SheetTable";
import { SheetStatusBar } from "./components/SheetStatusBar";
import { ReportPageHeader, type ReportKpiSummary } from "./components/ReportPageHeader";
import { RepPerformanceToolbar } from "./repPerformance/RepPerformanceToolbar";
import { RepPerformanceTable } from "./repPerformance/RepPerformanceTable";
import { RepPerformanceStatusBar } from "./repPerformance/RepPerformanceStatusBar";
import {
  exportPartyPerformanceExcel,
  exportRepPerformanceExcel,
} from "./export";
import { toast } from "@/lib/toast";

export interface AchievementsPageProps {
  portalHome: string;
  role: string;
}

export type AchievementsSheetTab = "party-performance" | "rep-performance";

function sheetFromQuery(sheetParam: string | null): AchievementsSheetTab {
  return sheetParam === "rep" ? "rep-performance" : "party-performance";
}

function queryFromSheet(tab: AchievementsSheetTab): "party" | "rep" {
  return tab === "rep-performance" ? "rep" : "party";
}

/** Achievements workbook page containing Party Achievements and Sales Rep Achievements sheets. */
export default function AchievementsPage({
  portalHome,
  role,
}: AchievementsPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sheetParam = searchParams.get("sheet");

  const [activeTab, setActiveTab] = useState<AchievementsSheetTab>(() =>
    sheetFromQuery(sheetParam),
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  useEffect(() => {
    setActiveTab(sheetFromQuery(sheetParam));
  }, [sheetParam]);

  // ==========================================
  // SHEET 1: PARTY ACHIEVEMENTS (PARTY × REP × MONTH)
  // ==========================================
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCity, setSelectedCity] = useState("all");
  const [selectedRep, setSelectedRep] = useState("all");
  const [selectedYear, setSelectedYear] = useState("2026-2027");
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [partyDateFilter, setPartyDateFilter] =
    useState<ReportDateFilterPreset>("all");
  const [partyCustomDateFrom, setPartyCustomDateFrom] = useState("");
  const [partyCustomDateTo, setPartyCustomDateTo] = useState("");
  const [density, setDensity] = useState<GridDensity>("compact");
  const [partyAttributionMode, setPartyAttributionMode] =
    useState<SalesAttributionMode>("order_rep");
  const [selectedCell, setSelectedCell] = useState<SelectedCellInfo | null>(null);

  const handleAttributionModeChange = useCallback(
    (nextMode: SalesAttributionMode) => {
      if (nextMode === partyAttributionMode) return;
      setPartyAttributionMode(nextMode);
      setSelectedRep("all");
      setSelectedCell(null);
    },
    [partyAttributionMode],
  );

  const handleTogglePartyMonth = useCallback((monthKey: string) => {
    setSelectedMonths((prev) =>
      toggleMonthInFYOrder(prev, monthKey, FINANCIAL_MONTHS),
    );
  }, []);

  const handleClearPartyMonths = useCallback(() => {
    setSelectedMonths([]);
  }, []);

  const partyDateBounds = useMemo(
    () =>
      resolveDateFilterBounds(
        partyDateFilter,
        partyCustomDateFrom,
        partyCustomDateTo,
      ),
    [partyDateFilter, partyCustomDateFrom, partyCustomDateTo],
  );

  const { data: partyPerfApiData, isFetching: isPartyPerfFetching } =
    useGetPartyPerformanceReportQuery(
      {
        financialYear: selectedYear,
        city: selectedCity,
        activeMonth: "all",
        search: searchTerm,
        dateFrom: partyDateBounds.dateFrom,
        dateTo: partyDateBounds.dateTo,
        attributionMode: partyAttributionMode,
      },
      { skip: activeTab !== "party-performance" },
    );

  const partyPerfMode: ProjectionMode =
    partyPerfApiData?.projectionMode ?? "value";
  const partyPerfDataType: ProjectionDataType =
    partyPerfApiData?.dataType ?? "approved";
  const partyPerfGstMode: ProjectionGstMode =
    partyPerfApiData?.gstMode ?? "with_gst";

  const allRows = useMemo(
    () => partyPerfApiData?.rows || [],
    [partyPerfApiData],
  );

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    allRows.forEach((r) => {
      if (r.city) set.add(r.city);
    });
    return Array.from(set).sort();
  }, [allRows]);

  const availableReps = useMemo(() => {
    const set = new Set<string>();
    allRows.forEach((r) => {
      r.salesPersons.forEach((sp) => {
        if (sp.salesPersonName && sp.salesPersonId !== "unassigned") {
          set.add(sp.salesPersonName);
        }
      });
    });
    return Array.from(set).sort();
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return allRows
      .map((row) => {
        if (selectedCity !== "all" && row.city !== selectedCity) return null;

        let matchingReps = row.salesPersons;
        if (selectedRep !== "all") {
          matchingReps = matchingReps.filter(
            (sp) => sp.salesPersonName === selectedRep,
          );
        }

        if (matchingReps.length === 0) return null;

        if (q) {
          const matchParty = row.partyName.toLowerCase().includes(q);
          const matchCity = row.city.toLowerCase().includes(q);
          const matchAnyRep = matchingReps.some((sp) =>
            sp.salesPersonName.toLowerCase().includes(q),
          );
          if (!matchParty && !matchCity && !matchAnyRep) return null;
        }

        return { ...row, salesPersons: matchingReps };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }, [allRows, searchTerm, selectedCity, selectedRep]);

  const kpiStats = useMemo(() => {
    let totalRevenue = 0;
    let totalQty = 0;
    let totalRepLines = 0;

    filteredRows.forEach((r) => {
      r.salesPersons.forEach((sp) => {
        totalRevenue += sp.totalValue;
        totalQty += sp.totalQuantity;
        totalRepLines++;
      });
    });

    return {
      totalRevenue,
      totalQty,
      totalParties: filteredRows.length,
      totalRepLines,
    };
  }, [filteredRows]);

  // ==========================================
  // SHEET 2: SALES REP ACHIEVEMENTS (REP × MONTH × PRODUCT GROUPS)
  // ==========================================
  const [repPerfSearch, setRepPerfSearch] = useState("");
  const [repPerfYear, setRepPerfYear] = useState("2026-2027");
  const [repPerfDateFilter, setRepPerfDateFilter] =
    useState<ReportDateFilterPreset>("all");
  const [repPerfCustomDateFrom, setRepPerfCustomDateFrom] = useState("");
  const [repPerfCustomDateTo, setRepPerfCustomDateTo] = useState("");
  const [repPerfSelectedMonths, setRepPerfSelectedMonths] = useState<string[]>(
    [],
  );
  const [repPerfDensity, setRepPerfDensity] = useState<GridDensity>("compact");
  const [repAttributionMode, setRepAttributionMode] =
    useState<SalesAttributionMode>("order_rep");
  const [selectedRepPerfCell, setSelectedRepPerfCell] =
    useState<SelectedCellInfo | null>(null);

  const handleRepAttributionModeChange = useCallback(
    (nextMode: SalesAttributionMode) => {
      if (nextMode === repAttributionMode) return;
      setRepAttributionMode(nextMode);
      setSelectedRepPerfCell(null);
    },
    [repAttributionMode],
  );

  const handleToggleRepMonth = useCallback((monthKey: string) => {
    setRepPerfSelectedMonths((prev) =>
      toggleMonthInFYOrder(prev, monthKey, FINANCIAL_MONTHS),
    );
  }, []);

  const handleClearRepMonths = useCallback(() => {
    setRepPerfSelectedMonths([]);
  }, []);

  const repDateBounds = useMemo(
    () =>
      resolveDateFilterBounds(
        repPerfDateFilter,
        repPerfCustomDateFrom,
        repPerfCustomDateTo,
      ),
    [repPerfDateFilter, repPerfCustomDateFrom, repPerfCustomDateTo],
  );

  const { data: repPerfApiData, isFetching: isRepPerfFetching } =
    useGetRepPerformanceReportQuery(
      {
        financialYear: repPerfYear,
        search: repPerfSearch,
        activeMonth: "all",
        dateFrom: repDateBounds.dateFrom,
        dateTo: repDateBounds.dateTo,
        attributionMode: repAttributionMode,
      },
      { skip: activeTab !== "rep-performance" },
    );

  const repPerfMode: ProjectionMode = repPerfApiData?.projectionMode ?? "value";
  const repPerfDataType: ProjectionDataType =
    repPerfApiData?.dataType ?? "approved";
  const repPerfGstMode: ProjectionGstMode =
    repPerfApiData?.gstMode ?? "with_gst";

  const repPerformanceRows = useMemo(
    () => repPerfApiData?.rows || [],
    [repPerfApiData],
  );

  const filteredRepPerfRows = useMemo(() => {
    const q = repPerfSearch.trim().toLowerCase();
    if (!q) return repPerformanceRows;
    return repPerformanceRows.filter(
      (r) =>
        r.repName.toLowerCase().includes(q) ||
        (r.department || "").toLowerCase().includes(q) ||
        (r.email || "").toLowerCase().includes(q),
    );
  }, [repPerformanceRows, repPerfSearch]);

  const repPerfKpiStats = useMemo(() => {
    let totalRevenue = 0;
    let totalQty = 0;
    filteredRepPerfRows.forEach((r) => {
      totalRevenue += r.totalValue;
      totalQty += r.totalQuantity;
    });
    return {
      totalRevenue,
      totalQty,
      repsCount: filteredRepPerfRows.length,
    };
  }, [filteredRepPerfRows]);

  const handleTabChange = useCallback(
    (nextTab: AchievementsSheetTab) => {
      if (nextTab === activeTab) return;
      setActiveTab(nextTab);
      router.replace(`${pathname}?sheet=${queryFromSheet(nextTab)}`, {
        scroll: false,
      });
    },
    [activeTab, pathname, router],
  );

  const partyPgs = useMemo<ProductGroupColumn[]>(
    () => partyPerfApiData?.productGroups || [],
    [partyPerfApiData],
  );
  const repPgs = useMemo<ProductGroupColumn[]>(
    () => repPerfApiData?.productGroups || [],
    [repPerfApiData],
  );
  const activeTabPgsCount =
    activeTab === "party-performance" ? partyPgs.length : repPgs.length;

  const handleExportPartyPerfExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportPartyPerformanceExcel({
        rows: filteredRows,
        months: FINANCIAL_MONTHS,
        productGroups: partyPgs,
        financialYear: selectedYear,
        projectionMode: partyPerfMode,
        dataType: partyPerfDataType,
        gstMode: partyPerfGstMode,
        selectedMonths,
        selectedCity,
        selectedRep,
        attributionMode: partyAttributionMode,
        dateFilterLabel: formatDateFilterSummary(
          partyDateFilter,
          partyCustomDateFrom,
          partyCustomDateTo,
          partyPerfDataType,
        ),
      });
    } catch {
      toast.error("Failed to export Party Achievements to Excel.");
    } finally {
      setIsExportingExcel(false);
    }
  }, [
    filteredRows,
    partyPgs,
    selectedYear,
    partyPerfMode,
    partyPerfDataType,
    partyPerfGstMode,
    selectedMonths,
    selectedCity,
    selectedRep,
    partyAttributionMode,
    partyDateFilter,
    partyCustomDateFrom,
    partyCustomDateTo,
  ]);

  const handleExportRepPerfExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportRepPerformanceExcel({
        rows: filteredRepPerfRows,
        months: FINANCIAL_MONTHS,
        productGroups: repPgs,
        financialYear: repPerfYear,
        projectionMode: repPerfMode,
        dataType: repPerfDataType,
        gstMode: repPerfGstMode,
        selectedMonths: repPerfSelectedMonths,
        attributionMode: repAttributionMode,
        dateFilterLabel: formatDateFilterSummary(
          repPerfDateFilter,
          repPerfCustomDateFrom,
          repPerfCustomDateTo,
          repPerfDataType,
        ),
      });
    } catch {
      toast.error("Failed to export Sales Rep Achievements to Excel.");
    } finally {
      setIsExportingExcel(false);
    }
  }, [
    filteredRepPerfRows,
    repPgs,
    repPerfYear,
    repPerfMode,
    repPerfDataType,
    repPerfGstMode,
    repPerfSelectedMonths,
    repAttributionMode,
    repPerfDateFilter,
    repPerfCustomDateFrom,
    repPerfCustomDateTo,
  ]);

  const activeKpis = useMemo<ReportKpiSummary>(() => {
    if (activeTab === "party-performance") {
      return {
        mode: partyPerfMode,
        revenueLabel: "Total Revenue",
        revenue: kpiStats.totalRevenue,
        volumeLabel: "Total Volume",
        volume: kpiStats.totalQty,
        entityLabel: "Parties / Reps",
        entityValue: `${kpiStats.totalParties} / ${kpiStats.totalRepLines}`,
      };
    }
    return {
      mode: repPerfMode,
      revenueLabel: "Rep Total Revenue",
      revenue: repPerfKpiStats.totalRevenue,
      volumeLabel: "Rep Total Volume",
      volume: repPerfKpiStats.totalQty,
      entityLabel: "Active Reps",
      entityValue: `${repPerfKpiStats.repsCount} Representatives`,
    };
  }, [activeTab, partyPerfMode, repPerfMode, kpiStats, repPerfKpiStats]);

  const isCurrentTabFetching =
    (activeTab === "party-performance" && isPartyPerfFetching) ||
    (activeTab === "rep-performance" && isRepPerfFetching);

  const subtitle =
    activeTab === "party-performance"
      ? `Party Achievements Sheet (${partyPerfMode === "value" ? "Value Only" : "Quantity Only"}): Live commercial orders across all 12 financial months & dynamic product groups.`
      : `Sales Rep Achievements Sheet (${repPerfMode === "value" ? "Value Only" : "Quantity Only"}): Track sales representative achievements across 12 months & product groups.`;

  const goToProjections = useCallback(
    (sheet: "party" | "rep", year: string, action?: "add-parties" | "add-users") => {
      const params = new URLSearchParams({ sheet, year });
      if (action) params.set("action", action);
      router.push(`${portalHome}/reports/projections?${params.toString()}`);
    },
    [portalHome, router],
  );

  return (
    <div
      className={`space-y-4 transition-all ${
        isFullscreen
          ? "fixed inset-0 z-50 bg-background p-4 overflow-y-auto"
          : ""
      }`}
    >
      {!isFullscreen && (
        <ReportPageHeader
          title="Achievements"
          role={role}
          subtitle={subtitle}
          isFetching={isCurrentTabFetching}
          icon={<FileSpreadsheet className="size-5" />}
          kpis={activeKpis}
        />
      )}

      {/* Achievements Sheet Switcher (2 Sheets) */}
      <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-2 pt-1.5 rounded-t-xl overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          <button
            type="button"
            onClick={() => handleTabChange("party-performance")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-semibold transition ${
              activeTab === "party-performance"
                ? "border-primary bg-card text-primary shadow-2xs rounded-t-lg"
                : "border-transparent text-muted hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <BarChart3 className="size-3.5" />
            <span>Sheet 1: Party Achievements</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange("rep-performance")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-semibold transition ${
              activeTab === "rep-performance"
                ? "border-primary bg-card text-primary shadow-2xs rounded-t-lg"
                : "border-transparent text-muted hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <UserCheck className="size-3.5 text-blue-600 dark:text-blue-400" />
            <span>Sheet 2: Sales Rep Achievements</span>
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-2 text-[11px] text-muted pr-2">
          <span className="rounded bg-surface-muted px-2 py-0.5 text-slate-700 dark:text-slate-300 font-medium">
            {activeTabPgsCount}{" "}
            {activeTabPgsCount === 1 ? "Product Group" : "Product Groups"}
          </span>
          <span>Live Database View</span>
        </div>
      </div>

      {/* SHEET 1: PARTY ACHIEVEMENTS */}
      {activeTab === "party-performance" && (
        <div className="flex flex-col rounded-b-xl shadow-sm">
          <SheetToolbar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            selectedCity={selectedCity}
            onCityChange={setSelectedCity}
            availableCities={availableCities}
            selectedRep={selectedRep}
            onRepChange={setSelectedRep}
            availableReps={availableReps}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            dateFilter={partyDateFilter}
            onDateFilterChange={setPartyDateFilter}
            customDateFrom={partyCustomDateFrom}
            onCustomDateFromChange={setPartyCustomDateFrom}
            customDateTo={partyCustomDateTo}
            onCustomDateToChange={setPartyCustomDateTo}
            selectedMonths={selectedMonths}
            onToggleMonth={handleTogglePartyMonth}
            onSetSelectedMonths={setSelectedMonths}
            months={FINANCIAL_MONTHS}
            projectionMode={partyPerfMode}
            dataType={partyPerfDataType}
            gstMode={partyPerfGstMode}
            attributionMode={partyAttributionMode}
            onAttributionModeChange={handleAttributionModeChange}
            onGoToProjections={() => goToProjections("party", selectedYear)}
            density={density}
            onDensityChange={setDensity}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportExcel={handleExportPartyPerfExcel}
            isExporting={isExportingExcel}
            totalParties={allRows.length}
            filteredParties={filteredRows.length}
          />

          <SheetTable
            rows={filteredRows}
            months={FINANCIAL_MONTHS}
            productGroups={partyPgs}
            viewMode={partyPerfMode}
            density={density}
            selectedCell={selectedCell}
            onSelectCell={setSelectedCell}
            selectedMonths={selectedMonths}
            onToggleMonth={handleTogglePartyMonth}
            onClearMonths={handleClearPartyMonths}
            financialYear={selectedYear}
            hasActiveFilters={
              searchTerm.trim().length > 0 ||
              selectedCity !== "all" ||
              selectedRep !== "all" ||
              partyDateFilter !== "all"
            }
            onGoToAddParties={() =>
              goToProjections("party", selectedYear, "add-parties")
            }
          />

          <SheetStatusBar
            totalParties={kpiStats.totalParties}
            totalSalesLines={kpiStats.totalRepLines}
            projectionMode={partyPerfMode}
            selectedCell={selectedCell}
            onClearSelection={() => setSelectedCell(null)}
          />
        </div>
      )}

      {/* SHEET 2: SALES REP ACHIEVEMENTS */}
      {activeTab === "rep-performance" && (
        <div className="flex flex-col rounded-b-xl shadow-sm">
          <RepPerformanceToolbar
            searchTerm={repPerfSearch}
            onSearchChange={setRepPerfSearch}
            selectedYear={repPerfYear}
            onYearChange={setRepPerfYear}
            dateFilter={repPerfDateFilter}
            onDateFilterChange={setRepPerfDateFilter}
            customDateFrom={repPerfCustomDateFrom}
            onCustomDateFromChange={setRepPerfCustomDateFrom}
            customDateTo={repPerfCustomDateTo}
            onCustomDateToChange={setRepPerfCustomDateTo}
            selectedMonths={repPerfSelectedMonths}
            onToggleMonth={handleToggleRepMonth}
            onSetSelectedMonths={setRepPerfSelectedMonths}
            months={FINANCIAL_MONTHS}
            projectionMode={repPerfMode}
            dataType={repPerfDataType}
            gstMode={repPerfGstMode}
            attributionMode={repAttributionMode}
            onAttributionModeChange={handleRepAttributionModeChange}
            onGoToProjections={() => goToProjections("rep", repPerfYear)}
            density={repPerfDensity}
            onDensityChange={setRepPerfDensity}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportExcel={handleExportRepPerfExcel}
            isExporting={isExportingExcel}
            totalReps={repPerformanceRows.length}
            filteredReps={filteredRepPerfRows.length}
          />

          <RepPerformanceTable
            rows={filteredRepPerfRows}
            months={FINANCIAL_MONTHS}
            productGroups={repPgs}
            viewMode={repPerfMode}
            density={repPerfDensity}
            selectedCell={selectedRepPerfCell}
            onSelectCell={setSelectedRepPerfCell}
            selectedMonths={repPerfSelectedMonths}
            onToggleMonth={handleToggleRepMonth}
            onClearMonths={handleClearRepMonths}
            financialYear={repPerfYear}
            hasActiveSearch={
              repPerfSearch.trim().length > 0 || repPerfDateFilter !== "all"
            }
            onGoToAddUsers={() =>
              goToProjections("rep", repPerfYear, "add-users")
            }
          />

          <RepPerformanceStatusBar
            totalReps={filteredRepPerfRows.length}
            projectionMode={repPerfMode}
            selectedCell={selectedRepPerfCell}
            onClearSelection={() => setSelectedRepPerfCell(null)}
          />
        </div>
      )}
    </div>
  );
}
