"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  FileSpreadsheet,
  Target,
  BarChart3,
  UserCheck,
  Compass,
  Loader2,
} from "lucide-react";
import {
  useGetPartyPerformanceReportQuery,
  useGetPartyProjectionsMatrixQuery,
  useUpdatePartyProjectionCellMutation,
  useGetRepPerformanceReportQuery,
  useGetRepProjectionsMatrixQuery,
  useUpdateRepProjectionCellMutation,
} from "@/store/api";
import type {
  MetricViewMode,
  GridDensity,
  SelectedCellInfo,
  ProductGroupColumn,
} from "./types/projectionsAchievements.types";
import {
  FINANCIAL_MONTHS,
  getCurrentMonthKey,
} from "./types/projectionsAchievements.types";
import type {
  Party3DProjectionMatrix,
  SelectedPlannerCellInfo,
} from "./types/projectionsPlanner.types";
import type {
  SelectedRepPlannerCellInfo,
  Rep3DProjectionMatrix,
} from "./types/repReports.types";
import { SheetToolbar } from "./components/SheetToolbar";
import { SheetTable } from "./components/SheetTable";
import { SheetStatusBar } from "./components/SheetStatusBar";
import { formatINR } from "./components/SheetCell";
import { ProjectionsPlannerToolbar } from "./projectionsPlanner/ProjectionsPlannerToolbar";
import { ProjectionsPlannerTable } from "./projectionsPlanner/ProjectionsPlannerTable";
import { ProjectionsPlannerStatusBar } from "./projectionsPlanner/ProjectionsPlannerStatusBar";
import { RepPerformanceToolbar } from "./repPerformance/RepPerformanceToolbar";
import { RepPerformanceTable } from "./repPerformance/RepPerformanceTable";
import { RepPerformanceStatusBar } from "./repPerformance/RepPerformanceStatusBar";
import { RepPlannerToolbar } from "./repPlanner/RepPlannerToolbar";
import { RepPlannerTable } from "./repPlanner/RepPlannerTable";
import { RepPlannerStatusBar } from "./repPlanner/RepPlannerStatusBar";

export interface ProjectionsAchievementsPageProps {
  portalHome: string;
  role: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  coordinator: "Coordinator",
  finance: "Finance",
  account: "Accounts",
  super_admin: "Super Admin",
};

export type ActiveSheetTab =
  | "party-performance"
  | "party-planner"
  | "rep-performance"
  | "rep-planner";

export default function ProjectionsAchievementsPage({
  portalHome,
  role,
}: ProjectionsAchievementsPageProps) {
  const roleLabel = ROLE_LABELS[role] ?? role;

  // Active Sheet Tab among the 4 workbook sheets
  const [activeTab, setActiveTab] = useState<ActiveSheetTab>("party-performance");
  const [isFullscreen, setIsFullscreen] = useState(false);

  // ==========================================
  // SHEET 1: PARTY PERFORMANCE (PARTY × REP × MONTH)
  // ==========================================
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCity, setSelectedCity] = useState("all");
  const [selectedRep, setSelectedRep] = useState("all");
  const [selectedYear, setSelectedYear] = useState("2026-2027");
  const [featuredPartyFilter, setFeaturedPartyFilter] = useState<"all" | "featured" | "non_featured">("featured");
  const [featuredPgFilter, setFeaturedPgFilter] = useState<"all" | "featured">("featured");
  const [activeMonthKey, setActiveMonthKey] = useState<string>("all");
  const [viewMode, setViewMode] = useState<MetricViewMode>("both");
  const [density, setDensity] = useState<GridDensity>("compact");
  const [selectedCell, setSelectedCell] = useState<SelectedCellInfo | null>(null);

  const { data: partyPerfApiData, isFetching: isPartyPerfFetching } = useGetPartyPerformanceReportQuery(
    {
      financialYear: selectedYear,
      city: selectedCity,
      salesPersonId: selectedRep,
      activeMonth: activeMonthKey,
      search: searchTerm,
      isFeatured: featuredPartyFilter !== "all" ? (featuredPartyFilter === "featured" ? "true" : "false") : undefined,
    },
    { skip: activeTab !== "party-performance" }
  );

  const allRows = useMemo(() => {
    return partyPerfApiData?.rows || [];
  }, [partyPerfApiData]);

  const activeMonthName = useMemo(() => {
    const found = FINANCIAL_MONTHS.find((m) => m.key === activeMonthKey);
    return found ? found.label : "Full Year";
  }, [activeMonthKey]);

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
        if (featuredPartyFilter === "featured" && !row.isFeatured) return null;
        if (featuredPartyFilter === "non_featured" && row.isFeatured) return null;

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
  }, [allRows, searchTerm, selectedCity, selectedRep, featuredPartyFilter]);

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
  // SHEET 2: PARTY PROJECTIONS PLANNER (PARTY × MONTH × GROUP 3D)
  // ==========================================
  const [plannerSearch, setPlannerSearch] = useState("");
  const [plannerCity, setPlannerCity] = useState("all");
  const [plannerYear, setPlannerYear] = useState("2026-2027");
  const [plannerPartyFilter, setPlannerPartyFilter] = useState<"all" | "featured" | "non_featured">("featured");
  const [plannerPgFilter, setPlannerPgFilter] = useState<"all" | "featured">("featured");
  const [plannerViewMode, setPlannerViewMode] = useState<MetricViewMode>("both");
  const [plannerDensity, setPlannerDensity] = useState<GridDensity>("compact");
  const [plannerEditMode, setPlannerEditMode] = useState(false);
  const [selectedPlannerCell, setSelectedPlannerCell] = useState<SelectedPlannerCellInfo | null>(null);
  const [plannerModified, setPlannerModified] = useState(false);

  const { data: partyPlannerApiData, isFetching: isPartyPlannerFetching } = useGetPartyProjectionsMatrixQuery(
    {
      financialYear: plannerYear,
      city: plannerCity,
      search: plannerSearch,
      isFeatured: plannerPartyFilter !== "all" ? (plannerPartyFilter === "featured" ? "true" : "false") : undefined,
    },
    { skip: activeTab !== "party-planner" }
  );
  const [updatePartyCell] = useUpdatePartyProjectionCellMutation();

  const initialPlannerData = useMemo(() => {
    return partyPlannerApiData?.matrices || [];
  }, [partyPlannerApiData]);

  const [plannerData, setPlannerData] = useState<Party3DProjectionMatrix[]>([]);

  useEffect(() => {
    if (!plannerModified && initialPlannerData.length > 0) {
      setPlannerData(initialPlannerData);
    }
  }, [initialPlannerData, plannerModified]);

  const plannerCities = useMemo(() => {
    const set = new Set<string>();
    plannerData.forEach((p) => {
      if (p.city) set.add(p.city);
    });
    return Array.from(set).sort();
  }, [plannerData]);

  const handleUpdatePlannerMetric = useCallback(
    (
      partyId: string,
      monthKey: string,
      productGroupId: string,
      newQty: number,
      newValue: number,
    ) => {
      setPlannerData((prev) =>
        prev.map((partyMat) => {
          if (partyMat.partyId !== partyId) return partyMat;

          const updatedMonths = partyMat.months.map((mRow) => {
            if (mRow.monthKey !== monthKey) return mRow;

            const updatedPgs = {
              ...mRow.productGroups,
              [productGroupId]: {
                quantity: newQty,
                value: newValue,
              },
            };

            const updatedTotalQty = Object.values(updatedPgs).reduce(
              (sum, m) => sum + m.quantity,
              0,
            );
            const updatedTotalVal = Object.values(updatedPgs).reduce(
              (sum, m) => sum + m.value,
              0,
            );

            return {
              ...mRow,
              productGroups: updatedPgs,
              totalQuantity: updatedTotalQty,
              totalValue: updatedTotalVal,
            };
          });

          // Recompute annual totals for this party
          const updatedAnnualPgs: Record<string, { quantity: number; value: number }> = {};
          const pgsKeys = Object.keys(partyMat.annualTotal.productGroups);
          pgsKeys.forEach((pgId) => {
            let pgQ = 0;
            let pgV = 0;
            updatedMonths.forEach((m) => {
              const met = m.productGroups[pgId];
              if (met) {
                pgQ += met.quantity;
                pgV += met.value;
              }
            });
            updatedAnnualPgs[pgId] = { quantity: pgQ, value: pgV };
          });

          const totalAnnualQty = updatedMonths.reduce(
            (sum, m) => sum + m.totalQuantity,
            0,
          );
          const totalAnnualVal = updatedMonths.reduce(
            (sum, m) => sum + m.totalValue,
            0,
          );

          return {
            ...partyMat,
            months: updatedMonths,
            annualTotal: {
              productGroups: updatedAnnualPgs,
              totalQuantity: totalAnnualQty,
              totalValue: totalAnnualVal,
            },
          };
        }),
      );
      setPlannerModified(true);
      updatePartyCell({
        financialYear: plannerYear,
        partyId,
        monthKey,
        productGroupId,
        quantity: newQty,
        value: newValue,
      })
        .unwrap()
        .catch((err: unknown) => {
          console.warn("Failed to persist party projection cell update:", err);
        });
    },
    [updatePartyCell, plannerYear],
  );

  const filteredPlannerData = useMemo(() => {
    const q = plannerSearch.trim().toLowerCase();

    return plannerData.filter((p) => {
      if (plannerCity !== "all" && p.city !== plannerCity) return false;
      if (plannerPartyFilter === "featured" && !p.isFeatured) return false;
      if (plannerPartyFilter === "non_featured" && p.isFeatured) return false;
      if (q) {
        const matchName = p.partyName.toLowerCase().includes(q);
        const matchCity = p.city.toLowerCase().includes(q);
        if (!matchName && !matchCity) return false;
      }
      return true;
    });
  }, [plannerData, plannerSearch, plannerCity, plannerPartyFilter]);

  const plannerKpiStats = useMemo(() => {
    let totalVal = 0;
    let totalQty = 0;
    filteredPlannerData.forEach((p) => {
      totalVal += p.annualTotal.totalValue;
      totalQty += p.annualTotal.totalQuantity;
    });
    return {
      totalVal,
      totalQty,
      partiesCount: filteredPlannerData.length,
    };
  }, [filteredPlannerData]);

  // ==========================================
  // SHEET 3: SALES REP PERFORMANCE (REP × MONTH × PRODUCT GROUPS)
  // ==========================================
  const [repPerfSearch, setRepPerfSearch] = useState("");
  const [repPerfYear, setRepPerfYear] = useState("2026-2027");
  const [repPgFilter, setRepPgFilter] = useState<"all" | "featured">("featured");
  const [repPerfActiveMonth, setRepPerfActiveMonth] = useState<string>("all");
  const [repPerfViewMode, setRepPerfViewMode] = useState<MetricViewMode>("both");
  const [repPerfDensity, setRepPerfDensity] = useState<GridDensity>("compact");
  const [selectedRepPerfCell, setSelectedRepPerfCell] =
    useState<SelectedCellInfo | null>(null);

  const { data: repPerfApiData, isFetching: isRepPerfFetching } = useGetRepPerformanceReportQuery(
    {
      financialYear: repPerfYear,
      search: repPerfSearch,
      activeMonth: repPerfActiveMonth,
    },
    { skip: activeTab !== "rep-performance" }
  );

  const repPerformanceRows = useMemo(() => {
    return repPerfApiData?.rows || [];
  }, [repPerfApiData]);

  const repActiveMonthName = useMemo(() => {
    const found = FINANCIAL_MONTHS.find((m) => m.key === repPerfActiveMonth);
    return found ? found.label : "Full Year";
  }, [repPerfActiveMonth]);

  const filteredRepPerfRows = useMemo(() => {
    const q = repPerfSearch.trim().toLowerCase();
    if (!q) return repPerformanceRows;
    return repPerformanceRows.filter((r) =>
      r.repName.toLowerCase().includes(q),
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

  // ==========================================
  // SHEET 4: SALES REP PROJECTIONS PLANNER (REP × MONTH × GROUP 3D)
  // ==========================================
  const [repPlannerSearch, setRepPlannerSearch] = useState("");
  const [repPlannerYear, setRepPlannerYear] = useState("2026-2027");
  const [repPlannerPgFilter, setRepPlannerPgFilter] = useState<"all" | "featured">("featured");
  const [repPlannerViewMode, setRepPlannerViewMode] =
    useState<MetricViewMode>("both");
  const [repPlannerDensity, setRepPlannerDensity] =
    useState<GridDensity>("compact");
  const [repPlannerEditMode, setRepPlannerEditMode] = useState(false);
  const [selectedRepPlannerCell, setSelectedRepPlannerCell] =
    useState<SelectedRepPlannerCellInfo | null>(null);
  const [repPlannerModified, setRepPlannerModified] = useState(false);

  const { data: repPlannerApiData, isFetching: isRepPlannerFetching } = useGetRepProjectionsMatrixQuery(
    {
      financialYear: repPlannerYear,
      search: repPlannerSearch,
    },
    { skip: activeTab !== "rep-planner" }
  );
  const [updateRepCell] = useUpdateRepProjectionCellMutation();

  const initialRepPlannerData = useMemo(() => {
    return repPlannerApiData?.matrices || [];
  }, [repPlannerApiData]);

  const [repPlannerData, setRepPlannerData] =
    useState<Rep3DProjectionMatrix[]>([]);

  useEffect(() => {
    if (!repPlannerModified && initialRepPlannerData.length > 0) {
      setRepPlannerData(initialRepPlannerData);
    }
  }, [initialRepPlannerData, repPlannerModified]);

  const handleUpdateRepPlannerMetric = useCallback(
    (
      repId: string,
      monthKey: string,
      productGroupId: string,
      newQty: number,
      newValue: number,
    ) => {
      setRepPlannerData((prev) =>
        prev.map((repMat) => {
          if (repMat.repId !== repId) return repMat;

          const updatedMonths = repMat.months.map((mRow) => {
            if (mRow.monthKey !== monthKey) return mRow;

            const updatedPgs = {
              ...mRow.productGroups,
              [productGroupId]: {
                quantity: newQty,
                value: newValue,
              },
            };

            const updatedTotalQty = Object.values(updatedPgs).reduce(
              (sum, m) => sum + m.quantity,
              0,
            );
            const updatedTotalVal = Object.values(updatedPgs).reduce(
              (sum, m) => sum + m.value,
              0,
            );

            return {
              ...mRow,
              productGroups: updatedPgs,
              totalQuantity: updatedTotalQty,
              totalValue: updatedTotalVal,
            };
          });

          const updatedAnnualPgs: Record<string, { quantity: number; value: number }> = {};
          const pgsKeys = Object.keys(repMat.annualTotal.productGroups);
          pgsKeys.forEach((pgId) => {
            let pgQ = 0;
            let pgV = 0;
            updatedMonths.forEach((m) => {
              const met = m.productGroups[pgId];
              if (met) {
                pgQ += met.quantity;
                pgV += met.value;
              }
            });
            updatedAnnualPgs[pgId] = { quantity: pgQ, value: pgV };
          });

          const totalAnnualQty = updatedMonths.reduce(
            (sum, m) => sum + m.totalQuantity,
            0,
          );
          const totalAnnualVal = updatedMonths.reduce(
            (sum, m) => sum + m.totalValue,
            0,
          );

          return {
            ...repMat,
            months: updatedMonths,
            annualTotal: {
              productGroups: updatedAnnualPgs,
              totalQuantity: totalAnnualQty,
              totalValue: totalAnnualVal,
            },
          };
        }),
      );
      setRepPlannerModified(true);
      updateRepCell({
        financialYear: repPlannerYear,
        repId,
        monthKey,
        productGroupId,
        quantity: newQty,
        value: newValue,
      })
        .unwrap()
        .catch((err: unknown) => {
          console.warn("Failed to persist rep projection cell update:", err);
        });
    },
    [updateRepCell, repPlannerYear],
  );

  const filteredRepPlannerData = useMemo(() => {
    const q = repPlannerSearch.trim().toLowerCase();
    if (!q) return repPlannerData;
    return repPlannerData.filter((r) => r.repName.toLowerCase().includes(q));
  }, [repPlannerData, repPlannerSearch]);

  const repPlannerKpiStats = useMemo(() => {
    let totalVal = 0;
    let totalQty = 0;
    filteredRepPlannerData.forEach((r) => {
      totalVal += r.annualTotal.totalValue;
      totalQty += r.annualTotal.totalQuantity;
    });
    return {
      totalVal,
      totalQty,
      repsCount: filteredRepPlannerData.length,
    };
  }, [filteredRepPlannerData]);

  // ==========================================
  // DYNAMIC PRODUCT GROUPS (EXTRACTED FROM REAL BACKEND DATA)
  // ==========================================
  const dynamicProductGroups = useMemo<ProductGroupColumn[]>(() => {
    if (partyPerfApiData?.productGroups && partyPerfApiData.productGroups.length > 0) {
      return partyPerfApiData.productGroups;
    }
    if (partyPlannerApiData?.productGroups && partyPlannerApiData.productGroups.length > 0) {
      return partyPlannerApiData.productGroups;
    }
    if (repPerfApiData?.productGroups && repPerfApiData.productGroups.length > 0) {
      return repPerfApiData.productGroups;
    }
    if (repPlannerApiData?.productGroups && repPlannerApiData.productGroups.length > 0) {
      return repPlannerApiData.productGroups;
    }
    return [];
  }, [partyPerfApiData, partyPlannerApiData, repPerfApiData, repPlannerApiData]);

  const sheet1Pgs = useMemo(() => {
    if (featuredPgFilter === "featured") return dynamicProductGroups.filter((pg) => pg.isFeatured);
    return dynamicProductGroups;
  }, [dynamicProductGroups, featuredPgFilter]);

  const sheet2Pgs = useMemo(() => {
    if (plannerPgFilter === "featured") return dynamicProductGroups.filter((pg) => pg.isFeatured);
    return dynamicProductGroups;
  }, [dynamicProductGroups, plannerPgFilter]);

  const sheet3Pgs = useMemo(() => {
    if (repPgFilter === "featured") return dynamicProductGroups.filter((pg) => pg.isFeatured);
    return dynamicProductGroups;
  }, [dynamicProductGroups, repPgFilter]);

  const sheet4Pgs = useMemo(() => {
    if (repPlannerPgFilter === "featured") return dynamicProductGroups.filter((pg) => pg.isFeatured);
    return dynamicProductGroups;
  }, [dynamicProductGroups, repPlannerPgFilter]);

  // CSV Export Handlers with Dynamic Product Groups
  const handleExportCSV = useCallback(() => {
    const headers = [
      "Party Name",
      "City",
      "Sales Person",
      ...FINANCIAL_MONTHS.map((m) => `${m.label} Qty`),
      ...FINANCIAL_MONTHS.map((m) => `${m.label} Value`),
      ...dynamicProductGroups.map((pg) => `${pg.label} (${activeMonthName}) Qty`),
      ...dynamicProductGroups.map((pg) => `${pg.label} (${activeMonthName}) Value`),
      "Total Annual Qty",
      "Total Annual Value",
    ];

    const csvRows: string[][] = [headers];

    filteredRows.forEach((row) => {
      row.salesPersons.forEach((sp) => {
        const line: string[] = [
          `"${row.partyName.replace(/"/g, '""')}"`,
          `"${row.city}"`,
          `"${sp.salesPersonName}"`,
          ...FINANCIAL_MONTHS.map((m) => String(sp.monthly[m.key]?.quantity || 0)),
          ...FINANCIAL_MONTHS.map((m) => String(sp.monthly[m.key]?.value || 0)),
          ...dynamicProductGroups.map((pg) => {
            const met =
              activeMonthKey === "all"
                ? sp.productGroups[pg.id]
                : sp.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
                  sp.productGroups[pg.id];
            return String(met?.quantity || 0);
          }),
          ...dynamicProductGroups.map((pg) => {
            const met =
              activeMonthKey === "all"
                ? sp.productGroups[pg.id]
                : sp.monthlyProductGroups?.[activeMonthKey]?.[pg.id] ??
                  sp.productGroups[pg.id];
            return String(met?.value || 0);
          }),
          String(sp.totalQuantity),
          String(sp.totalValue),
        ];
        csvRows.push(line);
      });
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      csvRows.map((e) => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Party_Performance_${selectedYear}_PG_${activeMonthName}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [filteredRows, selectedYear, activeMonthKey, activeMonthName, dynamicProductGroups]);

  const handleExportPlannerCSV = useCallback(() => {
    const headers = [
      "Party Name",
      "City",
      "Month",
      "Quarter",
      ...dynamicProductGroups.map((pg) => `${pg.label} Qty`),
      ...dynamicProductGroups.map((pg) => `${pg.label} Value`),
      "Month Total Qty",
      "Month Total Value",
    ];

    const csvRows: string[][] = [headers];

    filteredPlannerData.forEach((p) => {
      p.months.forEach((m) => {
        const line: string[] = [
          `"${p.partyName.replace(/"/g, '""')}"`,
          `"${p.city}"`,
          `"${m.monthLabel}"`,
          `"${m.quarter}"`,
          ...dynamicProductGroups.map((pg) => String(m.productGroups[pg.id]?.quantity || 0)),
          ...dynamicProductGroups.map((pg) => String(m.productGroups[pg.id]?.value || 0)),
          String(m.totalQuantity),
          String(m.totalValue),
        ];
        csvRows.push(line);
      });
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      csvRows.map((e) => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Party_Projections_Planner_3D_${plannerYear}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [filteredPlannerData, plannerYear, dynamicProductGroups]);

  const handleExportRepPerfCSV = useCallback(() => {
    const headers = [
      "Sales Representative",
      ...FINANCIAL_MONTHS.map((m) => `${m.label} Qty`),
      ...FINANCIAL_MONTHS.map((m) => `${m.label} Value`),
      ...dynamicProductGroups.map((pg) => `${pg.label} (${repActiveMonthName}) Qty`),
      ...dynamicProductGroups.map((pg) => `${pg.label} (${repActiveMonthName}) Value`),
      "Total Annual Qty",
      "Total Annual Value",
    ];

    const csvRows: string[][] = [headers];

    filteredRepPerfRows.forEach((row) => {
      const line: string[] = [
        `"${row.repName.replace(/"/g, '""')}"`,
        ...FINANCIAL_MONTHS.map((m) => String(row.monthly[m.key]?.quantity || 0)),
        ...FINANCIAL_MONTHS.map((m) => String(row.monthly[m.key]?.value || 0)),
        ...dynamicProductGroups.map((pg) => {
          const met =
            repPerfActiveMonth === "all"
              ? row.productGroups[pg.id]
              : row.monthlyProductGroups?.[repPerfActiveMonth]?.[pg.id] ??
                row.productGroups[pg.id];
          return String(met?.quantity || 0);
        }),
        ...dynamicProductGroups.map((pg) => {
          const met =
            repPerfActiveMonth === "all"
              ? row.productGroups[pg.id]
              : row.monthlyProductGroups?.[repPerfActiveMonth]?.[pg.id] ??
                row.productGroups[pg.id];
          return String(met?.value || 0);
        }),
        String(row.totalQuantity),
        String(row.totalValue),
      ];
      csvRows.push(line);
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      csvRows.map((e) => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `SalesRep_Performance_${repPerfYear}_PG_${repActiveMonthName}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [filteredRepPerfRows, repPerfYear, repPerfActiveMonth, repActiveMonthName, dynamicProductGroups]);

  const handleExportRepPlannerCSV = useCallback(() => {
    const headers = [
      "Sales Representative",
      "Month",
      "Quarter",
      ...dynamicProductGroups.map((pg) => `${pg.label} Qty`),
      ...dynamicProductGroups.map((pg) => `${pg.label} Value`),
      "Month Total Qty",
      "Month Total Value",
    ];

    const csvRows: string[][] = [headers];

    filteredRepPlannerData.forEach((r) => {
      r.months.forEach((m) => {
        const line: string[] = [
          `"${r.repName.replace(/"/g, '""')}"`,
          `"${m.monthLabel}"`,
          `"${m.quarter}"`,
          ...dynamicProductGroups.map((pg) => String(m.productGroups[pg.id]?.quantity || 0)),
          ...dynamicProductGroups.map((pg) => String(m.productGroups[pg.id]?.value || 0)),
          String(m.totalQuantity),
          String(m.totalValue),
        ];
        csvRows.push(line);
      });
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      csvRows.map((e) => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `SalesRep_Projections_Planner_3D_${repPlannerYear}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [filteredRepPlannerData, repPlannerYear, dynamicProductGroups]);

  // Quick summary stats for top KPI cards
  const activeKpis = useMemo(() => {
    switch (activeTab) {
      case "party-performance":
        return {
          revenueLabel: "Total Revenue",
          revenue: kpiStats.totalRevenue,
          volumeLabel: "Total Volume",
          volume: kpiStats.totalQty,
          entityLabel: "Parties / Reps",
          entityValue: `${kpiStats.totalParties} / ${kpiStats.totalRepLines}`,
        };
      case "party-planner":
        return {
          revenueLabel: "Planned Value",
          revenue: plannerKpiStats.totalVal,
          volumeLabel: "Planned Volume",
          volume: plannerKpiStats.totalQty,
          entityLabel: "Parties / Months",
          entityValue: `${plannerKpiStats.partiesCount} / 12 Months`,
        };
      case "rep-performance":
        return {
          revenueLabel: "Rep Total Revenue",
          revenue: repPerfKpiStats.totalRevenue,
          volumeLabel: "Rep Total Volume",
          volume: repPerfKpiStats.totalQty,
          entityLabel: "Active Reps",
          entityValue: `${repPerfKpiStats.repsCount} Representatives`,
        };
      case "rep-planner":
        return {
          revenueLabel: "Rep Planned Value",
          revenue: repPlannerKpiStats.totalVal,
          volumeLabel: "Rep Planned Qty",
          volume: repPlannerKpiStats.totalQty,
          entityLabel: "Target Reps",
          entityValue: `${repPlannerKpiStats.repsCount} Representatives`,
        };
    }
  }, [
    activeTab,
    kpiStats,
    plannerKpiStats,
    repPerfKpiStats,
    repPlannerKpiStats,
  ]);

  const isCurrentTabFetching =
    (activeTab === "party-performance" && isPartyPerfFetching) ||
    (activeTab === "party-planner" && isPartyPlannerFetching) ||
    (activeTab === "rep-performance" && isRepPerfFetching) ||
    (activeTab === "rep-planner" && isRepPlannerFetching);

  return (
    <div
      className={`space-y-4 transition-all ${
        isFullscreen
          ? "fixed inset-0 z-50 bg-background p-4 overflow-y-auto"
          : ""
      }`}
    >
      {/* Top Page Header */}
      {!isFullscreen && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                <FileSpreadsheet className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                    Projections &amp; Achievements
                  </h1>
                  <span className="rounded-md bg-primary-muted px-2 py-0.5 text-xs font-semibold text-primary">
                    {roleLabel}
                  </span>
                  {isCurrentTabFetching && (
                    <span className="flex items-center gap-1 text-[11px] text-muted animate-pulse font-medium">
                      <Loader2 className="size-3 animate-spin text-primary" />
                      Syncing...
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted sm:text-sm">
                  {activeTab === "party-performance" &&
                    "Party Performance Sheet: Live commercial orders across all 12 financial months & dynamic product groups."}
                  {activeTab === "party-planner" &&
                    "Party Projections Planner (3D): Map target quantities and values per party, month, and dynamic product group."}
                  {activeTab === "rep-performance" &&
                    "Sales Rep Performance Sheet: Track sales representative performance across 12 months & product groups."}
                  {activeTab === "rep-planner" &&
                    "Sales Rep Projections Planner (3D): Set monthly product group projection targets per sales representative."}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Metrics Cards */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-2xs">
              <div className="size-2 rounded-full bg-emerald-500" />
              <div className="flex flex-col text-left">
                <span className="text-[10px] text-muted uppercase font-semibold">
                  {activeKpis.revenueLabel}
                </span>
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                  {formatINR(activeKpis.revenue)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-2xs">
              <div className="size-2 rounded-full bg-blue-500" />
              <div className="flex flex-col text-left">
                <span className="text-[10px] text-muted uppercase font-semibold">
                  {activeKpis.volumeLabel}
                </span>
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                  {activeKpis.volume.toLocaleString("en-IN")} units
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-2xs">
              <div className="size-2 rounded-full bg-purple-500" />
              <div className="flex flex-col text-left">
                <span className="text-[10px] text-muted uppercase font-semibold">
                  {activeKpis.entityLabel}
                </span>
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                  {activeKpis.entityValue}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Google Sheets Tab Navigation Switcher (4 Sheets) */}
      <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-2 pt-1.5 rounded-t-xl overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {/* Tab 1: Party Performance */}
          <button
            type="button"
            onClick={() => setActiveTab("party-performance")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-semibold transition ${
              activeTab === "party-performance"
                ? "border-primary bg-card text-primary shadow-2xs rounded-t-lg"
                : "border-transparent text-muted hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <BarChart3 className="size-3.5" />
            <span>Sheet 1: Party Performance</span>
          </button>

          {/* Tab 2: Party Projections Planner */}
          <button
            type="button"
            onClick={() => setActiveTab("party-planner")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-semibold transition ${
              activeTab === "party-planner"
                ? "border-primary bg-card text-primary shadow-2xs rounded-t-lg"
                : "border-transparent text-muted hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Target className="size-3.5 text-purple-600 dark:text-purple-400" />
            <span>Sheet 2: Party Projections</span>
            <span className="rounded bg-purple-100 px-1.5 py-0.2 text-[9px] font-bold text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
              3D Planner
            </span>
          </button>

          {/* Tab 3: Sales Rep Performance */}
          <button
            type="button"
            onClick={() => setActiveTab("rep-performance")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-semibold transition ${
              activeTab === "rep-performance"
                ? "border-primary bg-card text-primary shadow-2xs rounded-t-lg"
                : "border-transparent text-muted hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <UserCheck className="size-3.5 text-blue-600 dark:text-blue-400" />
            <span>Sheet 3: Sales Rep Performance</span>
          </button>

          {/* Tab 4: Sales Rep Projections Planner */}
          <button
            type="button"
            onClick={() => setActiveTab("rep-planner")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-semibold transition ${
              activeTab === "rep-planner"
                ? "border-primary bg-card text-primary shadow-2xs rounded-t-lg"
                : "border-transparent text-muted hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Compass className="size-3.5 text-amber-600 dark:text-amber-400" />
            <span>Sheet 4: Sales Rep Projections</span>
            <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              3D Planner
            </span>
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-2 text-[11px] text-muted pr-2">
          {dynamicProductGroups.length > 0 && (
            <span className="rounded bg-surface-muted px-2 py-0.5 text-slate-700 dark:text-slate-300 font-medium">
              {dynamicProductGroups.length} Product Groups
            </span>
          )}
          <span>Live Database View</span>
        </div>
      </div>

      {/* ========================================================= */}
      {/* SHEET 1: PARTY PERFORMANCE (ACHIEVEMENTS VS PROJECTIONS)  */}
      {/* ========================================================= */}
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
            activeMonthKey={activeMonthKey}
            onActiveMonthChange={setActiveMonthKey}
            months={FINANCIAL_MONTHS}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            density={density}
            onDensityChange={setDensity}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportCSV={handleExportCSV}
            totalParties={allRows.length}
            filteredParties={filteredRows.length}
            featuredPartyFilter={featuredPartyFilter}
            onFeaturedPartyFilterChange={setFeaturedPartyFilter}
            featuredPgFilter={featuredPgFilter}
            onFeaturedPgFilterChange={setFeaturedPgFilter}
          />

          <SheetTable
            rows={filteredRows}
            months={FINANCIAL_MONTHS}
            productGroups={sheet1Pgs}
            viewMode={viewMode}
            density={density}
            selectedCell={selectedCell}
            onSelectCell={setSelectedCell}
            activeMonthKey={activeMonthKey}
            onSelectMonth={setActiveMonthKey}
          />

          <SheetStatusBar
            totalParties={kpiStats.totalParties}
            totalSalesLines={kpiStats.totalRepLines}
            selectedCell={selectedCell}
            onClearSelection={() => setSelectedCell(null)}
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* SHEET 2: PARTY PROJECTIONS PLANNER (3D MATRIX GRID)       */}
      {/* ========================================================= */}
      {activeTab === "party-planner" && (
        <div className="flex flex-col rounded-b-xl shadow-sm">
          <ProjectionsPlannerToolbar
            searchTerm={plannerSearch}
            onSearchChange={setPlannerSearch}
            selectedCity={plannerCity}
            onCityChange={setPlannerCity}
            availableCities={plannerCities}
            selectedYear={plannerYear}
            onYearChange={setPlannerYear}
            viewMode={plannerViewMode}
            onViewModeChange={setPlannerViewMode}
            density={plannerDensity}
            onDensityChange={setPlannerDensity}
            isEditMode={plannerEditMode}
            onToggleEditMode={() => setPlannerEditMode((prev) => !prev)}
            onResetDefaults={() => {
              setPlannerData(initialPlannerData);
              setPlannerModified(false);
            }}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportCSV={handleExportPlannerCSV}
            hasModifications={plannerModified}
            featuredPartyFilter={plannerPartyFilter}
            onFeaturedPartyFilterChange={setPlannerPartyFilter}
            featuredPgFilter={plannerPgFilter}
            onFeaturedPgFilterChange={setPlannerPgFilter}
          />

          <ProjectionsPlannerTable
            matrices={filteredPlannerData}
            productGroups={sheet2Pgs}
            viewMode={plannerViewMode}
            density={plannerDensity}
            isEditMode={plannerEditMode}
            selectedCell={selectedPlannerCell}
            onSelectCell={setSelectedPlannerCell}
            onUpdateMetric={handleUpdatePlannerMetric}
          />

          <ProjectionsPlannerStatusBar
            totalParties={filteredPlannerData.length}
            isEditMode={plannerEditMode}
            selectedCell={selectedPlannerCell}
            onClearSelection={() => setSelectedPlannerCell(null)}
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* SHEET 3: SALES REP PERFORMANCE TABLE                      */}
      {/* ========================================================= */}
      {activeTab === "rep-performance" && (
        <div className="flex flex-col rounded-b-xl shadow-sm">
          <RepPerformanceToolbar
            searchTerm={repPerfSearch}
            onSearchChange={setRepPerfSearch}
            selectedYear={repPerfYear}
            onYearChange={setRepPerfYear}
            activeMonthKey={repPerfActiveMonth}
            onActiveMonthChange={setRepPerfActiveMonth}
            months={FINANCIAL_MONTHS}
            viewMode={repPerfViewMode}
            onViewModeChange={setRepPerfViewMode}
            density={repPerfDensity}
            onDensityChange={setRepPerfDensity}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportCSV={handleExportRepPerfCSV}
            totalReps={repPerformanceRows.length}
            filteredReps={filteredRepPerfRows.length}
            featuredPgFilter={repPgFilter}
            onFeaturedPgFilterChange={setRepPgFilter}
          />

          <RepPerformanceTable
            rows={filteredRepPerfRows}
            months={FINANCIAL_MONTHS}
            productGroups={sheet3Pgs}
            viewMode={repPerfViewMode}
            density={repPerfDensity}
            selectedCell={selectedRepPerfCell}
            onSelectCell={setSelectedRepPerfCell}
            activeMonthKey={repPerfActiveMonth}
            onSelectMonth={setRepPerfActiveMonth}
          />

          <RepPerformanceStatusBar
            totalReps={filteredRepPerfRows.length}
            selectedCell={selectedRepPerfCell}
            onClearSelection={() => setSelectedRepPerfCell(null)}
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* SHEET 4: SALES REP PROJECTIONS PLANNER (3D REP MATRIX)    */}
      {/* ========================================================= */}
      {activeTab === "rep-planner" && (
        <div className="flex flex-col rounded-b-xl shadow-sm">
          <RepPlannerToolbar
            searchTerm={repPlannerSearch}
            onSearchChange={setRepPlannerSearch}
            selectedYear={repPlannerYear}
            onYearChange={setRepPlannerYear}
            viewMode={repPlannerViewMode}
            onViewModeChange={setRepPlannerViewMode}
            density={repPlannerDensity}
            onDensityChange={setRepPlannerDensity}
            isEditMode={repPlannerEditMode}
            onToggleEditMode={() => setRepPlannerEditMode((prev) => !prev)}
            onResetDefaults={() => {
              setRepPlannerData(initialRepPlannerData);
              setRepPlannerModified(false);
            }}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportCSV={handleExportRepPlannerCSV}
            hasModifications={repPlannerModified}
            featuredPgFilter={repPlannerPgFilter}
            onFeaturedPgFilterChange={setRepPlannerPgFilter}
          />

          <RepPlannerTable
            matrices={filteredRepPlannerData}
            productGroups={sheet4Pgs}
            viewMode={repPlannerViewMode}
            density={repPlannerDensity}
            isEditMode={repPlannerEditMode}
            selectedCell={selectedRepPlannerCell}
            onSelectCell={setSelectedRepPlannerCell}
            onUpdateMetric={handleUpdateRepPlannerMetric}
          />

          <RepPlannerStatusBar
            totalReps={filteredRepPlannerData.length}
            isEditMode={repPlannerEditMode}
            selectedCell={selectedRepPlannerCell}
            onClearSelection={() => setSelectedRepPlannerCell(null)}
          />
        </div>
      )}
    </div>
  );
}
