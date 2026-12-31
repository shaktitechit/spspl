"use client";

import { useEffect, useState } from "react";
import { X, Paperclip, FileText, Upload, Trash2, Bike, Car, Calculator, AlertCircle } from "lucide-react";
import {
  WORK_PLAN_EXPENSE_CATEGORIES,
  WORK_PLAN_EXPENSE_PAYMENT_MODES,
  WORK_PLAN_TRAVEL_SUB_CATEGORIES,
  type WorkPlanExpenseCategory,
  type WorkPlanExpensePaymentMode,
  type WorkPlanExpenseRecord,
  type WorkPlanExpenseTravelSubCategory,
  type WorkPlanVisitRecord,
  type WorkPlanExpenseAttachment,
} from "@/types/workPlanner";
import {
  useUploadExpenseReceiptMutation,
  useGetPortalSettingsQuery,
  useGetUserSettingsQuery,
} from "@/store/api/workPlannerApiSlice";
import { getPortalAdminSettings } from "@/utils/portalAdminSettings";
import { readSessionFromStorage } from "@/utils/authStorage";

const inputClass =
  "w-full rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50";
const labelClass = "mb-1.5 block text-xs font-medium text-muted";

export type ExpenseFormPayload = {
  expense_date: string;
  expense_type?: string;
  category: string;
  sub_category?: string;
  amount: number;
  payment_mode: string;
  vendor_name?: string;
  bill_number?: string;
  bill_date?: string;
  description?: string;
  work_plan_visit?: string | null;
  start_reading?: number | null;
  closing_reading?: number | null;
  total_km?: number | null;
  quantity?: number | null;
  unit_rate?: number | null;
  receipt_attachment?: string | null;
  attachments?: string[] | null;
  status?: "draft" | "submitted";
  custom_field_values?: Array<{
    field_id?: string;
    label: string;
    input_type: string;
    value: unknown;
  }>;
};

export type ExpenseFormModalProps = {
  open: boolean;
  isSaving: boolean;
  visits?: WorkPlanVisitRecord[];
  initial?: WorkPlanExpenseRecord | null;
  defaultVisitId?: string | null;
  defaultDate?: string | null;
  planStatus?: string;
  salesUserId?: string;
  isReviewScope?: boolean;
  windowDays?: number;
  directMode?: boolean;
  onClose: () => void;
  onConfirm: (payload: ExpenseFormPayload) => void | Promise<void>;
};

function ymd(value?: string | Date | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function ExpenseFormModal({
  open,
  isSaving,
  visits = [],
  initial,
  defaultVisitId,
  defaultDate,
  planStatus,
  salesUserId,
  isReviewScope,
  windowDays,
  directMode = false,
  onClose,
  onConfirm,
}: ExpenseFormModalProps) {
  const editing = Boolean(initial?._id || initial?.id);
  const [uploadExpenseReceipt] = useUploadExpenseReceiptMutation();

  const [expenseDate, setExpenseDate] = useState("");
  const [category, setCategory] = useState<string>("Travel");
  const [subCategory, setSubCategory] = useState<string>("Cab");
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, any>>({});
  const [directKm, setDirectKm] = useState("");
  const [mileageEntryMode, setMileageEntryMode] = useState<"meter_reading" | "direct_km">("meter_reading");
  const [quantityInput, setQuantityInput] = useState("");
  const [unitRateInput, setUnitRateInput] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<WorkPlanExpensePaymentMode>("Cash");
  const [vendorName, setVendorName] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState("");
  const [description, setDescription] = useState("");
  const [visitId, setVisitId] = useState("");
  const [startReading, setStartReading] = useState("");
  const [closingReading, setClosingReading] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [existingAttachments, setExistingAttachments] = useState<(WorkPlanExpenseAttachment | string)[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const sessionUser = readSessionFromStorage()?.user;
  const sessionUid = String(sessionUser?._id || (sessionUser as { id?: string })?.id || "");
  const targetUserId = salesUserId || sessionUid;
  const effectiveReviewScope =
    typeof isReviewScope === "boolean"
      ? isReviewScope
      : Boolean(salesUserId && sessionUid && String(salesUserId) !== sessionUid);
  const { data: userSettingsData } = useGetUserSettingsQuery(targetUserId, {
    skip: !open || !targetUserId,
  });
  const effectiveExpenseRules: Array<any> = Array.isArray((userSettingsData as any)?.effectiveExpenseRules)
    ? (userSettingsData as any).effectiveExpenseRules
    : [];
  const expenseTemplate = (userSettingsData as any)?.expenseTemplate || null;
  const hasExpenseTemplate = Boolean(expenseTemplate);
  const expenseTemplateName: string = String(expenseTemplate?.name || "");
  const { data: portalSettingsData } = useGetPortalSettingsQuery(undefined);
  const portalPolicy =
    (userSettingsData as any)?.effectivePolicies ||
    portalSettingsData ||
    getPortalAdminSettings();
  const receiptThreshold = hasExpenseTemplate ? Number(portalPolicy?.receiptRequiredThresholdAmount ?? 0) : 0;
  const bikeRatePerKm = hasExpenseTemplate ? Number(portalPolicy?.fuelRateTwoWheelerPerKm ?? 0) : 0;
  const fourWheelerRatePerKm = hasExpenseTemplate ? Number(portalPolicy?.fuelRateFourWheelerPerKm ?? 0) : 0;
  const dailyOutstationLimit = hasExpenseTemplate ? Number(portalPolicy?.dailyOutstationAllowanceLimit ?? 0) : 0;
  const twoLevelApprovalRequired = hasExpenseTemplate ? Boolean(portalPolicy?.twoLevelApprovalRequired) : false;
  const submissionWindowDays = Math.max(
    1,
    Number(windowDays ?? portalPolicy?.expenseSubmissionWindowDays ?? 3)
  );

  useEffect(() => {
    if (open) {
      if (initial) {
        setExpenseDate(ymd(initial.expense_date));
        setCategory(initial.category || "Travel");
        setSubCategory((initial.sub_category as WorkPlanExpenseTravelSubCategory) || "Cab");
        setAmount(initial.amount != null ? String(initial.amount) : "");
        setPaymentMode(initial.payment_mode || "Cash");
        setVendorName(initial.vendor_name || "");
        setBillNumber(initial.bill_number || "");
        setBillDate(ymd(initial.bill_date));
        setDescription(initial.description || "");
        setVisitId(
          typeof initial.work_plan_visit === "object" && initial.work_plan_visit
            ? initial.work_plan_visit._id || ""
            : (initial.work_plan_visit as string) || ""
        );
        setStartReading(initial.start_reading != null ? String(initial.start_reading) : "");
        setClosingReading(initial.closing_reading != null ? String(initial.closing_reading) : "");
        const hasInitialDirectKm =
          initial.total_km != null && initial.start_reading == null && initial.closing_reading == null;
        setDirectKm(hasInitialDirectKm ? String(initial.total_km) : "");
        setMileageEntryMode(hasInitialDirectKm ? "direct_km" : "meter_reading");
        setQuantityInput((initial as any).quantity != null ? String((initial as any).quantity) : "");
        setUnitRateInput((initial as any).unit_rate != null ? String((initial as any).unit_rate) : "");
        
        // Extract existing attachments (support array and single receipt_attachment)
        const atts: (WorkPlanExpenseAttachment | string)[] = [];
        if (Array.isArray(initial.attachments) && initial.attachments.length > 0) {
          atts.push(...initial.attachments);
        } else if (initial.receipt_attachment) {
          atts.push(initial.receipt_attachment);
        }
        setExistingAttachments(atts);
      } else {
        setExpenseDate(ymd(defaultDate) || ymd(new Date()));
        setCategory("Travel");
        setSubCategory("Cab");
        setAmount("");
        setPaymentMode("Cash");
        setVendorName("");
        setBillNumber("");
        setBillDate("");
        setDescription("");
        setVisitId(defaultVisitId || "");
        setStartReading("");
        setClosingReading("");
        setDirectKm("");
        setMileageEntryMode("meter_reading");
        setQuantityInput("");
        setUnitRateInput("");
        setExistingAttachments([]);
      }
      setSelectedFiles([]);
      if (initial && Array.isArray((initial as any).custom_field_values)) {
        const initMap: Record<string, any> = {};
        for (const cf of (initial as any).custom_field_values) {
          const k = String(cf.field_id || cf.label || "");
          if (k) initMap[k] = cf.value;
        }
        setCustomFieldValues(initMap);
      } else {
        setCustomFieldValues({});
      }
      setErrors({});
      setSubmitError(null);
    }
  }, [open, initial, defaultVisitId, defaultDate]);

  const templateCategories = Array.from(
    new Set(effectiveExpenseRules.map((r) => String(r.category || "").trim()).filter(Boolean))
  );
  const categoryOptions =
    templateCategories.length > 0
      ? Array.from(new Set([...templateCategories, ...(category ? [category] : [])]))
      : [...WORK_PLAN_EXPENSE_CATEGORIES];

  const templateSubCategories = Array.from(
    new Set(
      effectiveExpenseRules
        .filter((r) => String(r.category || "").trim() === category)
        .flatMap((r) =>
          Array.isArray(r.sub_categories) && r.sub_categories.length > 0
            ? r.sub_categories
            : r.sub_category
              ? [r.sub_category]
              : []
        )
        .map((s) => String(s || "").trim())
        .filter(Boolean)
    )
  );
  const subCategoryOptions =
    templateSubCategories.length > 0
      ? templateSubCategories
      : category === "Travel"
        ? [...WORK_PLAN_TRAVEL_SUB_CATEGORIES]
        : [];

  const matchedExpenseRule =
    effectiveExpenseRules.find(
      (r) =>
        r.category === category &&
        subCategory &&
        ((Array.isArray(r.sub_categories) &&
          r.sub_categories.some((s: string) => s.toLowerCase() === subCategory.toLowerCase())) ||
          (r.sub_category && String(r.sub_category).toLowerCase() === subCategory.toLowerCase()))
    ) ||
    effectiveExpenseRules.find((r) => r.category === category) ||
    null;
  const isPrivateBike = category === "Travel" && subCategory === "Private Bike";
  const isPrivateCar = category === "Travel" && subCategory === "Private Car";
  const isPrivateVehicle = isPrivateBike || isPrivateCar || matchedExpenseRule?.input_type === "mileage";
  const templateRatePerKm = Number(matchedExpenseRule?.rate_per_km || 0);
  const ruleMileageMode = String(matchedExpenseRule?.mileage_input_type || "meter_reading");
  const activeMileageMode: "meter_reading" | "direct_km" =
    ruleMileageMode === "both"
      ? mileageEntryMode
      : ruleMileageMode === "direct_km"
        ? "direct_km"
        : "meter_reading";
  const activeVehicleRate =
    templateRatePerKm > 0
      ? templateRatePerKm
      : isPrivateCar
        ? fourWheelerRatePerKm
        : bikeRatePerKm;
  const isUnitCalcRule =
    !isPrivateVehicle &&
    (matchedExpenseRule?.input_type === "per_day" || matchedExpenseRule?.input_type === "quantity");
  const effectiveUnitRate = Number(
    unitRateInput !== "" ? unitRateInput : matchedExpenseRule?.unit_rate || 0
  );
  const effectiveQty = Number(quantityInput || 0);
  const hasValidUnitCalc =
    isUnitCalcRule &&
    quantityInput !== "" &&
    !Number.isNaN(effectiveQty) &&
    effectiveQty >= 0 &&
    effectiveUnitRate > 0;
  const calculatedUnitAmount = hasValidUnitCalc
    ? Math.round(effectiveQty * effectiveUnitRate * 100) / 100
    : 0;
  const isAutoCalcLocked =
    !effectiveReviewScope &&
    (isPrivateVehicle || (isUnitCalcRule && matchedExpenseRule?.auto_calculate !== false && effectiveUnitRate > 0));
  const vehicleLabel = isPrivateCar ? "Private Car" : "Private Bike";

  // Reactive calculation for Private Bike / Private Car using user's configured 2W / 4W rate
  const startNum = parseFloat(startReading);
  const closingNum = parseFloat(closingReading);
  const hasValidReadings =
    !isNaN(startNum) &&
    !isNaN(closingNum) &&
    closingNum >= startNum &&
    startNum >= 0;
  const calculatedKm = hasValidReadings ? Math.round((closingNum - startNum) * 100) / 100 : 0;
  const calculatedVehicleAmount = hasValidReadings
    ? Math.round(calculatedKm * activeVehicleRate * 100) / 100
    : 0;

  // Auto calculate amount when readings change for Private Bike / Private Car
  const handleStartReadingChange = (val: string) => {
    setStartReading(val);
    if (isPrivateVehicle) {
      const s = parseFloat(val);
      const c = parseFloat(closingReading);
      if (!isNaN(s) && !isNaN(c) && c >= s && s >= 0) {
        const km = Math.round((c - s) * 100) / 100;
        setAmount(String(Math.round(km * activeVehicleRate * 100) / 100));
      }
    }
  };

  const handleClosingReadingChange = (val: string) => {
    setClosingReading(val);
    if (isPrivateVehicle) {
      const s = parseFloat(startReading);
      const c = parseFloat(val);
      if (!isNaN(s) && !isNaN(c) && c >= s && s >= 0) {
        const km = Math.round((c - s) * 100) / 100;
        setAmount(String(Math.round(km * activeVehicleRate * 100) / 100));
      }
    }
  };

  if (!open) return null;

  const numAmt = Number(amount) || 0;
  const ruleMaxAmount = Number(matchedExpenseRule?.max_amount || 0);
  const exceedsRuleLimit = ruleMaxAmount > 0 && numAmt > ruleMaxAmount;
  const exceedsDailyLimit = !effectiveReviewScope && dailyOutstationLimit > 0 && numAmt > dailyOutstationLimit;
  const isDocumentRequired =
    !effectiveReviewScope &&
    ((hasExpenseTemplate && receiptThreshold > 0 && numAmt > receiptThreshold) ||
      Boolean(matchedExpenseRule?.receipt_required));
  const totalAttachmentsCount = selectedFiles.length + existingAttachments.length;
  const minExpenseDate = defaultDate ? ymd(defaultDate) : undefined;
  const maxExpenseDate = defaultDate
    ? (() => {
        const d = new Date(defaultDate);
        d.setUTCDate(d.getUTCDate() + (submissionWindowDays - 1));
        return ymd(d);
      })()
    : undefined;

  async function handleSave(desiredStatus?: "draft" | "submitted") {
    const errs: Record<string, string> = {};
    if (!expenseDate) {
      errs.expenseDate = "Expense date is required";
    } else if (minExpenseDate && maxExpenseDate) {
      if (expenseDate < minExpenseDate || expenseDate > maxExpenseDate) {
        errs.expenseDate = `Expenses can only be added from ${minExpenseDate} through ${maxExpenseDate} (${submissionWindowDays} ${submissionWindowDays === 1 ? "day" : "days"} total). Earlier or later entries are not allowed.`;
      }
    }
    if (!amount || Number.isNaN(numAmt) || numAmt < 0) {
      errs.amount = "Valid non-negative amount is required";
    } else if (!effectiveReviewScope && exceedsRuleLimit) {
      errs.amount = `Amount (₹${numAmt}) exceeds your Expense Template limit of ₹${ruleMaxAmount} for ${matchedExpenseRule?.label || category}.`;
    } else if (exceedsDailyLimit) {
      errs.amount = `Amount (₹${numAmt}) exceeds your daily spending limit of ₹${dailyOutstationLimit}. Form submission is not allowed.`;
    }

    if (isUnitCalcRule && matchedExpenseRule?.auto_calculate !== false && effectiveUnitRate > 0) {
      if (quantityInput === "" || Number.isNaN(effectiveQty) || effectiveQty < 0) {
        errs.quantity = `${matchedExpenseRule?.input_type === "per_day" ? "Days" : "Quantity"} is required`;
      }
    }

    if (isPrivateVehicle) {
      if (activeMileageMode === "direct_km") {
        const kmVal = Number(directKm);
        if (directKm === "" || Number.isNaN(kmVal) || kmVal < 0) {
          errs.directKm = `Valid distance (KM) is required for ${vehicleLabel}`;
        }
      } else {
        const sr = Number(startReading);
        const cr = Number(closingReading);
        if (startReading === "" || Number.isNaN(sr) || sr < 0) {
          errs.startReading = `Valid start reading is required for ${vehicleLabel}`;
        }
        if (closingReading === "" || Number.isNaN(cr) || cr < 0) {
          errs.closingReading = `Valid closing reading is required for ${vehicleLabel}`;
        }
        if (!errs.startReading && !errs.closingReading && cr < sr) {
          errs.closingReading = "Closing reading must be greater than or equal to start reading";
        }
      }
    }

    const hasAttachment = totalAttachmentsCount > 0;
    if (isDocumentRequired && !hasAttachment) {
      errs.receiptAttachment = `Image / docx receipt upload is required for expenses greater than ₹${receiptThreshold}`;
    }

    if (!effectiveReviewScope && Array.isArray(matchedExpenseRule?.custom_fields)) {
      for (const cf of matchedExpenseRule.custom_fields) {
        if (!cf.required) continue;
        const key = String(cf._id || cf.label);
        const val = customFieldValues[key];
        const empty = val === undefined || val === null || (typeof val === "string" && !val.trim());
        if (empty) {
          errs[`cf_${key}`] = `${cf.label} is required`;
        }
      }
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSubmitError(null);
    setIsUploading(true);
    try {
      const allAttachmentIds: string[] = [];

      // Add existing attachment IDs
      for (const att of existingAttachments) {
        if (typeof att === "string") {
          allAttachmentIds.push(att);
        } else if (att && typeof att === "object") {
          const id = (att as any)._id || (att as any).id || "";
          if (id) allAttachmentIds.push(id);
        }
      }

      // Upload newly selected files
      if (selectedFiles.length > 0) {
        for (const file of selectedFiles) {
          const formData = new FormData();
          formData.append("file", file);
          try {
            const uploaded = await uploadExpenseReceipt(formData).unwrap();
            if (uploaded && (uploaded._id || uploaded.id)) {
              allAttachmentIds.push(uploaded._id || uploaded.id);
            }
          } catch (uploadErr: any) {
            const uploadMsg = uploadErr?.data?.message || uploadErr?.message || "Failed to upload document";
            setErrors((prev) => ({ ...prev, receiptAttachment: uploadMsg }));
            setIsUploading(false);
            return;
          }
        }
      }

      const primaryReceiptId = allAttachmentIds.length > 0 ? allAttachmentIds[0] : null;

      const customFieldPayload = Array.isArray(matchedExpenseRule?.custom_fields)
        ? matchedExpenseRule.custom_fields.map((cf: any) => {
            const key = String(cf._id || cf.label);
            return {
              field_id: cf._id ? String(cf._id) : undefined,
              label: cf.label,
              input_type: cf.input_type || "text",
              value: customFieldValues[key] ?? (cf.input_type === "boolean" ? false : ""),
            };
          })
        : undefined;

      try {
        await onConfirm({
          expense_date: expenseDate,
          expense_type: matchedExpenseRule?.expense_type || undefined,
          category,
          sub_category: subCategory || undefined,
          amount: numAmt,
          payment_mode: paymentMode,
          vendor_name: vendorName.trim() || undefined,
          bill_number: billNumber.trim() || undefined,
          bill_date: billDate || undefined,
          description: description.trim() || undefined,
          work_plan_visit: visitId || null,
          start_reading: isPrivateVehicle && activeMileageMode === "meter_reading" ? Number(startReading) : null,
          closing_reading: isPrivateVehicle && activeMileageMode === "meter_reading" ? Number(closingReading) : null,
          total_km: isPrivateVehicle && activeMileageMode === "direct_km" ? Number(directKm) : undefined,
          quantity: isUnitCalcRule && quantityInput !== "" ? Number(quantityInput) : undefined,
          unit_rate: isUnitCalcRule && effectiveUnitRate > 0 ? effectiveUnitRate : undefined,
          receipt_attachment: primaryReceiptId,
          attachments: allAttachmentIds,
          ...(directMode && desiredStatus ? { status: desiredStatus } : {}),
          ...(customFieldPayload ? { custom_field_values: customFieldPayload } : {}),
        });
      } catch (submitErr: any) {
        const submitMsg = submitErr?.data?.message || submitErr?.data?.error || submitErr?.message || "Failed to save expense claim";
        setSubmitError(submitMsg);
      }
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "An unexpected error occurred";
      setSubmitError(msg);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
      onClick={() => !isSaving && !isUploading && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-lg max-h-[94vh] sm:max-h-[90vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-border bg-card shadow-2xl animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Indicator Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1.5 w-12 rounded-full bg-border" />
        </div>

        <div className="flex items-center justify-between border-b border-border px-4 sm:px-5 py-3.5 sm:py-4 bg-surface-muted/30">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {editing ? "Edit Expense Claim" : "Log Expense Claim"}
            </h2>
            <p className="text-[11px] sm:text-xs text-muted">
              Record travel, meal, or field expenses for reimbursement.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving || isUploading}
            className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitError ? (
          <div className="mx-4 sm:mx-5 mt-3.5 flex items-start gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Unable to Save Expense Claim</p>
              <p className="mt-0.5 text-rose-600 dark:text-rose-400">{submitError}</p>
            </div>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto space-y-4 px-4 sm:px-5 py-3.5 sm:py-4">
          {effectiveExpenseRules.length > 0 && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-primary">
                  Expense Template{expenseTemplateName ? `: ${expenseTemplateName}` : ""}
                </span>
                <span className="text-muted">
                  {effectiveReviewScope ? "Senior/Admin Advisory (Override Allowed)" : "Policy Enforced"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {effectiveExpenseRules.map((rule: any, idx: number) => {
                  const isActive = matchedExpenseRule && matchedExpenseRule === rule;
                  return (
                    <button
                      key={rule._id || idx}
                      type="button"
                      onClick={() => {
                        if (rule.category) setCategory(rule.category);
                        if (rule.sub_category) setSubCategory(rule.sub_category);
                        if (rule.default_payment_mode) setPaymentMode(rule.default_payment_mode);
                      if (rule.input_type === "per_day" || rule.input_type === "quantity") {
                        const rRate = Number(rule.unit_rate || 0);
                        setUnitRateInput(rRate > 0 ? String(rRate) : "");
                        if (quantityInput !== "" && rRate > 0 && rule.auto_calculate !== false) {
                          setAmount(String(Math.round(Number(quantityInput) * rRate * 100) / 100));
                        }
                      }
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        isActive
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:border-primary/40"
                      }`}
                    >
                      {rule.label}
                      {Number(rule.max_amount) > 0 ? ` (Max ₹${rule.max_amount})` : ""}
                    </button>
                  );
                })}
              </div>
              {matchedExpenseRule && (
                <div className="space-y-1 text-[11px] text-muted">
                  <p>
                    Active Rule: <strong className="text-foreground">{matchedExpenseRule.label}</strong>
                    {matchedExpenseRule.expense_type ? ` (${matchedExpenseRule.expense_type})` : ""}
                    {ruleMaxAmount > 0 ? ` • Max ₹${ruleMaxAmount}` : ""}
                    {templateRatePerKm > 0 ? ` • ₹${templateRatePerKm}/km` : ""}
                    {matchedExpenseRule.receipt_required ? " • Receipt Mandatory" : ""}
                    {effectiveReviewScope && exceedsRuleLimit
                      ? " — ⚠️ Exceeds executive template cap (override allowed)"
                      : ""}
                  </p>
                  {matchedExpenseRule.example ? (
                    <p className="text-primary font-medium">Example: {matchedExpenseRule.example}</p>
                  ) : null}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Expense Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={expenseDate}
                min={minExpenseDate}
                max={maxExpenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                disabled={isSaving || isUploading}
                className={inputClass}
              />
              {minExpenseDate && maxExpenseDate ? (
                <p className="mt-1 text-[11px] text-muted">
                  {submissionWindowDays}-day window: {minExpenseDate} to {maxExpenseDate}
                </p>
              ) : null}
              {errors.expenseDate ? (
                <p className="mt-1 text-xs text-rose-500">{errors.expenseDate}</p>
              ) : null}
            </div>
            <div>
              <label className={labelClass}>
                Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setCategory(nextCat);
                  setUnitRateInput("");
                  const firstSub = effectiveExpenseRules.find((r) => r.category === nextCat)?.sub_category;
                  if (firstSub) setSubCategory(firstSub);
                }}
                disabled={isSaving || isUploading}
                className={inputClass}
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {subCategoryOptions.length > 0 ? (
            <div>
              <label className={labelClass}>
                {category === "Travel" ? "Travel Mode / Sub-Category" : `${category} Sub-Category`}
              </label>
              <select
                value={subCategory}
                onChange={(e) => {
                  const nextSub = e.target.value;
                  setSubCategory(nextSub);
                  if (nextSub === "Private Bike" || nextSub === "Private Car") {
                    const s = parseFloat(startReading);
                    const c = parseFloat(closingReading);
                    if (!isNaN(s) && !isNaN(c) && c >= s && s >= 0) {
                      const km = Math.round((c - s) * 100) / 100;
                      const rate = nextSub === "Private Car" ? fourWheelerRatePerKm : bikeRatePerKm;
                      setAmount(String(Math.round(km * rate * 100) / 100));
                    }
                  }
                }}
                disabled={isSaving || isUploading}
                className={inputClass}
              >
                {subCategoryOptions.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {Array.isArray(matchedExpenseRule?.custom_fields) && matchedExpenseRule.custom_fields.length > 0 && (
            <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Additional {matchedExpenseRule.label} Details
              </div>
              {matchedExpenseRule.custom_fields.map((cf: any, cfIdx: number) => {
                const key = String(cf._id || cf.label || cfIdx);
                const val = customFieldValues[key];
                const err = errors[`cf_${key}`];
                return (
                  <div key={key}>
                    <label className={labelClass}>
                      {cf.label} {cf.required && !effectiveReviewScope ? <span className="text-rose-500">*</span> : null}
                    </label>
                    {cf.input_type === "boolean" ? (
                      <div className="flex gap-2">
                        {["Yes", "No"].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setCustomFieldValues((p) => ({ ...p, [key]: opt === "Yes" }))}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                              (opt === "Yes" ? val === true : val === false)
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-foreground"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : cf.input_type === "select" ? (
                      <select
                        value={String(val || "")}
                        onChange={(e) => setCustomFieldValues((p) => ({ ...p, [key]: e.target.value }))}
                        className={inputClass}
                      >
                        <option value="">Select {cf.label}...</option>
                        {(cf.options || []).map((o: string) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={cf.input_type === "number" ? "number" : cf.input_type === "date" ? "date" : "text"}
                        value={val ?? ""}
                        onChange={(e) => setCustomFieldValues((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={cf.example || `Enter ${cf.label}...`}
                        className={inputClass}
                      />
                    )}
                    {cf.example && cf.input_type !== "text" && cf.input_type !== "number" ? (
                      <p className="mt-0.5 text-[10px] text-muted">Example: {cf.example}</p>
                    ) : null}
                    {err ? <p className="mt-1 text-xs text-rose-500">{err}</p> : null}
                  </div>
                );
              })}
            </div>
          )}

          {isPrivateVehicle ? (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                  {isPrivateCar ? <Car className="h-4 w-4" /> : <Bike className="h-4 w-4" />}
                  {vehicleLabel} Mileage Calculator
                </div>
                <div className="flex items-center gap-2">
                  {ruleMileageMode === "both" && (
                    <div className="inline-flex rounded-lg border border-border bg-card p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setMileageEntryMode("meter_reading")}
                        className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                          activeMileageMode === "meter_reading"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted"
                        }`}
                      >
                        Meter Reading
                      </button>
                      <button
                        type="button"
                        onClick={() => setMileageEntryMode("direct_km")}
                        className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                          activeMileageMode === "direct_km"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted"
                        }`}
                      >
                        Direct KM
                      </button>
                    </div>
                  )}
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                    ₹{activeVehicleRate.toFixed(2)} / KM ({isPrivateCar ? "4W" : "2W"})
                  </span>
                </div>
              </div>

              {activeMileageMode === "direct_km" ? (
                <div>
                  <label className={labelClass}>Distance Travelled (KM) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={directKm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDirectKm(val);
                      const km = parseFloat(val);
                      if (!isNaN(km) && km >= 0) {
                        setAmount(String(Math.round(km * activeVehicleRate * 100) / 100));
                      } else if (val === "") {
                        setAmount("");
                      }
                    }}
                    disabled={isSaving || isUploading}
                    placeholder="e.g. 32.5"
                    className={inputClass}
                  />
                  {errors.directKm ? (
                    <p className="mt-1 text-xs text-rose-500">{errors.directKm}</p>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Start Odometer (KM) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={startReading}
                      onChange={(e) => handleStartReadingChange(e.target.value)}
                      disabled={isSaving || isUploading}
                      placeholder="e.g. 12450"
                      className={inputClass}
                    />
                    {errors.startReading ? (
                      <p className="mt-1 text-xs text-rose-500">{errors.startReading}</p>
                    ) : null}
                  </div>
                  <div>
                    <label className={labelClass}>Closing Odometer (KM) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={closingReading}
                      onChange={(e) => handleClosingReadingChange(e.target.value)}
                      disabled={isSaving || isUploading}
                      placeholder="e.g. 12510"
                      className={inputClass}
                    />
                    {errors.closingReading ? (
                      <p className="mt-1 text-xs text-rose-500">{errors.closingReading}</p>
                    ) : null}
                  </div>
                </div>
              )}

              {activeMileageMode === "direct_km" && Number(directKm) > 0 ? (
                <div className="flex items-center justify-between rounded-md bg-card p-2 text-xs border border-primary/20">
                  <div className="flex items-center gap-1.5 text-muted">
                    <Calculator className="h-3.5 w-3.5 text-primary" />
                    <span>
                      Distance: <strong className="text-foreground">{Number(directKm)} KM</strong> × ₹{activeVehicleRate}/km
                    </span>
                  </div>
                  <div className="font-bold text-primary text-sm">
                    = ₹{(Math.round(Number(directKm) * activeVehicleRate * 100) / 100).toFixed(2)}
                  </div>
                </div>
              ) : activeMileageMode === "meter_reading" && hasValidReadings ? (
                <div className="flex items-center justify-between rounded-md bg-card p-2 text-xs border border-primary/20">
                  <div className="flex items-center gap-1.5 text-muted">
                    <Calculator className="h-3.5 w-3.5 text-primary" />
                    <span>
                      Distance: <strong className="text-foreground">{calculatedKm} KM</strong> × ₹{activeVehicleRate}/km
                    </span>
                  </div>
                  <div className="font-bold text-primary text-sm">
                    = ₹{calculatedVehicleAmount.toFixed(2)}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-muted italic">
                  {activeMileageMode === "direct_km"
                    ? `Enter distance in KM to automatically compute amount at ₹${activeVehicleRate}/km.`
                    : `Enter start & closing readings to automatically compute distance and amount at ₹${activeVehicleRate}/km.`}
                </p>
              )}
            </div>
          ) : null}

          {isUnitCalcRule ? (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                  <Calculator className="h-4 w-4" />
                  <span>
                    {matchedExpenseRule?.input_type === "per_day" ? "Per-Day Allowance Calculator" : "Quantity Rate Calculator"}
                  </span>
                </div>
                {effectiveUnitRate > 0 && (
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                    ₹{effectiveUnitRate} / {matchedExpenseRule?.input_type === "per_day" ? "day" : "unit"}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>
                    {matchedExpenseRule?.input_type === "per_day" ? "Number of Days *" : "Quantity *"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={quantityInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setQuantityInput(val);
                      const q = parseFloat(val);
                      if (!isNaN(q) && q >= 0 && effectiveUnitRate > 0 && matchedExpenseRule?.auto_calculate !== false) {
                        setAmount(String(Math.round(q * effectiveUnitRate * 100) / 100));
                      }
                    }}
                    disabled={isSaving || isUploading}
                    placeholder="e.g. 2"
                    className={inputClass}
                  />
                  {errors.quantity ? (
                    <p className="mt-1 text-xs text-rose-500">{errors.quantity}</p>
                  ) : null}
                </div>
                <div>
                  <label className={labelClass}>
                    {matchedExpenseRule?.input_type === "per_day" ? "Rate / Day (₹)" : "Unit Rate (₹)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={unitRateInput !== "" ? unitRateInput : String(matchedExpenseRule?.unit_rate ?? "")}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUnitRateInput(val);
                      const r = parseFloat(val);
                      if (!isNaN(r) && r >= 0 && quantityInput !== "" && !isNaN(effectiveQty) && matchedExpenseRule?.auto_calculate !== false) {
                        setAmount(String(Math.round(effectiveQty * r * 100) / 100));
                      }
                    }}
                    disabled={isSaving || isUploading || (!effectiveReviewScope && Number(matchedExpenseRule?.unit_rate || 0) > 0)}
                    placeholder="0"
                    className={inputClass}
                  />
                </div>
              </div>
              {hasValidUnitCalc && (
                <div className="flex items-center justify-between rounded-md bg-card p-2 text-xs border border-primary/20">
                  <span className="text-muted">
                    {effectiveQty} {matchedExpenseRule?.input_type === "per_day" ? "day(s)" : "unit(s)"} × ₹{effectiveUnitRate}
                  </span>
                  <span className="font-bold text-primary text-sm">= ₹{calculatedUnitAmount.toFixed(2)}</span>
                </div>
              )}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Amount (₹) <span className="text-rose-500">*</span>
                {isAutoCalcLocked ? " (Auto)" : ""}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={isSaving || isUploading || isAutoCalcLocked}
                placeholder="0.00"
                className={inputClass}
              />
              {errors.amount ? (
                <p className="mt-1 text-xs text-rose-500">{errors.amount}</p>
              ) : null}
            </div>
            <div>
              <label className={labelClass}>
                Payment Mode <span className="text-rose-500">*</span>
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as WorkPlanExpensePaymentMode)}
                disabled={isSaving || isUploading}
                className={inputClass}
              >
                {WORK_PLAN_EXPENSE_PAYMENT_MODES.map((modeOption) => (
                  <option key={modeOption} value={modeOption}>
                    {modeOption}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Active Per-User Expense & Allowance Limits Summary */}
          {hasExpenseTemplate ? (
            <div className="rounded-lg border border-border bg-surface-muted/50 px-3 py-2 text-[11px] text-muted space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Outstation Limit: <strong className="text-foreground">₹{dailyOutstationLimit}</strong> •
                  2W: <strong className="text-foreground">₹{bikeRatePerKm}/km</strong> •
                  4W: <strong className="text-foreground">₹{fourWheelerRatePerKm}/km</strong> •
                  Receipt &gt; <strong className="text-foreground">₹{receiptThreshold}</strong>
                </span>
                {twoLevelApprovalRequired && (
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    2-Level Approval
                  </span>
                )}
              </div>
              {dailyOutstationLimit > 0 && numAmt > dailyOutstationLimit && (
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Amount (₹{numAmt}) exceeds your Daily Outstation Allowance Limit of ₹{dailyOutstationLimit}.
                  </span>
                </div>
              )}
            </div>
          ) : null}

          {visits && visits.length > 0 ? (
            <div>
              <label className={labelClass}>Associated Visit (Optional)</label>
              <select
                value={visitId}
                onChange={(e) => setVisitId(e.target.value)}
                disabled={isSaving || isUploading}
                className={inputClass}
              >
                <option value="">-- General Plan Expense --</option>
                {visits.map((v, i) => (
                  <option key={v._id || v.id || i} value={v._id || v.id}>
                    #{v.sequence ?? i + 1} — {v.party_name || (typeof v.party === "object" && v.party?.party_name) || "Visit"}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Vendor Name</label>
              <input
                type="text"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                disabled={isSaving || isUploading}
                placeholder="Hotel / Fuel Station"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Bill Number</label>
              <input
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                disabled={isSaving || isUploading}
                placeholder="INV-10293"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Bill Date</label>
              <input
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                disabled={isSaving || isUploading}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Description / Remarks</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSaving || isUploading}
              rows={2}
              placeholder="Notes on expense context..."
              className={inputClass}
            />
          </div>

          {/* Multiple Attachments Upload Support */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-muted">
                Receipts / Attachments{" "}
                {isDocumentRequired ? (
                  <span className="text-rose-500 font-semibold">* (Required for &gt; ₹{receiptThreshold})</span>
                ) : (
                  <span className="text-muted text-[11px]">(Optional for ≤ ₹{receiptThreshold})</span>
                )}
              </label>
              {totalAttachmentsCount > 0 ? (
                <span className="text-[11px] font-semibold text-primary">
                  {totalAttachmentsCount} {totalAttachmentsCount === 1 ? "file" : "files"} attached
                </span>
              ) : null}
            </div>

            {/* List of existing & selected attachments */}
            {totalAttachmentsCount > 0 ? (
              <div className="space-y-1.5 mb-2.5">
                {existingAttachments.map((att, idx) => {
                  const docName =
                    typeof att === "object"
                      ? att.original_name || att.file_name || `Existing Document #${idx + 1}`
                      : `Attachment #${idx + 1}`;
                  return (
                    <div
                      key={`existing-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 overflow-hidden text-foreground">
                        <FileText className="h-4 w-4 shrink-0 text-primary" />
                        <span className="truncate font-medium">{docName}</span>
                        <span className="rounded bg-primary/10 px-1.5 py-0.2 text-[10px] font-semibold text-primary">
                          Saved
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isSaving || isUploading}
                        onClick={() => {
                          setExistingAttachments((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="rounded p-1 text-muted hover:bg-rose-500/10 hover:text-rose-500 transition"
                        title="Remove document"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}

                {selectedFiles.map((file, idx) => (
                  <div
                    key={`new-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 overflow-hidden text-foreground">
                      <FileText className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span className="truncate font-medium">{file.name}</span>
                      <span className="text-[10px] text-muted">
                        ({(file.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isSaving || isUploading}
                      onClick={() => {
                        setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="rounded p-1 text-muted hover:bg-rose-500/10 hover:text-rose-500 transition"
                      title="Remove file"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {/* Upload Button */}
            <div className="relative">
              <input
                type="file"
                id="expense-doc-upload"
                multiple
                accept="image/*,application/pdf,.doc,.docx"
                disabled={isSaving || isUploading}
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  if (files.length > 0) {
                    setSelectedFiles((prev) => [...prev, ...files]);
                    if (errors.receiptAttachment) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.receiptAttachment;
                        return next;
                      });
                    }
                  }
                  // Reset input value so same files can be re-selected if removed
                  e.target.value = "";
                }}
                className="hidden"
              />
              <label
                htmlFor="expense-doc-upload"
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-surface-muted/60 px-4 py-2.5 text-xs font-medium text-foreground hover:bg-surface-muted transition"
              >
                <Upload className="h-4 w-4 text-primary" />
                {totalAttachmentsCount > 0 ? "+ Add More Receipts / Files" : "Choose Receipts / Documents (Images, PDF - Multiple Allowed)"}
              </label>
            </div>

            {errors.receiptAttachment ? (
              <p className="mt-1 text-xs font-medium text-rose-500">{errors.receiptAttachment}</p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center sm:justify-end gap-2 border-t border-border px-4 sm:px-5 py-3.5 bg-surface-muted/50 shrink-0">
          <button
            type="button"
            disabled={isSaving || isUploading}
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-semibold text-foreground hover:bg-surface-muted active:scale-[0.98] disabled:opacity-50 transition cursor-pointer text-center"
          >
            Cancel
          </button>
          {directMode && !editing ? (
            <>
              <button
                type="button"
                disabled={isSaving || isUploading || exceedsDailyLimit}
                onClick={() => handleSave("draft")}
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-xs sm:text-sm font-bold text-primary hover:bg-primary/20 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
              >
                {isUploading ? "Uploading…" : isSaving ? "Saving…" : "Save as Draft"}
              </button>
              <button
                type="button"
                disabled={isSaving || isUploading || exceedsDailyLimit}
                onClick={() => handleSave("submitted")}
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-xs sm:text-sm font-bold text-primary-foreground hover:bg-primary-hover active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer shadow-md"
              >
                {isUploading ? "Uploading Documents…" : isSaving ? "Submitting…" : "Submit Claim"}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isSaving || isUploading || exceedsDailyLimit}
              onClick={() => handleSave()}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-xs sm:text-sm font-bold text-primary-foreground hover:bg-primary-hover active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer shadow-md"
            >
              {isUploading ? "Uploading Documents…" : isSaving ? "Saving…" : editing ? "Save Changes" : "Save Claim"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ExpenseFormModal;

