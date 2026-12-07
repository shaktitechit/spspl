"use client";

import React, { useState, useMemo, useCallback } from "react";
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
  useUpdatePartyProjectionConfigMutation,
  useUpdatePartyProjectionBlockMutation,
  useRemovePartyProjectionPartyMutation,
  useRemovePartyProjectionProductGroupMutation,
  useGetRepPerformanceReportQuery,
  useGetRepProjectionsMatrixQuery,
  useUpdateRepProjectionConfigMutation,
  useUpdateRepProjectionBlockMutation,
  useRemoveRepProjectionUserMutation,
  useRemoveRepProjectionProductGroupMutation,
  type ProjectionBlockCellUpdate,
} from "@/store/api";
import type {
  ProjectionMode,
  ProjectionDataType,
  ProjectionGstMode,
  GridDensity,
  SelectedCellInfo,
  ProductGroupColumn,
  ReportDateFilterPreset,
} from "./types/projectionsAchievements.types";
import {
  FINANCIAL_MONTHS,
  toggleMonthInFYOrder,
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
import {
  resolveDateFilterBounds,
  formatDateFilterSummary,
} from "./components/PerformanceDateFilter";
import { SheetTable } from "./components/SheetTable";
import { SheetStatusBar } from "./components/SheetStatusBar";
import { formatINR } from "./components/SheetCell";
import { AddProductGroupsModal } from "./components/AddProductGroupsModal";
import { ConfirmActionModal } from "./components/ConfirmActionModal";
import { ProjectionsPlannerToolbar } from "./projectionsPlanner/ProjectionsPlannerToolbar";
import { ProjectionsPlannerTable } from "./projectionsPlanner/ProjectionsPlannerTable";
import { ProjectionsPlannerStatusBar } from "./projectionsPlanner/ProjectionsPlannerStatusBar";
import { AddProjectionPartiesModal } from "./projectionsPlanner/AddProjectionPartiesModal";
import { RepPerformanceToolbar } from "./repPerformance/RepPerformanceToolbar";
import { RepPerformanceTable } from "./repPerformance/RepPerformanceTable";
import { RepPerformanceStatusBar } from "./repPerformance/RepPerformanceStatusBar";
import { RepPlannerToolbar } from "./repPlanner/RepPlannerToolbar";
import { RepPlannerTable } from "./repPlanner/RepPlannerTable";
import { RepPlannerStatusBar } from "./repPlanner/RepPlannerStatusBar";
import { AddRepUsersModal } from "./repPlanner/AddRepUsersModal";
import {
  exportPartyPerformanceExcel,
  exportPartyProjectionsExcel,
  exportRepPerformanceExcel,
  exportRepProjectionsExcel,
} from "./export";
import { toast } from "@/lib/toast";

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

interface ConfirmDialogState {
  title: string;
  description: string;
  note?: string;
  confirmLabel: string;
  confirmingLabel?: string;
  tone: "danger" | "warning";
  onConfirm: () => void | Promise<void>;
}

export default function ProjectionsAchievementsPage({
  role,
}: ProjectionsAchievementsPageProps) {
  const roleLabel = ROLE_LABELS[role] ?? role;

  // Active Sheet Tab among the 4 workbook sheets
  const [activeTab, setActiveTab] = useState<ActiveSheetTab>("party-performance");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // In-app confirmation modal state (replaces browser window.confirm)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(
    null,
  );
  const [isConfirmSubmitting, setIsConfirmSubmitting] = useState(false);

  const handleCloseConfirmDialog = useCallback(() => {
    if (isConfirmSubmitting) return;
    setConfirmDialog(null);
  }, [isConfirmSubmitting]);

  const handleConfirmDialogAction = useCallback(async () => {
    if (!confirmDialog) return;
    setIsConfirmSubmitting(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setIsConfirmSubmitting(false);
    }
  }, [confirmDialog]);

  // ==========================================
  // SHEET 1: PARTY PERFORMANCE (PARTY × REP × MONTH)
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
  const [selectedCell, setSelectedCell] = useState<SelectedCellInfo | null>(null);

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
      },
      { skip: activeTab !== "party-performance" },
    );

  const partyPerfMode: ProjectionMode =
    partyPerfApiData?.projectionMode ?? "value";
  const partyPerfDataType: ProjectionDataType =
    partyPerfApiData?.dataType ?? "approved";
  const partyPerfGstMode: ProjectionGstMode =
    partyPerfApiData?.gstMode ?? "with_gst";

  const allRows = useMemo(() => {
    return partyPerfApiData?.rows || [];
  }, [partyPerfApiData]);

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
  // SHEET 2: PARTY PROJECTIONS PLANNER (PARTY × MONTH × GROUP 3D)
  // ==========================================
  const [plannerSearch, setPlannerSearch] = useState("");
  const [plannerCity, setPlannerCity] = useState("all");
  const [plannerYear, setPlannerYear] = useState("2026-2027");
  const [plannerDensity, setPlannerDensity] = useState<GridDensity>("compact");
  const [selectedPlannerCell, setSelectedPlannerCell] =
    useState<SelectedPlannerCellInfo | null>(null);

  // Per-Party Block Edit State & Add/Remove Parties/PGs State
  const [editingPartyId, setEditingPartyId] = useState<string | null>(null);
  const [partyDraftValues, setPartyDraftValues] = useState<
    Record<string, Record<string, number>>
  >({});
  const [isAddPartiesModalOpen, setIsAddPartiesModalOpen] = useState(false);
  const [isAddPartyPgsModalOpen, setIsAddPartyPgsModalOpen] = useState(false);
  const [removingPartyId, setRemovingPartyId] = useState<string | null>(null);
  const [removingPartyPgId, setRemovingPartyPgId] = useState<string | null>(
    null,
  );

  const { data: partyPlannerApiData, isFetching: isPartyPlannerFetching } =
    useGetPartyProjectionsMatrixQuery(
      {
        financialYear: plannerYear,
        city: plannerCity,
        search: plannerSearch,
      },
      { skip: activeTab !== "party-planner" },
    );

  const [updatePartyConfig, { isLoading: isUpdatingPartyMode }] =
    useUpdatePartyProjectionConfigMutation();
  const [updatePartyBlock, { isLoading: isSavingPartyBlock }] =
    useUpdatePartyProjectionBlockMutation();
  const [removePartyProjection] = useRemovePartyProjectionPartyMutation();
  const [removePartyProductGroup] =
    useRemovePartyProjectionProductGroupMutation();

  const partyPlannerMode: ProjectionMode =
    partyPlannerApiData?.projectionMode ?? "value";
  const partyPlannerDataType: ProjectionDataType =
    partyPlannerApiData?.dataType ?? "approved";
  const partyPlannerGstMode: ProjectionGstMode =
    partyPlannerApiData?.gstMode ?? "with_gst";

  const plannerData = useMemo(() => {
    return partyPlannerApiData?.matrices || [];
  }, [partyPlannerApiData]);

  const plannerCities = useMemo(() => {
    const set = new Set<string>();
    plannerData.forEach((p) => {
      if (p.city) set.add(p.city);
    });
    return Array.from(set).sort();
  }, [plannerData]);

  const filteredPlannerData = useMemo(() => {
    const q = plannerSearch.trim().toLowerCase();

    return plannerData.filter((p) => {
      if (plannerCity !== "all" && p.city !== plannerCity) return false;
      if (q) {
        const matchName = p.partyName.toLowerCase().includes(q);
        const matchCity = p.city.toLowerCase().includes(q);
        if (!matchName && !matchCity) return false;
      }
      return true;
    });
  }, [plannerData, plannerSearch, plannerCity]);

  const handleRemoveParty = useCallback(
    (partyMat: Party3DProjectionMatrix) => {
      setConfirmDialog({
        title: "Remove party from projections?",
        description: `Remove "${partyMat.partyName}" from FY ${plannerYear} Party Projections and Party Performance?`,
        note: "Saved targets will be preserved and restored automatically if you re-add this party later.",
        confirmLabel: "Remove Party",
        confirmingLabel: "Removing…",
        tone: "danger",
        onConfirm: async () => {
          setRemovingPartyId(partyMat.partyId);
          try {
            await removePartyProjection({
              financialYear: plannerYear,
              partyId: partyMat.partyId,
            }).unwrap();
            if (editingPartyId === partyMat.partyId) {
              setEditingPartyId(null);
              setPartyDraftValues({});
            }
            setSelectedPlannerCell((prev) =>
              prev?.partyId === partyMat.partyId ? null : prev,
            );
          } catch {
            // mutationToastMiddleware surfaces API error toast
          } finally {
            setRemovingPartyId(null);
          }
        },
      });
    },
    [plannerYear, removePartyProjection, editingPartyId],
  );

  const handleRemovePartyProductGroup = useCallback(
    (pg: ProductGroupColumn) => {
      setConfirmDialog({
        title: "Remove product group column?",
        description: `Remove "${pg.label}" column from FY ${plannerYear} Party Projections and Party Performance?`,
        note: "Any saved targets in this column will be preserved if you re-add it later.",
        confirmLabel: "Remove Column",
        confirmingLabel: "Removing…",
        tone: "danger",
        onConfirm: async () => {
          setRemovingPartyPgId(pg.id);
          try {
            await removePartyProductGroup({
              financialYear: plannerYear,
              productGroupId: pg.id,
            }).unwrap();
            setSelectedPlannerCell((prev) =>
              prev?.productGroupId === pg.id ? null : prev,
            );
          } catch {
            // mutationToastMiddleware surfaces API error toast
          } finally {
            setRemovingPartyPgId(null);
          }
        },
      });
    },
    [plannerYear, removePartyProductGroup],
  );

  const activeEditingParty = useMemo(
    () => plannerData.find((p) => p.partyId === editingPartyId) || null,
    [plannerData, editingPartyId],
  );

  const partyDirtyCellKeys = useMemo(() => {
    const dirty = new Set<string>();
    if (!activeEditingParty) return dirty;

    activeEditingParty.months.forEach((mRow) => {
      const mDraft = partyDraftValues[mRow.monthKey];
      if (!mDraft) return;
      Object.entries(mDraft).forEach(([pgId, draftAmt]) => {
        const savedCell = mRow.productGroups[pgId] || { quantity: 0, value: 0 };
        const savedAmt =
          partyPlannerMode === "value" ? savedCell.value : savedCell.quantity;
        if (draftAmt !== savedAmt) {
          dirty.add(`${mRow.monthKey}::${pgId}`);
        }
      });
    });

    return dirty;
  }, [activeEditingParty, partyDraftValues, partyPlannerMode]);

  const handleStartEditPartyBlock = useCallback(
    (partyMat: Party3DProjectionMatrix) => {
      const openBlock = () => {
        const initialDraft: Record<string, Record<string, number>> = {};
        partyMat.months.forEach((mRow) => {
          const pgDraft: Record<string, number> = {};
          Object.entries(mRow.productGroups).forEach(([pgId, cell]) => {
            pgDraft[pgId] =
              partyPlannerMode === "value" ? cell.value : cell.quantity;
          });
          initialDraft[mRow.monthKey] = pgDraft;
        });

        setEditingPartyId(partyMat.partyId);
        setPartyDraftValues(initialDraft);
      };

      if (
        editingPartyId &&
        editingPartyId !== partyMat.partyId &&
        partyDirtyCellKeys.size > 0
      ) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${partyDirtyCellKeys.size} unsaved change(s) for "${activeEditingParty?.partyName || "the current party"}". Discard them and edit "${partyMat.partyName}"?`,
          confirmLabel: "Discard & Switch",
          tone: "warning",
          onConfirm: openBlock,
        });
        return;
      }

      openBlock();
    },
    [
      editingPartyId,
      partyDirtyCellKeys.size,
      activeEditingParty?.partyName,
      partyPlannerMode,
    ],
  );

  const handlePartyDraftCellChange = useCallback(
    (monthKey: string, productGroupId: string, newAmount: number) => {
      setPartyDraftValues((prev) => ({
        ...prev,
        [monthKey]: {
          ...(prev[monthKey] || {}),
          [productGroupId]: newAmount,
        },
      }));
    },
    [],
  );

  const handleCancelPartyBlock = useCallback(() => {
    setEditingPartyId(null);
    setPartyDraftValues({});
  }, []);

  const handleSavePartyBlock = useCallback(async () => {
    if (!editingPartyId || partyDirtyCellKeys.size === 0) return;

    const cells: ProjectionBlockCellUpdate[] = [];
    partyDirtyCellKeys.forEach((key) => {
      const [monthKey, productGroupId] = key.split("::");
      const amount = partyDraftValues[monthKey]?.[productGroupId] ?? 0;
      cells.push(
        partyPlannerMode === "value"
          ? { monthKey, productGroupId, value: amount }
          : { monthKey, productGroupId, quantity: amount },
      );
    });

    try {
      await updatePartyBlock({
        financialYear: plannerYear,
        partyId: editingPartyId,
        projectionMode: partyPlannerMode,
        cells,
      }).unwrap();
      setEditingPartyId(null);
      setPartyDraftValues({});
    } catch {
      // Keep edit mode & draft open on failure; mutationToastMiddleware shows error toast
    }
  }, [
    editingPartyId,
    partyDirtyCellKeys,
    partyDraftValues,
    partyPlannerMode,
    plannerYear,
    updatePartyBlock,
  ]);

  const handlePartyModeChange = useCallback(
    async (newMode: ProjectionMode) => {
      if (newMode === partyPlannerMode) return;
      const applySwitch = async () => {
        setEditingPartyId(null);
        setPartyDraftValues({});
        await updatePartyConfig({
          financialYear: plannerYear,
          projectionMode: newMode,
        });
      };

      if (editingPartyId && partyDirtyCellKeys.size > 0) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${partyDirtyCellKeys.size} unsaved change(s) for "${activeEditingParty?.partyName || "the active party"}". Discard them and switch projection mode?`,
          confirmLabel: "Discard & Switch",
          confirmingLabel: "Switching…",
          tone: "warning",
          onConfirm: applySwitch,
        });
        return;
      }
      await applySwitch();
    },
    [
      partyPlannerMode,
      editingPartyId,
      partyDirtyCellKeys.size,
      activeEditingParty?.partyName,
      plannerYear,
      updatePartyConfig,
    ],
  );

  const handlePartyDataTypeChange = useCallback(
    async (newDataType: ProjectionDataType) => {
      if (newDataType === partyPlannerDataType) return;
      await updatePartyConfig({
        financialYear: plannerYear,
        dataType: newDataType,
      });
    },
    [partyPlannerDataType, plannerYear, updatePartyConfig],
  );

  const handlePartyGstModeChange = useCallback(
    async (newGstMode: ProjectionGstMode) => {
      if (newGstMode === partyPlannerGstMode) return;
      await updatePartyConfig({
        financialYear: plannerYear,
        gstMode: newGstMode,
      });
    },
    [partyPlannerGstMode, plannerYear, updatePartyConfig],
  );

  const handlePlannerYearChange = useCallback(
    (newYear: string) => {
      if (newYear === plannerYear) return;
      const applyYear = () => {
        setEditingPartyId(null);
        setPartyDraftValues({});
        setPlannerYear(newYear);
      };

      if (editingPartyId && partyDirtyCellKeys.size > 0) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${partyDirtyCellKeys.size} unsaved projection change(s). Discard them and switch to FY ${newYear}?`,
          confirmLabel: "Discard & Switch",
          tone: "warning",
          onConfirm: applyYear,
        });
        return;
      }
      applyYear();
    },
    [plannerYear, editingPartyId, partyDirtyCellKeys.size],
  );

  const plannerKpiStats = useMemo(() => {
    let totalVal = 0;
    let totalQty = 0;

    filteredPlannerData.forEach((p) => {
      let partyVal = p.annualTotal.totalValue;
      let partyQty = p.annualTotal.totalQuantity;

      if (editingPartyId && p.partyId === editingPartyId) {
        p.months.forEach((mRow) => {
          const mDraft = partyDraftValues[mRow.monthKey];
          if (!mDraft) return;
          Object.entries(mDraft).forEach(([pgId, draftAmt]) => {
            const saved = mRow.productGroups[pgId] || { quantity: 0, value: 0 };
            if (partyPlannerMode === "value") {
              partyVal += draftAmt - saved.value;
            } else {
              partyQty += draftAmt - saved.quantity;
            }
          });
        });
      }

      totalVal += partyVal;
      totalQty += partyQty;
    });

    return {
      totalVal,
      totalQty,
      partiesCount: filteredPlannerData.length,
    };
  }, [filteredPlannerData, editingPartyId, partyDraftValues, partyPlannerMode]);

  // ==========================================
  // SHEET 3: SALES REP PERFORMANCE (REP × MONTH × PRODUCT GROUPS)
  // ==========================================
  const [repPerfSearch, setRepPerfSearch] = useState("");
  const [repPerfYear, setRepPerfYear] = useState("2026-2027");
  const [repPerfDateFilter, setRepPerfDateFilter] =
    useState<ReportDateFilterPreset>("all");
  const [repPerfCustomDateFrom, setRepPerfCustomDateFrom] = useState("");
  const [repPerfCustomDateTo, setRepPerfCustomDateTo] = useState("");
  const [repPerfSelectedMonths, setRepPerfSelectedMonths] = useState<string[]>([]);
  const [repPerfDensity, setRepPerfDensity] = useState<GridDensity>("compact");
  const [selectedRepPerfCell, setSelectedRepPerfCell] =
    useState<SelectedCellInfo | null>(null);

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
      },
      { skip: activeTab !== "rep-performance" },
    );

  const repPerfMode: ProjectionMode = repPerfApiData?.projectionMode ?? "value";
  const repPerfDataType: ProjectionDataType =
    repPerfApiData?.dataType ?? "approved";
  const repPerfGstMode: ProjectionGstMode =
    repPerfApiData?.gstMode ?? "with_gst";

  const repPerformanceRows = useMemo(() => {
    return repPerfApiData?.rows || [];
  }, [repPerfApiData]);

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

  // ==========================================
  // SHEET 4: SALES REP PROJECTIONS PLANNER (REP × MONTH × GROUP 3D)
  // ==========================================
  const [repPlannerSearch, setRepPlannerSearch] = useState("");
  const [repPlannerYear, setRepPlannerYear] = useState("2026-2027");
  const [repPlannerDensity, setRepPlannerDensity] =
    useState<GridDensity>("compact");
  const [selectedRepPlannerCell, setSelectedRepPlannerCell] =
    useState<SelectedRepPlannerCellInfo | null>(null);

  // Per-Rep Block Edit State & Add/Remove Users/PGs State
  const [editingRepId, setEditingRepId] = useState<string | null>(null);
  const [repDraftValues, setRepDraftValues] = useState<
    Record<string, Record<string, number>>
  >({});
  const [isAddRepUsersModalOpen, setIsAddRepUsersModalOpen] = useState(false);
  const [isAddRepPgsModalOpen, setIsAddRepPgsModalOpen] = useState(false);
  const [removingRepId, setRemovingRepId] = useState<string | null>(null);
  const [removingRepPgId, setRemovingRepPgId] = useState<string | null>(null);

  const { data: repPlannerApiData, isFetching: isRepPlannerFetching } =
    useGetRepProjectionsMatrixQuery(
      {
        financialYear: repPlannerYear,
        search: repPlannerSearch,
      },
      { skip: activeTab !== "rep-planner" },
    );

  const [updateRepConfig, { isLoading: isUpdatingRepMode }] =
    useUpdateRepProjectionConfigMutation();
  const [updateRepBlock, { isLoading: isSavingRepBlock }] =
    useUpdateRepProjectionBlockMutation();
  const [removeRepUser] = useRemoveRepProjectionUserMutation();
  const [removeRepProductGroup] = useRemoveRepProjectionProductGroupMutation();

  const repPlannerMode: ProjectionMode =
    repPlannerApiData?.projectionMode ?? "value";
  const repPlannerDataType: ProjectionDataType =
    repPlannerApiData?.dataType ?? "approved";
  const repPlannerGstMode: ProjectionGstMode =
    repPlannerApiData?.gstMode ?? "with_gst";

  const repPlannerData = useMemo(() => {
    return repPlannerApiData?.matrices || [];
  }, [repPlannerApiData]);

  const filteredRepPlannerData = useMemo(() => {
    const q = repPlannerSearch.trim().toLowerCase();
    if (!q) return repPlannerData;
    return repPlannerData.filter(
      (r) =>
        r.repName.toLowerCase().includes(q) ||
        (r.department || "").toLowerCase().includes(q) ||
        (r.email || "").toLowerCase().includes(q),
    );
  }, [repPlannerData, repPlannerSearch]);

  const handleRemoveRepUser = useCallback(
    (repMat: Rep3DProjectionMatrix) => {
      setConfirmDialog({
        title: "Remove user from projections?",
        description: `Remove "${repMat.repName}" from FY ${repPlannerYear} Sales Rep Projections and Sales Rep Performance?`,
        note: "Saved targets will be preserved and restored automatically if you re-add this user later.",
        confirmLabel: "Remove User",
        confirmingLabel: "Removing…",
        tone: "danger",
        onConfirm: async () => {
          setRemovingRepId(repMat.repId);
          try {
            await removeRepUser({
              financialYear: repPlannerYear,
              repId: repMat.repId,
            }).unwrap();
            if (editingRepId === repMat.repId) {
              setEditingRepId(null);
              setRepDraftValues({});
            }
            setSelectedRepPlannerCell((prev) =>
              prev?.repId === repMat.repId ? null : prev,
            );
          } catch {
            // mutationToastMiddleware surfaces API error toast
          } finally {
            setRemovingRepId(null);
          }
        },
      });
    },
    [repPlannerYear, removeRepUser, editingRepId],
  );

  const handleRemoveRepProductGroup = useCallback(
    (pg: ProductGroupColumn) => {
      setConfirmDialog({
        title: "Remove product group column?",
        description: `Remove "${pg.label}" column from FY ${repPlannerYear} Sales Rep Projections and Sales Rep Performance?`,
        note: "Any saved targets in this column will be preserved if you re-add it later.",
        confirmLabel: "Remove Column",
        confirmingLabel: "Removing…",
        tone: "danger",
        onConfirm: async () => {
          setRemovingRepPgId(pg.id);
          try {
            await removeRepProductGroup({
              financialYear: repPlannerYear,
              productGroupId: pg.id,
            }).unwrap();
            setSelectedRepPlannerCell((prev) =>
              prev?.productGroupId === pg.id ? null : prev,
            );
          } catch {
            // mutationToastMiddleware surfaces API error toast
          } finally {
            setRemovingRepPgId(null);
          }
        },
      });
    },
    [repPlannerYear, removeRepProductGroup],
  );

  const activeEditingRep = useMemo(
    () => repPlannerData.find((r) => r.repId === editingRepId) || null,
    [repPlannerData, editingRepId],
  );

  const repDirtyCellKeys = useMemo(() => {
    const dirty = new Set<string>();
    if (!activeEditingRep) return dirty;

    activeEditingRep.months.forEach((mRow) => {
      const mDraft = repDraftValues[mRow.monthKey];
      if (!mDraft) return;
      Object.entries(mDraft).forEach(([pgId, draftAmt]) => {
        const savedCell = mRow.productGroups[pgId] || { quantity: 0, value: 0 };
        const savedAmt =
          repPlannerMode === "value" ? savedCell.value : savedCell.quantity;
        if (draftAmt !== savedAmt) {
          dirty.add(`${mRow.monthKey}::${pgId}`);
        }
      });
    });

    return dirty;
  }, [activeEditingRep, repDraftValues, repPlannerMode]);

  const handleStartEditRepBlock = useCallback(
    (repMat: Rep3DProjectionMatrix) => {
      const openBlock = () => {
        const initialDraft: Record<string, Record<string, number>> = {};
        repMat.months.forEach((mRow) => {
          const pgDraft: Record<string, number> = {};
          Object.entries(mRow.productGroups).forEach(([pgId, cell]) => {
            pgDraft[pgId] =
              repPlannerMode === "value" ? cell.value : cell.quantity;
          });
          initialDraft[mRow.monthKey] = pgDraft;
        });

        setEditingRepId(repMat.repId);
        setRepDraftValues(initialDraft);
      };

      if (
        editingRepId &&
        editingRepId !== repMat.repId &&
        repDirtyCellKeys.size > 0
      ) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${repDirtyCellKeys.size} unsaved change(s) for "${activeEditingRep?.repName || "the current rep"}". Discard them and edit "${repMat.repName}"?`,
          confirmLabel: "Discard & Switch",
          tone: "warning",
          onConfirm: openBlock,
        });
        return;
      }

      openBlock();
    },
    [
      editingRepId,
      repDirtyCellKeys.size,
      activeEditingRep?.repName,
      repPlannerMode,
    ],
  );

  const handleRepDraftCellChange = useCallback(
    (monthKey: string, productGroupId: string, newAmount: number) => {
      setRepDraftValues((prev) => ({
        ...prev,
        [monthKey]: {
          ...(prev[monthKey] || {}),
          [productGroupId]: newAmount,
        },
      }));
    },
    [],
  );

  const handleCancelRepBlock = useCallback(() => {
    setEditingRepId(null);
    setRepDraftValues({});
  }, []);

  const handleSaveRepBlock = useCallback(async () => {
    if (!editingRepId || repDirtyCellKeys.size === 0) return;

    const cells: ProjectionBlockCellUpdate[] = [];
    repDirtyCellKeys.forEach((key) => {
      const [monthKey, productGroupId] = key.split("::");
      const amount = repDraftValues[monthKey]?.[productGroupId] ?? 0;
      cells.push(
        repPlannerMode === "value"
          ? { monthKey, productGroupId, value: amount }
          : { monthKey, productGroupId, quantity: amount },
      );
    });

    try {
      await updateRepBlock({
        financialYear: repPlannerYear,
        repId: editingRepId,
        projectionMode: repPlannerMode,
        cells,
      }).unwrap();
      setEditingRepId(null);
      setRepDraftValues({});
    } catch {
      // Keep edit mode & draft open on failure; mutationToastMiddleware shows error toast
    }
  }, [
    editingRepId,
    repDirtyCellKeys,
    repDraftValues,
    repPlannerMode,
    repPlannerYear,
    updateRepBlock,
  ]);

  const handleRepModeChange = useCallback(
    async (newMode: ProjectionMode) => {
      if (newMode === repPlannerMode) return;
      const applySwitch = async () => {
        setEditingRepId(null);
        setRepDraftValues({});
        await updateRepConfig({
          financialYear: repPlannerYear,
          projectionMode: newMode,
        });
      };

      if (editingRepId && repDirtyCellKeys.size > 0) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${repDirtyCellKeys.size} unsaved change(s) for "${activeEditingRep?.repName || "the active rep"}". Discard them and switch projection mode?`,
          confirmLabel: "Discard & Switch",
          confirmingLabel: "Switching…",
          tone: "warning",
          onConfirm: applySwitch,
        });
        return;
      }
      await applySwitch();
    },
    [
      repPlannerMode,
      editingRepId,
      repDirtyCellKeys.size,
      activeEditingRep?.repName,
      repPlannerYear,
      updateRepConfig,
    ],
  );

  const handleRepDataTypeChange = useCallback(
    async (newDataType: ProjectionDataType) => {
      if (newDataType === repPlannerDataType) return;
      await updateRepConfig({
        financialYear: repPlannerYear,
        dataType: newDataType,
      });
    },
    [repPlannerDataType, repPlannerYear, updateRepConfig],
  );

  const handleRepGstModeChange = useCallback(
    async (newGstMode: ProjectionGstMode) => {
      if (newGstMode === repPlannerGstMode) return;
      await updateRepConfig({
        financialYear: repPlannerYear,
        gstMode: newGstMode,
      });
    },
    [repPlannerGstMode, repPlannerYear, updateRepConfig],
  );

  const handleRepPlannerYearChange = useCallback(
    (newYear: string) => {
      if (newYear === repPlannerYear) return;
      const applyYear = () => {
        setEditingRepId(null);
        setRepDraftValues({});
        setRepPlannerYear(newYear);
      };

      if (editingRepId && repDirtyCellKeys.size > 0) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${repDirtyCellKeys.size} unsaved projection change(s). Discard them and switch to FY ${newYear}?`,
          confirmLabel: "Discard & Switch",
          tone: "warning",
          onConfirm: applyYear,
        });
        return;
      }
      applyYear();
    },
    [repPlannerYear, editingRepId, repDirtyCellKeys.size],
  );

  const repPlannerKpiStats = useMemo(() => {
    let totalVal = 0;
    let totalQty = 0;

    filteredRepPlannerData.forEach((r) => {
      let repVal = r.annualTotal.totalValue;
      let repQty = r.annualTotal.totalQuantity;

      if (editingRepId && r.repId === editingRepId) {
        r.months.forEach((mRow) => {
          const mDraft = repDraftValues[mRow.monthKey];
          if (!mDraft) return;
          Object.entries(mDraft).forEach(([pgId, draftAmt]) => {
            const saved = mRow.productGroups[pgId] || { quantity: 0, value: 0 };
            if (repPlannerMode === "value") {
              repVal += draftAmt - saved.value;
            } else {
              repQty += draftAmt - saved.quantity;
            }
          });
        });
      }

      totalVal += repVal;
      totalQty += repQty;
    });

    return {
      totalVal,
      totalQty,
      repsCount: filteredRepPlannerData.length,
    };
  }, [filteredRepPlannerData, editingRepId, repDraftValues, repPlannerMode]);

  // Tab switch guard for unsaved draft changes
  const handleTabChange = useCallback(
    (nextTab: ActiveSheetTab) => {
      if (nextTab === activeTab) return;
      const switchTab = () => {
        setEditingPartyId(null);
        setPartyDraftValues({});
        setEditingRepId(null);
        setRepDraftValues({});
        setActiveTab(nextTab);
      };

      if (activeTab === "party-planner" && editingPartyId && partyDirtyCellKeys.size > 0) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${partyDirtyCellKeys.size} unsaved change(s) in Party Projections. Discard and switch sheets?`,
          confirmLabel: "Discard & Switch",
          tone: "warning",
          onConfirm: switchTab,
        });
        return;
      }
      if (activeTab === "rep-planner" && editingRepId && repDirtyCellKeys.size > 0) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${repDirtyCellKeys.size} unsaved change(s) in Sales Rep Projections. Discard and switch sheets?`,
          confirmLabel: "Discard & Switch",
          tone: "warning",
          onConfirm: switchTab,
        });
        return;
      }
      switchTab();
    },
    [
      activeTab,
      editingPartyId,
      partyDirtyCellKeys.size,
      editingRepId,
      repDirtyCellKeys.size,
    ],
  );

  // ==========================================
  // TRACKED PRODUCT GROUPS PER SCOPE (INDEPENDENT FOR PARTY VS REP)
  // ==========================================
  const sheet1Pgs = useMemo<ProductGroupColumn[]>(
    () => partyPerfApiData?.productGroups || [],
    [partyPerfApiData],
  );

  const sheet2Pgs = useMemo<ProductGroupColumn[]>(
    () => partyPlannerApiData?.productGroups || [],
    [partyPlannerApiData],
  );

  const sheet3Pgs = useMemo<ProductGroupColumn[]>(
    () => repPerfApiData?.productGroups || [],
    [repPerfApiData],
  );

  const sheet4Pgs = useMemo<ProductGroupColumn[]>(
    () => repPlannerApiData?.productGroups || [],
    [repPlannerApiData],
  );

  const activeTabPgsCount = useMemo(() => {
    switch (activeTab) {
      case "party-performance":
        return sheet1Pgs.length;
      case "party-planner":
        return sheet2Pgs.length;
      case "rep-performance":
        return sheet3Pgs.length;
      case "rep-planner":
        return sheet4Pgs.length;
    }
  }, [activeTab, sheet1Pgs.length, sheet2Pgs.length, sheet3Pgs.length, sheet4Pgs.length]);

  // ==========================================
  // STYLED EXCEL (.XLSX) EXPORT HANDLERS (ALL 4 SHEETS)
  // ==========================================
  const handleExportPartyPerfExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportPartyPerformanceExcel({
        rows: filteredRows,
        months: FINANCIAL_MONTHS,
        productGroups: sheet1Pgs,
        financialYear: selectedYear,
        projectionMode: partyPerfMode,
        dataType: partyPerfDataType,
        gstMode: partyPerfGstMode,
        selectedMonths,
        selectedCity,
        selectedRep,
        dateFilterLabel: formatDateFilterSummary(
          partyDateFilter,
          partyCustomDateFrom,
          partyCustomDateTo,
          partyPerfDataType,
        ),
      });
    } catch {
      toast.error("Failed to export Party Performance to Excel.");
    } finally {
      setIsExportingExcel(false);
    }
  }, [
    filteredRows,
    sheet1Pgs,
    selectedYear,
    partyPerfMode,
    partyPerfDataType,
    partyPerfGstMode,
    selectedMonths,
    selectedCity,
    selectedRep,
    partyDateFilter,
    partyCustomDateFrom,
    partyCustomDateTo,
  ]);

  const handleExportPartyPlannerExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportPartyProjectionsExcel({
        matrices: filteredPlannerData,
        productGroups: sheet2Pgs,
        financialYear: plannerYear,
        projectionMode: partyPlannerMode,
        dataType: partyPlannerDataType,
        gstMode: partyPlannerGstMode,
        selectedCity: plannerCity,
      });
    } catch {
      toast.error("Failed to export Party Projections to Excel.");
    } finally {
      setIsExportingExcel(false);
    }
  }, [
    filteredPlannerData,
    sheet2Pgs,
    plannerYear,
    partyPlannerMode,
    partyPlannerDataType,
    partyPlannerGstMode,
    plannerCity,
  ]);

  const handleExportRepPerfExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportRepPerformanceExcel({
        rows: filteredRepPerfRows,
        months: FINANCIAL_MONTHS,
        productGroups: sheet3Pgs,
        financialYear: repPerfYear,
        projectionMode: repPerfMode,
        dataType: repPerfDataType,
        gstMode: repPerfGstMode,
        selectedMonths: repPerfSelectedMonths,
        dateFilterLabel: formatDateFilterSummary(
          repPerfDateFilter,
          repPerfCustomDateFrom,
          repPerfCustomDateTo,
          repPerfDataType,
        ),
      });
    } catch {
      toast.error("Failed to export Sales Rep Performance to Excel.");
    } finally {
      setIsExportingExcel(false);
    }
  }, [
    filteredRepPerfRows,
    sheet3Pgs,
    repPerfYear,
    repPerfMode,
    repPerfDataType,
    repPerfGstMode,
    repPerfSelectedMonths,
    repPerfDateFilter,
    repPerfCustomDateFrom,
    repPerfCustomDateTo,
  ]);

  const handleExportRepPlannerExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportRepProjectionsExcel({
        matrices: filteredRepPlannerData,
        productGroups: sheet4Pgs,
        financialYear: repPlannerYear,
        projectionMode: repPlannerMode,
        dataType: repPlannerDataType,
        gstMode: repPlannerGstMode,
      });
    } catch {
      toast.error("Failed to export Sales Rep Projections to Excel.");
    } finally {
      setIsExportingExcel(false);
    }
  }, [
    filteredRepPlannerData,
    sheet4Pgs,
    repPlannerYear,
    repPlannerMode,
    repPlannerDataType,
    repPlannerGstMode,
  ]);

  // Quick summary stats for top KPI cards (mode-aware)
  const activeKpis = useMemo(() => {
    switch (activeTab) {
      case "party-performance":
        return {
          mode: partyPerfMode,
          revenueLabel: "Total Revenue",
          revenue: kpiStats.totalRevenue,
          volumeLabel: "Total Volume",
          volume: kpiStats.totalQty,
          entityLabel: "Parties / Reps",
          entityValue: `${kpiStats.totalParties} / ${kpiStats.totalRepLines}`,
        };
      case "party-planner":
        return {
          mode: partyPlannerMode,
          revenueLabel: "Planned Value",
          revenue: plannerKpiStats.totalVal,
          volumeLabel: "Planned Volume",
          volume: plannerKpiStats.totalQty,
          entityLabel: "Parties / Months",
          entityValue: `${plannerKpiStats.partiesCount} / 12 Months`,
        };
      case "rep-performance":
        return {
          mode: repPerfMode,
          revenueLabel: "Rep Total Revenue",
          revenue: repPerfKpiStats.totalRevenue,
          volumeLabel: "Rep Total Volume",
          volume: repPerfKpiStats.totalQty,
          entityLabel: "Active Reps",
          entityValue: `${repPerfKpiStats.repsCount} Representatives`,
        };
      case "rep-planner":
        return {
          mode: repPlannerMode,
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
    partyPerfMode,
    partyPlannerMode,
    repPerfMode,
    repPlannerMode,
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
                    `Party Performance Sheet (${partyPerfMode === "value" ? "Value Only" : "Quantity Only"}): Live commercial orders across all 12 financial months & dynamic product groups.`}
                  {activeTab === "party-planner" &&
                    "Party Projections Planner (3D): Configure Value or Qty basis and edit targets block-wise per party."}
                  {activeTab === "rep-performance" &&
                    `Sales Rep Performance Sheet (${repPerfMode === "value" ? "Value Only" : "Quantity Only"}): Track sales representative performance across 12 months & product groups.`}
                  {activeTab === "rep-planner" &&
                    "Sales Rep Projections Planner (3D): Configure Value or Qty basis and edit targets block-wise per sales representative."}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Metrics Cards (Mode-Aware: Shows Value OR Volume, not both) */}
          <div className="flex flex-wrap items-center gap-2">
            {activeKpis.mode === "value" ? (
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
            ) : (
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
            )}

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
            onClick={() => handleTabChange("party-performance")}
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
            onClick={() => handleTabChange("party-planner")}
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
            onClick={() => handleTabChange("rep-performance")}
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
            onClick={() => handleTabChange("rep-planner")}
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
          <span className="rounded bg-surface-muted px-2 py-0.5 text-slate-700 dark:text-slate-300 font-medium">
            {activeTabPgsCount}{" "}
            {activeTabPgsCount === 1 ? "Product Group" : "Product Groups"}
          </span>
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
            onGoToProjections={() => {
              setPlannerYear(selectedYear);
              handleTabChange("party-planner");
            }}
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
            productGroups={sheet1Pgs}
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
            onGoToAddParties={() => {
              setPlannerYear(selectedYear);
              handleTabChange("party-planner");
              setIsAddPartiesModalOpen(true);
            }}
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
            onYearChange={handlePlannerYearChange}
            projectionMode={partyPlannerMode}
            onProjectionModeChange={handlePartyModeChange}
            dataType={partyPlannerDataType}
            onDataTypeChange={handlePartyDataTypeChange}
            gstMode={partyPlannerGstMode}
            onGstModeChange={handlePartyGstModeChange}
            isUpdatingMode={isUpdatingPartyMode}
            density={plannerDensity}
            onDensityChange={setPlannerDensity}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportExcel={handleExportPartyPlannerExcel}
            isExporting={isExportingExcel}
            onOpenAddParties={() => setIsAddPartiesModalOpen(true)}
            onOpenAddProductGroups={() => setIsAddPartyPgsModalOpen(true)}
          />

          <ProjectionsPlannerTable
            matrices={filteredPlannerData}
            productGroups={sheet2Pgs}
            projectionMode={partyPlannerMode}
            density={plannerDensity}
            editingPartyId={editingPartyId}
            draftValues={partyDraftValues}
            dirtyCellKeys={partyDirtyCellKeys}
            isSavingBlock={isSavingPartyBlock}
            removingPartyId={removingPartyId}
            removingPgId={removingPartyPgId}
            financialYear={plannerYear}
            hasActiveFilters={
              plannerSearch.trim().length > 0 || plannerCity !== "all"
            }
            selectedCell={selectedPlannerCell}
            onSelectCell={setSelectedPlannerCell}
            onStartEditBlock={handleStartEditPartyBlock}
            onDraftCellChange={handlePartyDraftCellChange}
            onSaveBlock={handleSavePartyBlock}
            onCancelEditBlock={handleCancelPartyBlock}
            onRemoveParty={handleRemoveParty}
            onRemoveProductGroup={handleRemovePartyProductGroup}
            onOpenAddParties={() => setIsAddPartiesModalOpen(true)}
            onOpenAddProductGroups={() => setIsAddPartyPgsModalOpen(true)}
          />

          <ProjectionsPlannerStatusBar
            totalParties={filteredPlannerData.length}
            projectionMode={partyPlannerMode}
            editingPartyName={activeEditingParty?.partyName || null}
            dirtyCellCount={partyDirtyCellKeys.size}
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
            onGoToProjections={() => {
              setRepPlannerYear(repPerfYear);
              handleTabChange("rep-planner");
            }}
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
            productGroups={sheet3Pgs}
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
            onGoToAddUsers={() => {
              setRepPlannerYear(repPerfYear);
              handleTabChange("rep-planner");
              setIsAddRepUsersModalOpen(true);
            }}
          />

          <RepPerformanceStatusBar
            totalReps={filteredRepPerfRows.length}
            projectionMode={repPerfMode}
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
            onYearChange={handleRepPlannerYearChange}
            projectionMode={repPlannerMode}
            onProjectionModeChange={handleRepModeChange}
            dataType={repPlannerDataType}
            onDataTypeChange={handleRepDataTypeChange}
            gstMode={repPlannerGstMode}
            onGstModeChange={handleRepGstModeChange}
            isUpdatingMode={isUpdatingRepMode}
            density={repPlannerDensity}
            onDensityChange={setRepPlannerDensity}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onExportExcel={handleExportRepPlannerExcel}
            isExporting={isExportingExcel}
            onOpenAddUsers={() => setIsAddRepUsersModalOpen(true)}
            onOpenAddProductGroups={() => setIsAddRepPgsModalOpen(true)}
          />

          <RepPlannerTable
            matrices={filteredRepPlannerData}
            productGroups={sheet4Pgs}
            projectionMode={repPlannerMode}
            density={repPlannerDensity}
            editingRepId={editingRepId}
            draftValues={repDraftValues}
            dirtyCellKeys={repDirtyCellKeys}
            isSavingBlock={isSavingRepBlock}
            removingRepId={removingRepId}
            removingPgId={removingRepPgId}
            financialYear={repPlannerYear}
            hasActiveSearch={repPlannerSearch.trim().length > 0}
            selectedCell={selectedRepPlannerCell}
            onSelectCell={setSelectedRepPlannerCell}
            onStartEditBlock={handleStartEditRepBlock}
            onDraftCellChange={handleRepDraftCellChange}
            onSaveBlock={handleSaveRepBlock}
            onCancelEditBlock={handleCancelRepBlock}
            onRemoveRep={handleRemoveRepUser}
            onRemoveProductGroup={handleRemoveRepProductGroup}
            onOpenAddUsers={() => setIsAddRepUsersModalOpen(true)}
            onOpenAddProductGroups={() => setIsAddRepPgsModalOpen(true)}
          />

          <RepPlannerStatusBar
            totalReps={filteredRepPlannerData.length}
            projectionMode={repPlannerMode}
            editingRepName={activeEditingRep?.repName || null}
            dirtyCellCount={repDirtyCellKeys.size}
            selectedCell={selectedRepPlannerCell}
            onClearSelection={() => setSelectedRepPlannerCell(null)}
          />
        </div>
      )}

      {/* Add Parties Modal for Party Projections & Performance */}
      <AddProjectionPartiesModal
        isOpen={isAddPartiesModalOpen}
        financialYear={plannerYear}
        onClose={() => setIsAddPartiesModalOpen(false)}
      />

      {/* Add Product Groups Modal for Party Projections & Performance */}
      <AddProductGroupsModal
        isOpen={isAddPartyPgsModalOpen}
        scope="party"
        financialYear={plannerYear}
        onClose={() => setIsAddPartyPgsModalOpen(false)}
      />

      {/* Add Users Modal for Sales Rep Projections & Performance */}
      {isAddRepUsersModalOpen && (
        <AddRepUsersModal
          key={repPlannerYear}
          isOpen={isAddRepUsersModalOpen}
          financialYear={repPlannerYear}
          onClose={() => setIsAddRepUsersModalOpen(false)}
        />
      )}

      {/* Add Product Groups Modal for Sales Rep Projections & Performance */}
      <AddProductGroupsModal
        isOpen={isAddRepPgsModalOpen}
        scope="rep"
        financialYear={repPlannerYear}
        onClose={() => setIsAddRepPgsModalOpen(false)}
      />

      {/* In-app Confirmation Modal (replaces browser alert/confirm dialogs) */}
      <ConfirmActionModal
        isOpen={confirmDialog !== null}
        title={confirmDialog?.title ?? ""}
        description={confirmDialog?.description ?? ""}
        note={confirmDialog?.note}
        confirmLabel={confirmDialog?.confirmLabel}
        confirmingLabel={confirmDialog?.confirmingLabel}
        tone={confirmDialog?.tone}
        isLoading={isConfirmSubmitting}
        onClose={handleCloseConfirmDialog}
        onConfirm={handleConfirmDialogAction}
      />
    </div>
  );
}
