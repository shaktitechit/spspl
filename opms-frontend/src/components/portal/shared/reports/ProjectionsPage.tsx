"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Target, Compass } from "lucide-react";
import {
  useGetPartyProjectionsMatrixQuery,
  useUpdatePartyProjectionConfigMutation,
  useUpdatePartyProjectionBlockMutation,
  useRemovePartyProjectionPartyMutation,
  useRemovePartyProjectionProductGroupMutation,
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
  ProductGroupColumn,
} from "./types/projectionsAchievements.types";
import type {
  Party3DProjectionMatrix,
  SelectedPlannerCellInfo,
} from "./types/projectionsPlanner.types";
import type {
  SelectedRepPlannerCellInfo,
  Rep3DProjectionMatrix,
} from "./types/repReports.types";
import { AddProductGroupsModal } from "./components/AddProductGroupsModal";
import { ConfirmActionModal } from "./components/ConfirmActionModal";
import { ReportPageHeader, type ReportKpiSummary } from "./components/ReportPageHeader";
import { ProjectionsPlannerToolbar } from "./projectionsPlanner/ProjectionsPlannerToolbar";
import { ProjectionsPlannerTable } from "./projectionsPlanner/ProjectionsPlannerTable";
import { ProjectionsPlannerStatusBar } from "./projectionsPlanner/ProjectionsPlannerStatusBar";
import { AddProjectionPartiesModal } from "./projectionsPlanner/AddProjectionPartiesModal";
import { RepPlannerToolbar } from "./repPlanner/RepPlannerToolbar";
import { RepPlannerTable } from "./repPlanner/RepPlannerTable";
import { RepPlannerStatusBar } from "./repPlanner/RepPlannerStatusBar";
import { AddRepUsersModal } from "./repPlanner/AddRepUsersModal";
import {
  exportPartyProjectionsExcel,
  exportRepProjectionsExcel,
} from "./export";
import { toast } from "@/lib/toast";

export interface ProjectionsPageProps {
  portalHome: string;
  role: string;
}

export type ProjectionsSheetTab = "party-planner" | "rep-planner";

interface ConfirmDialogState {
  title: string;
  description: string;
  note?: string;
  confirmLabel: string;
  confirmingLabel?: string;
  tone: "danger" | "warning";
  onConfirm: () => void | Promise<void>;
}

function sheetFromQuery(sheetParam: string | null): ProjectionsSheetTab {
  return sheetParam === "rep" ? "rep-planner" : "party-planner";
}

function queryFromSheet(tab: ProjectionsSheetTab): "party" | "rep" {
  return tab === "rep-planner" ? "rep" : "party";
}

/** Projections workbook page containing Party Projections and Sales Rep Projections sheets. */
export default function ProjectionsPage({ role }: ProjectionsPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const sheetParam = searchParams.get("sheet");
  const yearParam = searchParams.get("year");
  const actionParam = searchParams.get("action");

  const [activeTab, setActiveTab] = useState<ProjectionsSheetTab>(() =>
    sheetFromQuery(sheetParam),
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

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
  // SHEET 1: PARTY PROJECTIONS PLANNER (PARTY × MONTH × GROUP 3D)
  // ==========================================
  const [plannerSearch, setPlannerSearch] = useState("");
  const [plannerCity, setPlannerCity] = useState("all");
  const [plannerYear, setPlannerYear] = useState(yearParam || "2026-2027");
  const [plannerDensity, setPlannerDensity] = useState<GridDensity>("compact");
  const [selectedPlannerCell, setSelectedPlannerCell] =
    useState<SelectedPlannerCellInfo | null>(null);

  const [editingPartyId, setEditingPartyId] = useState<string | null>(null);
  const [partyDraftValues, setPartyDraftValues] = useState<
    Record<string, Record<string, number>>
  >({});
  const [isAddPartiesModalOpen, setIsAddPartiesModalOpen] = useState(
    actionParam === "add-parties",
  );
  const [isAddPartyPgsModalOpen, setIsAddPartyPgsModalOpen] = useState(false);
  const [removingPartyId, setRemovingPartyId] = useState<string | null>(null);
  const [removingPartyPgId, setRemovingPartyPgId] = useState<string | null>(
    null,
  );

  // ==========================================
  // SHEET 2: SALES REP PROJECTIONS PLANNER (REP × MONTH × GROUP 3D)
  // ==========================================
  const [repPlannerSearch, setRepPlannerSearch] = useState("");
  const [repPlannerYear, setRepPlannerYear] = useState(
    yearParam || "2026-2027",
  );
  const [repPlannerDensity, setRepPlannerDensity] =
    useState<GridDensity>("compact");
  const [selectedRepPlannerCell, setSelectedRepPlannerCell] =
    useState<SelectedRepPlannerCellInfo | null>(null);

  const [editingRepId, setEditingRepId] = useState<string | null>(null);
  const [repDraftValues, setRepDraftValues] = useState<
    Record<string, Record<string, number>>
  >({});
  const [isAddRepUsersModalOpen, setIsAddRepUsersModalOpen] = useState(
    actionParam === "add-users",
  );
  const [isAddRepPgsModalOpen, setIsAddRepPgsModalOpen] = useState(false);
  const [removingRepId, setRemovingRepId] = useState<string | null>(null);
  const [removingRepPgId, setRemovingRepPgId] = useState<string | null>(null);

  // Sync active tab / year / modal when sidebar dropdown or cross-page link updates URL
  useEffect(() => {
    const nextTab = sheetFromQuery(sheetParam);
    setActiveTab(nextTab);
    if (yearParam) {
      if (nextTab === "party-planner") setPlannerYear(yearParam);
      if (nextTab === "rep-planner") setRepPlannerYear(yearParam);
    }
    if (actionParam === "add-parties") setIsAddPartiesModalOpen(true);
    if (actionParam === "add-users") setIsAddRepUsersModalOpen(true);
  }, [sheetParam, yearParam, actionParam]);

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

  const plannerData = useMemo(
    () => partyPlannerApiData?.matrices || [],
    [partyPlannerApiData],
  );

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
        description: `Remove "${partyMat.partyName}" from FY ${plannerYear} Party Projections and Party Achievements?`,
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
        description: `Remove "${pg.label}" column from FY ${plannerYear} Party Projections and Party Achievements?`,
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

  const repPlannerData = useMemo(
    () => repPlannerApiData?.matrices || [],
    [repPlannerApiData],
  );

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
        description: `Remove "${repMat.repName}" from FY ${repPlannerYear} Sales Rep Projections and Sales Rep Achievements?`,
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
        description: `Remove "${pg.label}" column from FY ${repPlannerYear} Sales Rep Projections and Sales Rep Achievements?`,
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

  const handleTabChange = useCallback(
    (nextTab: ProjectionsSheetTab) => {
      if (nextTab === activeTab) return;
      const switchTab = () => {
        setEditingPartyId(null);
        setPartyDraftValues({});
        setEditingRepId(null);
        setRepDraftValues({});
        setActiveTab(nextTab);
        router.replace(`${pathname}?sheet=${queryFromSheet(nextTab)}`, {
          scroll: false,
        });
      };

      if (
        activeTab === "party-planner" &&
        editingPartyId &&
        partyDirtyCellKeys.size > 0
      ) {
        setConfirmDialog({
          title: "Discard unsaved changes?",
          description: `You have ${partyDirtyCellKeys.size} unsaved change(s) in Party Projections. Discard and switch sheets?`,
          confirmLabel: "Discard & Switch",
          tone: "warning",
          onConfirm: switchTab,
        });
        return;
      }
      if (
        activeTab === "rep-planner" &&
        editingRepId &&
        repDirtyCellKeys.size > 0
      ) {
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
      pathname,
      router,
    ],
  );

  const partyPgs = useMemo<ProductGroupColumn[]>(
    () => partyPlannerApiData?.productGroups || [],
    [partyPlannerApiData],
  );
  const repPgs = useMemo<ProductGroupColumn[]>(
    () => repPlannerApiData?.productGroups || [],
    [repPlannerApiData],
  );
  const activeTabPgsCount =
    activeTab === "party-planner" ? partyPgs.length : repPgs.length;

  const handleExportPartyPlannerExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportPartyProjectionsExcel({
        matrices: filteredPlannerData,
        productGroups: partyPgs,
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
    partyPgs,
    plannerYear,
    partyPlannerMode,
    partyPlannerDataType,
    partyPlannerGstMode,
    plannerCity,
  ]);

  const handleExportRepPlannerExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      await exportRepProjectionsExcel({
        matrices: filteredRepPlannerData,
        productGroups: repPgs,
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
    repPgs,
    repPlannerYear,
    repPlannerMode,
    repPlannerDataType,
    repPlannerGstMode,
  ]);

  const activeKpis = useMemo<ReportKpiSummary>(() => {
    if (activeTab === "party-planner") {
      return {
        mode: partyPlannerMode,
        revenueLabel: "Planned Value",
        revenue: plannerKpiStats.totalVal,
        volumeLabel: "Planned Volume",
        volume: plannerKpiStats.totalQty,
        entityLabel: "Parties / Months",
        entityValue: `${plannerKpiStats.partiesCount} / 12 Months`,
      };
    }
    return {
      mode: repPlannerMode,
      revenueLabel: "Rep Planned Value",
      revenue: repPlannerKpiStats.totalVal,
      volumeLabel: "Rep Planned Qty",
      volume: repPlannerKpiStats.totalQty,
      entityLabel: "Target Reps",
      entityValue: `${repPlannerKpiStats.repsCount} Representatives`,
    };
  }, [
    activeTab,
    partyPlannerMode,
    repPlannerMode,
    plannerKpiStats,
    repPlannerKpiStats,
  ]);

  const isCurrentTabFetching =
    (activeTab === "party-planner" && isPartyPlannerFetching) ||
    (activeTab === "rep-planner" && isRepPlannerFetching);

  const subtitle =
    activeTab === "party-planner"
      ? "Party Projections Planner (3D): Configure Value or Qty basis and edit targets block-wise per party."
      : "Sales Rep Projections Planner (3D): Configure Value or Qty basis and edit targets block-wise per sales representative.";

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
          title="Projections"
          role={role}
          subtitle={subtitle}
          isFetching={isCurrentTabFetching}
          icon={<Target className="size-5" />}
          iconWrapperClassName="bg-purple-600/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400"
          kpis={activeKpis}
        />
      )}

      {/* Projections Sheet Switcher (2 Sheets) */}
      <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-2 pt-1.5 rounded-t-xl overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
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
            <span>Sheet 1: Party Projections</span>
            <span className="rounded bg-purple-100 px-1.5 py-0.2 text-[9px] font-bold text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
              3D Planner
            </span>
          </button>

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
            <span>Sheet 2: Sales Rep Projections</span>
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

      {/* SHEET 1: PARTY PROJECTIONS PLANNER */}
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
            productGroups={partyPgs}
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

      {/* SHEET 2: SALES REP PROJECTIONS PLANNER */}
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
            productGroups={repPgs}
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

      <AddProjectionPartiesModal
        isOpen={isAddPartiesModalOpen}
        financialYear={plannerYear}
        onClose={() => setIsAddPartiesModalOpen(false)}
      />

      <AddProductGroupsModal
        isOpen={isAddPartyPgsModalOpen}
        scope="party"
        financialYear={plannerYear}
        onClose={() => setIsAddPartyPgsModalOpen(false)}
      />

      {isAddRepUsersModalOpen && (
        <AddRepUsersModal
          key={repPlannerYear}
          isOpen={isAddRepUsersModalOpen}
          financialYear={repPlannerYear}
          onClose={() => setIsAddRepUsersModalOpen(false)}
        />
      )}

      <AddProductGroupsModal
        isOpen={isAddRepPgsModalOpen}
        scope="rep"
        financialYear={repPlannerYear}
        onClose={() => setIsAddRepPgsModalOpen(false)}
      />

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
