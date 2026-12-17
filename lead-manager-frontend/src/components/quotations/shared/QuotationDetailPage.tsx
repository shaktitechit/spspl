/**
 * @fileoverview Complete Quotation Detail Page with status tracking, letterhead preview, 
 * signatory approval workflow, financial summary, line items, and email dispatch.
 * @module components/portal/shared/quotations/QuotationDetailPage
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useMemo, useRef, useState, useEffect } from "react";
import {
  ArrowLeft,
  Pencil,
  Send,
  Check,
  X,
  Printer,
  Mail,
  Lock,
  FileText,
  Building2,
  User,
  Calendar,
  DollarSign,
  CheckCircle2,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Download,
  ExternalLink,
  Eye,
  Share2,
  ShieldCheck,
  Tag,
  Phone,
  PauseCircle,
  Copy,
  MessageSquare,
  History,
  ShoppingCart,
  RefreshCw,
  GitCompare,
  ChevronRight,
  Sparkles,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Image as ImageIcon,
} from "lucide-react";
import {
  useGetLeadQuotationQuery,
  useSubmitLeadQuotationForApprovalMutation,
  useApproveLeadQuotationMutation,
  useRejectLeadQuotationMutation,
  useUpdateLeadQuotationMutation,
  useGetCompanyInfoQuery,
  useListTermsAndConditionsQuery,
  useTrackCatalogDownloadMutation,
  useListProductKitItemsQuery,
  type LeadQuotationRecord,
  type LeadRecord,
  type CatalogDocumentRecord,
} from "@/store/api";
import { DocumentPreviewModal, formatBytes } from "@/components/quotations/catalogs/DocumentPreviewModal";
import { useAppSelector } from "@/store/hooks";
import { readSessionFromStorage, isManager } from "@/utils/authStorage";
import { toast } from "@/lib/toast";
import { LEAD_MANAGER_SERVICE_URL } from "@/lib/env";
import QuotationPdfTemplate from "./QuotationPdfTemplate";
import { QuotationFormModal } from "./modals/QuotationFormModal";
import { CopyQuotationLeadModal } from "./modals/CopyQuotationLeadModal";
import { canManageQuotations } from "../quotationUtils";
import { SendQuotationEmailModal } from "./modals/SendQuotationEmailModal";
import { SendToSalesModal } from "@/components/sales/modals/SendToSalesModal";
import { QuotationLifecycleStepper } from "./QuotationLifecycleStepper";
import { DetailWorkspaceSkeleton } from "@/components/shared/Skeletons";
import { CustomerRejectQuotationModal } from "./modals/CustomerRejectQuotationModal";
import { ExtendQuotationValidityModal } from "./modals/ExtendQuotationValidityModal";
import { QuotationVersionDiffModal } from "./modals/QuotationVersionDiffModal";
import { buildQuotationPdf } from "./buildQuotationPdf";
import { numberToIndianWords } from "../quotationLineMath";
import { RichTextEditor } from "./RichTextEditor";
import { RichTextDisplay, isNonEmptyRichText } from "./RichTextDisplay";
import { ProductDetailModal } from "@/components/portal/shared/products/modals/ProductDetailModal";
import {
  buildKitCompositionMap,
  idFromRef,
  isKitProductId,
} from "@/components/portal/shared/lib/kitBucketExpand";
import { KitBucketPreviewSubRow } from "@/components/portal/shared/orders/components/KitBucketPreviewSubRow";
import {
  formatCurrencyINR,
  isAssignedSignatory,
  isStrictSignatory,
  isQuotationCreator,
  canViewQuotationPdf,
  canEmailQuotation,
  canEditQuotation,
  canSubmitForApproval,
  isQuotationApproved,
  isQuotationExpired,
  isQuotationExpiringSoon,
  getQuotationExpiryInfo,
  isWonOrConvertedQuotationOrLead,
} from "../quotationUtils";
import { getLeadDepartments, getDeptLabel } from "@/components/leads/leadUtils";

function formatTouchpointDate(dateStr?: string, timeStr?: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const dateFormatted = d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
  return timeStr ? `${dateFormatted} @ ${timeStr}` : dateFormatted;
}

type Props = {
  quotationId: string;
  portalHome?: string;
};

export default function QuotationDetailPage({ quotationId, portalHome = "/dashboard" }: Props) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const reduxUser = useAppSelector((state) => state.auth.user);
  const sessionUser = useMemo(() => readSessionFromStorage()?.user || null, []);
  const authUser = (reduxUser || sessionUser) as any;

  // Data Query
  const { data: quotation, isLoading, isError, refetch } = useGetLeadQuotationQuery(quotationId, {
    skip: !quotationId,
  });

  const downloadedBy = useMemo(() => {
    if (!authUser) return quotation?.signatory_name || "User";
    const name = String(authUser.name || "").trim();
    if (name && name !== "Authorized Staff" && name !== "Authorized User") return name;
    const first = String(authUser.first_name || "").trim();
    const last = String(authUser.last_name || "").trim();
    const full = `${first} ${last}`.trim();
    if (full) return full;
    const uname = String(authUser.username || "").trim();
    if (uname) return uname;
    const email = String(authUser.email || "").trim();
    if (email) return email;
    return quotation?.signatory_name || "User";
  }, [authUser, quotation?.signatory_name]);

  // Mutations
  const [submitForApproval, { isLoading: isSubmitting }] = useSubmitLeadQuotationForApprovalMutation();
  const [approveQuotation, { isLoading: isApproving }] = useApproveLeadQuotationMutation();
  const [rejectQuotation, { isLoading: isRejecting }] = useRejectLeadQuotationMutation();
  const [updateQuotation, { isLoading: isUpdating }] = useUpdateLeadQuotationMutation();
  const { data: companyData } = useGetCompanyInfoQuery();
  const { data: kitItemsData } = useListProductKitItemsQuery({ paginate: "false" });
  const kitCompositionByProductId = useMemo(
    () => buildKitCompositionMap(kitItemsData),
    [kitItemsData],
  );
  const [configureKitId, setConfigureKitId] = useState<string | null>(null);

  // Dialog & Modal States
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showAcceptModal, setShowAcceptModal] = useState(false);
  const [showOnHoldModal, setShowOnHoldModal] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showCustomerRejectModal, setShowCustomerRejectModal] = useState(false);
  const [showExtendValidityModal, setShowExtendValidityModal] = useState(false);
  const [sendToSalesOpen, setSendToSalesOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Active Tab state
  const [activeTab, setActiveTab] = useState<"preview" | "items" | "versions" | "catalogs">("preview");
  const [previewingCatalogDoc, setPreviewingCatalogDoc] = useState<CatalogDocumentRecord | null>(null);
  const [trackCatalogDownload] = useTrackCatalogDownloadMutation();

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (tabParam === "items" || tabParam === "versions" || tabParam === "preview" || tabParam === "catalogs") {
        setActiveTab(tabParam as typeof activeTab);
      }
    }
  }, []);

  // Versioning & Comparison States
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [compareFromVersion, setCompareFromVersion] = useState<number>(1);
  const [compareToVersion, setCompareToVersion] = useState<number>(2);

  // Version Resolution & Historical Snapshot Derivation (Unconditional hooks before early returns)
  const currentVersion = quotation?.version || 1;
  const activeVersion = selectedVersion ?? currentVersion;
  const isViewingArchive = Boolean(quotation) && activeVersion !== currentVersion;

  // Master terms templates query for quick insert/append
  const { data: masterTermsData } = useListTermsAndConditionsQuery(
    { all: true, limit: 1000 },
    { refetchOnMountOrArgChange: true }
  );

  // Rich Editor state for Terms & Conditions (Line Items & Terms tab)
  const [isEditingTerms, setIsEditingTerms] = useState(false);
  const [editableTerms, setEditableTerms] = useState<string[]>([]);

  // Rich Editor state for Line Item Description
  const [editingItemIdx, setEditingItemIdx] = useState<number | null>(null);
  const [editingItemName, setEditingItemName] = useState<string>("");
  const [editingItemDescription, setEditingItemDescription] = useState<string>("");

  const availableVersions = useMemo(() => {
    if (!quotation) return [];
    const set = new Set<number>();
    set.add(currentVersion);
    if (Array.isArray(quotation.revision_history)) {
      quotation.revision_history.forEach((rev) => {
        if (rev && typeof rev.version === "number") set.add(rev.version);
      });
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [currentVersion, quotation]);

  const selectedRevisionSnapshot = useMemo(() => {
    if (!quotation || !isViewingArchive || !Array.isArray(quotation.revision_history)) return null;
    return quotation.revision_history.find((r) => r.version === activeVersion) || null;
  }, [quotation, isViewingArchive, activeVersion]);

  const displayedQuotation = useMemo<LeadQuotationRecord | null>(() => {
    if (!quotation) return null;
    if (!isViewingArchive || !selectedRevisionSnapshot) {
      return quotation;
    }
    const snap = selectedRevisionSnapshot;
    return {
      ...quotation,
      version: snap.version,
      subtotal: snap.subtotal ?? quotation.subtotal,
      total_discount: snap.total_discount ?? quotation.total_discount,
      total_gst: snap.total_gst ?? quotation.total_gst,
      round_off: snap.round_off ?? quotation.round_off,
      grand_total: snap.grand_total ?? quotation.grand_total,
      amount_in_words: snap.amount_in_words ?? quotation.amount_in_words,
      items: (snap.items as any) || quotation.items,
      terms_and_conditions: snap.terms_and_conditions ?? quotation.terms_and_conditions,
      catalogs: (snap.catalogs as any) ?? quotation.catalogs,
      message: snap.message ?? quotation.message,
      quotation_message: snap.quotation_message ?? quotation.quotation_message,
      customer_name: snap.customer_name ?? quotation.customer_name,
      kind_attn: snap.kind_attn ?? quotation.kind_attn,
      phone: snap.phone ?? quotation.phone,
      cell: snap.cell ?? quotation.cell,
      email: snap.email ?? quotation.email,
      gstin: snap.gstin ?? quotation.gstin,
      customer_ref: snap.customer_ref ?? quotation.customer_ref,
      subject: snap.subject ?? quotation.subject,
      address: snap.address ?? quotation.address,
      valid_until: snap.valid_until ?? quotation.valid_until,
      validity_days: snap.validity_days ?? quotation.validity_days,
      signatory_name: snap.signatory_name ?? quotation.signatory_name,
      signatory_designation: snap.signatory_designation ?? quotation.signatory_designation,
      signatory_email: snap.signatory_email ?? quotation.signatory_email,
      signatory_phone: snap.signatory_phone ?? quotation.signatory_phone,
      signatory_user: (snap.signatory_user as any) ?? quotation.signatory_user,
      sales_person_name: snap.sales_person_name ?? quotation.sales_person_name,
      sales_person_designation: snap.sales_person_designation ?? quotation.sales_person_designation,
      sales_person_phone: snap.sales_person_phone ?? quotation.sales_person_phone,
      sales_person_email: snap.sales_person_email ?? quotation.sales_person_email,
      sales_person_user: (snap.sales_person_user as any) ?? quotation.sales_person_user,
      secondary_sales_persons: (snap as any).secondary_sales_persons ?? quotation.secondary_sales_persons,
      department: (snap as any).department ?? quotation.department,
      departments: (snap as any).departments ?? quotation.departments,
      bank_name: snap.bank_name ?? quotation.bank_name,
      account_name: snap.account_name ?? quotation.account_name,
      account_number: snap.account_number ?? quotation.account_number,
      ifsc_code: snap.ifsc_code ?? quotation.ifsc_code,
      branch_name: snap.branch_name ?? quotation.branch_name,
      account_type: snap.account_type ?? quotation.account_type,
      gst_enabled: snap.gst_enabled ?? quotation.gst_enabled,
      gst_text: snap.gst_text ?? quotation.gst_text,
      is_historical_snapshot: true,
    };
  }, [quotation, isViewingArchive, selectedRevisionSnapshot]);

  const [showEditModal, setShowEditModal] = useState(false);
  const [showCopyLeadModal, setShowCopyLeadModal] = useState(false);
  const [showCopyFormModal, setShowCopyFormModal] = useState(false);
  const [copyTargetLead, setCopyTargetLead] = useState<LeadRecord | null>(null);

  const handleDownloadPdf = async () => {
    if (!displayedQuotation || !canViewPdf) return;
    try {
      setDownloadingPdf(true);
      const pdf = await buildQuotationPdf({
        quotation: displayedQuotation,
        company: companyData as any,
        portalLabel: "Lead Manager",
        downloadedBy,
        kitCompositionByProductId,
      });
      const fileName = `Quotation_${displayedQuotation.ref_no || displayedQuotation.quotation_no || "Document"}${isViewingArchive ? `_v${displayedQuotation.version}` : ""}.pdf`;
      pdf.save(fileName);
      toast.success(`Quotation PDF (v${displayedQuotation.version || 1}) downloaded successfully`);
    } catch (err: any) {
      console.error("PDF download failed", err);
      toast.error("Failed to generate Quotation PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (isLoading) {
    return <DetailWorkspaceSkeleton />;
  }

  if (isError || !quotation || !displayedQuotation) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-2xl border border-rose-200 bg-rose-50/50 p-8 text-center shadow-xl dark:border-rose-900/40 dark:bg-rose-950/20">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
          Quotation Not Found
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          The requested quotation could not be loaded or may have been deleted.
        </p>
        <Link
          href={`${portalHome}/quotations`}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Quotations
        </Link>
      </div>
    );
  }

  const isSignatory = isAssignedSignatory(authUser, quotation);
  const canViewPdf = canViewQuotationPdf(authUser, quotation);
  const canEmail = canEmailQuotation(quotation);
  const canEdit = canEditQuotation(authUser, quotation);
  const canSubmit = canSubmitForApproval(authUser, quotation as unknown as Parameters<typeof canSubmitForApproval>[1]);
  const isPending = quotation.approval_status === "pending_approval" || quotation.status === "pending_approval";
  const isApproved = isQuotationApproved(quotation);
  const isRejected = quotation.approval_status === "rejected" || quotation.status === "rejected";
  const isCurrentVersion = !isViewingArchive;

  const leadId =
    typeof quotation.lead === "object" && quotation.lead !== null
      ? quotation.lead._id
      : (quotation.lead as string);

  // Status Badge Helper
  const getStatusBadge = () => {
    switch (quotation.status) {
      case "approved":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/40">
            <CheckCircle2 className="h-3.5 w-3.5" /> Approved
          </span>
        );
      case "pending_approval":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/40">
            <Clock className="h-3.5 w-3.5" /> Pending Signatory Approval
          </span>
        );
      case "sent":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-300/40">
            <Send className="h-3.5 w-3.5" /> Sent to Customer
          </span>
        );
      case "in_negotiation":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-300/40">
            <MessageSquare className="h-3.5 w-3.5" /> In Negotiation
          </span>
        );
      case "accepted":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800 dark:bg-teal-950/80 dark:text-teal-300 border border-teal-300/40">
            <CheckCircle className="h-3.5 w-3.5" /> Accepted
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/40">
            <XCircle className="h-3.5 w-3.5" /> Rejected
          </span>
        );
      case "expired":
        if (isWonOrConvertedQuotationOrLead(quotation)) {
          return (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/40">
              <CheckCircle className="h-3.5 w-3.5" /> Won / Converted
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/40">
            <Clock className="h-3.5 w-3.5" /> Expired
          </span>
        );
      case "on_hold":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/40">
            <PauseCircle className="h-3.5 w-3.5" /> On Hold
          </span>
        );
      default:
        if (isQuotationExpired(quotation)) {
          return (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/40">
              <Clock className="h-3.5 w-3.5" /> Expired
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <FileText className="h-3.5 w-3.5" /> Draft
          </span>
        );
    }
  };

  // Pure Isolated Iframe Printing
  const handlePrint = () => {
    if (!containerRef.current || !canViewPdf) return;

    // Detect if content exceeds single A4 printable page height (~1060px)
    const isMultiPage = (containerRef.current.scrollHeight || 0) > 1060;

    const printFrame = document.createElement("iframe");
    printFrame.style.position = "fixed";
    printFrame.style.right = "0";
    printFrame.style.bottom = "0";
    printFrame.style.width = "0";
    printFrame.style.height = "0";
    printFrame.style.border = "0";
    document.body.appendChild(printFrame);

    const doc = printFrame.contentWindow?.document;
    if (!doc) return;

    doc.open();
    const docTitle = `Quotation_${displayedQuotation.ref_no || displayedQuotation.quotation_no || "Document"}${isViewingArchive ? `_v${displayedQuotation.version}` : ""}`;
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${docTitle}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 8mm 10mm;
              ${
                isMultiPage
                  ? `@bottom-center {
                content: "Page " counter(page) " of " counter(pages);
                font-size: 7.5pt;
                font-weight: 700;
                color: #334155;
              }`
                  : `@bottom-center {
                content: none;
              }`
              }
            }
            * {
              box-sizing: border-box;
            }
            html, body {
              margin: 0;
              padding: 0;
              background: #ffffff;
              color: #0f172a;
              font-family: Arial, Helvetica, sans-serif;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            #quotation-pdf-root {
              width: 100% !important;
              max-width: 794px !important;
              margin: 0 auto !important;
              padding: 0 !important;
              box-shadow: none !important;
              background: #ffffff !important;
            }
            .rich-text-content {
              font-size: 8.5px !important;
              line-height: 1.4 !important;
              color: #1e293b !important;
            }
            .rich-text-content table {
              width: 100% !important;
              border-collapse: collapse !important;
              margin: 4px 0 6px 0 !important;
              page-break-inside: avoid !important;
            }
            .rich-text-content th,
            .rich-text-content td {
              border: 1px solid #cbd5e1 !important;
              padding: 4px 6px !important;
              font-size: 8px !important;
              line-height: 1.3 !important;
              text-align: left !important;
              vertical-align: top !important;
            }
            .rich-text-content th {
              background-color: #f1f5f9 !important;
              font-weight: 700 !important;
              color: #0f172a !important;
            }
            .rich-text-content h1 {
              font-size: 11px !important;
              font-weight: 700 !important;
              margin: 4px 0 2px 0 !important;
              color: #0f172a !important;
            }
            .rich-text-content h2 {
              font-size: 10px !important;
              font-weight: 700 !important;
              margin: 3px 0 2px 0 !important;
              color: #0f172a !important;
            }
            .rich-text-content h3 {
              font-size: 9px !important;
              font-weight: 700 !important;
              margin: 2px 0 1px 0 !important;
              color: #0f172a !important;
            }
            .rich-text-content p {
              margin: 0 0 3px 0 !important;
            }
            .rich-text-content ul,
            .rich-text-content ol {
              margin: 2px 0 4px 0 !important;
              padding-left: 16px !important;
            }
            .rich-text-content li {
              margin-bottom: 2px !important;
            }
            .rich-text-content blockquote {
              border-left: 2px solid #94a3b8 !important;
              padding-left: 8px !important;
              margin: 3px 0 !important;
              font-style: italic !important;
            }
            .rich-text-content hr {
              border: none !important;
              border-top: 1px solid #cbd5e1 !important;
              margin: 4px 0 !important;
            }
            ${
              isMultiPage
                ? `.print-page-number::after {
              content: "Page " counter(page) " of " counter(pages);
            }`
                : `.print-page-number {
              display: none !important;
            }`
            }
          </style>
        </head>
        <body class="${isMultiPage ? "multi-page" : "single-page"}">
          ${containerRef.current.innerHTML}
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      try {
        printFrame.contentWindow?.focus();
        printFrame.contentWindow?.print();
      } catch (err) {
        console.error("Print error:", err);
      } finally {
        setTimeout(() => {
          if (printFrame.parentNode) {
            printFrame.parentNode.removeChild(printFrame);
          }
        }, 1000);
      }
    }, 300);
  };

  // Handlers for approval actions
  const handleConfirmSubmitForApproval = async () => {
    try {
      await submitForApproval({
        quotationId: quotation._id,
        leadId: leadId || undefined,
      }).unwrap();
      toast.success(`Quotation ${quotation.quotation_no} submitted for signatory approval`);
      refetch();
    } catch {
      toast.error("Failed to submit quotation for approval");
    }
  };

  const handleConfirmApprove = async () => {
    try {
      await approveQuotation({
        quotationId: quotation._id,
        leadId: leadId || undefined,
      }).unwrap();
      toast.success(`Quotation ${quotation.quotation_no} approved successfully`);
      setShowApproveModal(false);
      refetch();
    } catch {
      toast.error("Failed to approve quotation");
    }
  };

  const handleMarkSent = async () => {
    try {
      await updateQuotation({
        quotationId: quotation._id,
        leadId: leadId || "",
        body: { status: "sent" },
      }).unwrap();
      toast.success(`Quotation ${quotation.quotation_no} marked as Sent`);
      refetch();
    } catch {
      toast.error("Failed to mark quotation as sent");
    }
  };

  const handleConfirmAccept = async () => {
    try {
      await updateQuotation({
        quotationId: quotation._id,
        leadId: leadId || "",
        body: { status: "accepted" },
      }).unwrap();
      toast.success(`Quotation ${quotation.quotation_no} marked as Accepted`);
      setShowAcceptModal(false);
      refetch();
    } catch {
      toast.error("Failed to mark quotation as accepted");
    }
  };

  const handleConfirmOnHold = async (newStatus: "on_hold" | "sent") => {
    try {
      await updateQuotation({
        quotationId: quotation._id,
        leadId: leadId || "",
        body: { status: newStatus },
      }).unwrap();
      toast.success(
        newStatus === "on_hold"
          ? `Quotation ${quotation.quotation_no} put On Hold`
          : `Quotation ${quotation.quotation_no} resumed`
      );
      setShowOnHoldModal(false);
      refetch();
    } catch {
      toast.error("Failed to update quotation status");
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectionReason.trim()) {
      toast.error("Please provide a reason for rejecting this quotation");
      return;
    }
    try {
      await rejectQuotation({
        quotationId: quotation._id,
        leadId: leadId || undefined,
        rejection_reason: rejectionReason.trim(),
      }).unwrap();
      toast.success(`Quotation ${quotation.quotation_no} rejected`);
      setShowRejectModal(false);
      setRejectionReason("");
      refetch();
    } catch {
      toast.error("Failed to reject quotation");
    }
  };

  const handleOpenEditTerms = () => {
    const initialTerms =
      displayedQuotation?.terms_and_conditions && displayedQuotation.terms_and_conditions.length > 0
        ? [...displayedQuotation.terms_and_conditions]
        : [""];
    setEditableTerms(initialTerms);
    setIsEditingTerms(true);
  };

  const handleUpdateTerm = (idx: number, html: string) => {
    setEditableTerms((prev) => prev.map((t, i) => (i === idx ? html : t)));
  };

  const handleAddTerm = () => {
    setEditableTerms((prev) => [...prev, ""]);
  };

  const handleRemoveTerm = (idx: number) => {
    setEditableTerms((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      return next.length > 0 ? next : [""];
    });
  };

  const handleMoveTerm = (idx: number, direction: "up" | "down") => {
    setEditableTerms((prev) => {
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[targetIdx];
      copy[targetIdx] = copy[idx];
      copy[idx] = temp;
      return copy;
    });
  };

  const handleApplyMasterTemplate = (templateId: string) => {
    if (!templateId || !masterTermsData) return;
    const items =
      masterTermsData.terms_and_conditions ||
      (masterTermsData as any)?.data ||
      (masterTermsData as any)?.items ||
      masterTermsData;
    const found = Array.isArray(items) ? items.find((t: any) => t._id === templateId) : null;
    if (!found) return;

    const newLines = (found.terms_text || [])
      .map((row: any) => (typeof row === "string" ? row : row.text))
      .filter(Boolean);

    if (newLines.length > 0) {
      setEditableTerms((prev) => {
        const hasOnlyEmpty = prev.length === 1 && !isNonEmptyRichText(prev[0]);
        return hasOnlyEmpty ? newLines : [...prev, ...newLines];
      });
      toast.success(`Loaded terms from "${found.title}" template`);
    }
  };

  const handleSaveTerms = async () => {
    if (!quotation) return;
    try {
      const cleanTerms = editableTerms.filter(
        (t) => isNonEmptyRichText(t) || (typeof t === "string" && t.trim().length > 0)
      );
      await updateQuotation({
        quotationId: quotation._id,
        leadId: leadId || "",
        body: {
          terms_and_conditions: cleanTerms,
          change_summary: "Updated quotation terms and conditions via rich editor",
        },
      }).unwrap();
      toast.success("Terms & Conditions updated successfully");
      setIsEditingTerms(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to save terms & conditions");
    }
  };

  const handleOpenEditItemDescription = (idx: number) => {
    const item = (displayedQuotation?.items || [])[idx];
    if (!item) return;
    setEditingItemIdx(idx);
    setEditingItemName(item.product_name || `Item #${idx + 1}`);
    setEditingItemDescription(item.description || "");
  };

  const handleSaveItemDescription = async () => {
    if (editingItemIdx === null || !quotation) return;
    try {
      const currentItems = (quotation.items || []).map((it, idx) => {
        if (idx === editingItemIdx) {
          return {
            ...it,
            description: editingItemDescription,
          };
        }
        return it;
      });

      await updateQuotation({
        quotationId: quotation._id,
        leadId: leadId || "",
        body: {
          items: currentItems,
          change_summary: `Updated rich specifications for ${editingItemName}`,
        },
      }).unwrap();
      toast.success(`Specifications updated for ${editingItemName}`);
      setEditingItemIdx(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to update item specifications");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Navigation & Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href={`${portalHome}/quotations`}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
            title="Back to Quotations"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
                {displayedQuotation.ref_no || displayedQuotation.quotation_no}
              </h1>
              <span
                className={`rounded-lg border px-2.5 py-0.5 text-xs font-black transition-all ${
                  isViewingArchive
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/80 dark:text-amber-300"
                    : "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950 dark:text-indigo-300"
                }`}
              >
                v{displayedQuotation.version || 1} {isViewingArchive ? "(Archived)" : ""}
              </span>
              {getStatusBadge()}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Customer: <span className="font-semibold text-slate-700 dark:text-slate-200">{displayedQuotation.customer_name || "N/A"}</span>
              {displayedQuotation.subject ? ` • ${displayedQuotation.subject}` : ""}
            </p>

            {/* Version Switcher Bar */}
            {availableVersions.length > 1 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                  <History className="h-3.5 w-3.5" /> Versions:
                </span>
                {availableVersions.map((v) => {
                  const isCurrent = v === currentVersion;
                  const isSelected = activeVersion === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVersion(isCurrent ? null : v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-all cursor-pointer ${
                        isSelected
                          ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-900"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      }`}
                    >
                      v{v}
                      {isCurrent ? (
                        <span className="ml-0.5 rounded px-1 py-0.2 text-[9px] font-extrabold uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Current
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setCompareFromVersion(activeVersion > 1 ? activeVersion - 1 : 1);
                    setCompareToVersion(activeVersion === currentVersion && currentVersion > 1 ? currentVersion : currentVersion);
                    setShowCompareModal(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/60 dark:text-indigo-300 cursor-pointer ml-1 transition"
                  title="Compare versions side-by-side"
                >
                  <GitCompare className="h-3.5 w-3.5" />
                  Compare
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Action Toolbar Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Historical Mode: Locked Actions & Return to Current */}
          {isViewingArchive ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedVersion(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-md hover:bg-indigo-700 cursor-pointer transition-all"
              >
                <ArrowLeft className="h-4 w-4" /> View Current (v{currentVersion})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompareFromVersion(activeVersion);
                  setCompareToVersion(currentVersion);
                  setShowCompareModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 shadow-xs hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950 dark:text-indigo-300 cursor-pointer transition-colors"
              >
                <GitCompare className="h-4 w-4" /> Compare with Current
              </button>
            </>
          ) : (
            <>
              {/* Edit quotation button */}
              {canEdit && isCurrentVersion && (
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 shadow-xs hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300 cursor-pointer transition-all"
                >
                  <Pencil className="h-4 w-4" /> Edit
                </button>
              )}

              {/* Copy quotation button */}
              {canManageQuotations(authUser) && isCurrentVersion && (
                <button
                  type="button"
                  onClick={() => setShowCopyLeadModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 cursor-pointer transition-all"
                  title="Copy this quotation for a target lead"
                >
                  <Copy className="h-4 w-4 text-indigo-500" /> Copy
                </button>
              )}

              {/* Submit for approval button */}
              {canSubmit && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirmSubmitForApproval}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white shadow-md hover:bg-primary-hover disabled:opacity-50 cursor-pointer transition-all"
                >
                  <Send className="h-4 w-4" /> Send for Approval
                </button>
              )}

              {/* Strict Signatory Approve / Reject Buttons */}
              {isPending && isSignatory && (
                <>
                  <button
                    type="button"
                    disabled={isApproving || isRejecting}
                    onClick={() => setShowApproveModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50 cursor-pointer transition-all"
                  >
                    <Check className="h-4 w-4" /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={isApproving || isRejecting}
                    onClick={() => {
                      setRejectionReason("");
                      setShowRejectModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300 disabled:opacity-50 cursor-pointer transition-all"
                  >
                    <X className="h-4 w-4" /> Reject
                  </button>
                </>
              )}

              {/* Approved Status: Mark as Sent button */}
              {quotation.status === "approved" && (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={handleMarkSent}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 cursor-pointer transition-all"
                >
                  <Send className="h-4 w-4" /> Mark as Sent
                </button>
              )}

              {/* Approved / Sent / In Negotiation / On Hold Status Action Buttons */}
              {(quotation.status === "approved" || quotation.status === "sent" || quotation.status === "in_negotiation" || quotation.status === "on_hold") && (
                <>
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => setShowAcceptModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-md hover:bg-teal-700 disabled:opacity-50 cursor-pointer transition-all"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Mark Accepted
                  </button>

                  {quotation.status === "on_hold" ? (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => setShowOnHoldModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-md hover:bg-amber-700 disabled:opacity-50 cursor-pointer transition-all"
                    >
                      <Send className="h-4 w-4" /> Resume Quotation
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => setShowOnHoldModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-300 disabled:opacity-50 cursor-pointer transition-all"
                    >
                      <PauseCircle className="h-4 w-4" /> Put On Hold
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isUpdating || isRejecting}
                    onClick={() => setShowCustomerRejectModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300 disabled:opacity-50 cursor-pointer transition-all"
                  >
                    <XCircle className="h-4 w-4" /> Customer Rejected
                  </button>
                </>
              )}

              {/* Extend Validity Button (hidden for won/converted/rejected) */}
              {!isWonOrConvertedQuotationOrLead(quotation) && quotation.status !== "rejected" && (
                <button
                  type="button"
                  onClick={() => setShowExtendValidityModal(true)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer ${
                    isQuotationExpired(quotation)
                      ? "bg-rose-600 text-white hover:bg-rose-700 shadow-rose-600/30 shadow-md"
                      : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/60 dark:text-indigo-300"
                  }`}
                >
                  <Calendar className="h-4 w-4" />
                  Extend Validity
                </button>
              )}

              {/* Email Button */}
              {canEmail && (
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 shadow-xs hover:bg-blue-100 dark:border-blue-900/50 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer transition-colors"
                >
                  <Mail className="h-4 w-4" /> Send Email
                </button>
              )}
            </>
          )}

          {/* Download Vector PDF Button */}
          <button
            type="button"
            disabled={!canViewPdf || downloadingPdf}
            onClick={handleDownloadPdf}
            title={canViewPdf ? `Download PDF (v${displayedQuotation.version || 1})` : "PDF preview is locked for non-signatories prior to approval"}
            className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer ${
              !canViewPdf ? "opacity-60 cursor-not-allowed" : ""
            }`}
          >
            <Download className="h-4 w-4 text-primary" />
            {downloadingPdf ? "Generating..." : `Download PDF (v${displayedQuotation.version || 1})`}
          </button>

          {/* Print / PDF Button (renders displayed version) */}
          <button
            type="button"
            disabled={!canViewPdf}
            onClick={handlePrint}
            title={canViewPdf ? `Print / Download PDF Letterhead (v${displayedQuotation.version || 1})` : "PDF preview is locked for non-signatories prior to approval"}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer ${
              canViewPdf
                ? "bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                : "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 opacity-80 cursor-not-allowed"
            }`}
          >
            {canViewPdf ? <Printer className="h-4 w-4" /> : <Lock className="h-4 w-4 text-amber-600" />}
            {canViewPdf ? `Print PDF (v${displayedQuotation.version || 1})` : "PDF Restricted"}
          </button>
        </div>
      </div>

      {/* Historical Version Notice Banner */}
      {isViewingArchive && selectedRevisionSnapshot && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 shadow-xs dark:border-amber-900/60 dark:bg-amber-950/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white shadow-xs">
                <History className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                  Viewing Historical Version v{activeVersion} (Archived Snapshot)
                  <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-200">
                    Read-Only
                  </span>
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Snapshot saved on {selectedRevisionSnapshot.saved_at ? new Date(selectedRevisionSnapshot.saved_at).toLocaleString("en-IN") : "N/A"}
                  {selectedRevisionSnapshot.saved_by ? ` by ${typeof selectedRevisionSnapshot.saved_by === "object" ? selectedRevisionSnapshot.saved_by.name : "Staff"}` : ""}.
                  Total: <strong>{formatCurrencyINR(selectedRevisionSnapshot.grand_total || 0)}</strong> with {selectedRevisionSnapshot.items?.length || 0} item(s).
                  Workflow status actions are locked in historical view.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCompareFromVersion(activeVersion);
                  setCompareToVersion(currentVersion);
                  setShowCompareModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 shadow-xs hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200 cursor-pointer transition"
              >
                <GitCompare className="h-3.5 w-3.5 text-amber-600" /> Compare with Current
              </button>
              <button
                type="button"
                onClick={() => setSelectedVersion(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-amber-700 cursor-pointer transition"
              >
                Return to Current (v{currentVersion})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expired Status Banner */}
      {isQuotationExpired(quotation) && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50/90 p-4 shadow-xs dark:border-rose-900/60 dark:bg-rose-950/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-rose-950 dark:text-rose-100">
                  Quotation Expired on {quotation.valid_until ? new Date(quotation.valid_until).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "N/A"}
                </h3>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  This proposal has passed its validity window. Direct Order conversion and client communication are paused until validity is extended.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowExtendValidityModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-rose-600/30 hover:bg-rose-700 transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Extend Validity Now
            </button>
          </div>
        </div>
      )}

      {/* Expiring Soon Banner */}
      {!isQuotationExpired(quotation) && isQuotationExpiringSoon(quotation) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-3.5 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 animate-pulse" />
            <span>
              <strong>Attention:</strong> This quotation expires on {quotation.valid_until ? new Date(quotation.valid_until).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "N/A"} ({getQuotationExpiryInfo(quotation).label}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowExtendValidityModal(true)}
            className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 hover:underline dark:text-amber-300 cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5" /> Extend Validity
          </button>
        </div>
      )}

      {/* Visual Lifecycle Stepper */}
      <QuotationLifecycleStepper quotation={quotation} />

      {/* Accepted Status Banner */}
      {quotation.status === "accepted" && !quotation.conversion?.sale_id && (
        <div className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50 via-emerald-50 to-teal-50/80 p-5 text-teal-950 dark:border-teal-900/50 dark:bg-gradient-to-r dark:from-teal-950/40 dark:via-emerald-950/40 dark:to-teal-950/30 dark:text-teal-100 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-md shadow-teal-600/20">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-black flex items-center gap-2">
                  Client Accepted Quotation (Deal Won)
                  <span className="rounded-full bg-teal-200 px-2.5 py-0.5 text-[11px] font-bold text-teal-900 dark:bg-teal-900 dark:text-teal-200">
                    Accepted
                  </span>
                </h4>
                <p className="mt-0.5 text-xs text-teal-800 dark:text-teal-300">
                  Client has accepted this commercial proposal. Send it to Sales to book revenue and track payments.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSendToSalesOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700 transition-colors cursor-pointer"
            >
              <span>Send to Sales</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Converted to Sale Banner */}
      {(quotation.status === "converted" || Boolean(quotation.conversion?.sale_id)) && (
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50/80 p-5 text-emerald-950 dark:border-emerald-900/50 dark:bg-gradient-to-r dark:from-emerald-950/40 dark:via-teal-950/40 dark:to-emerald-950/30 dark:text-emerald-100 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-black flex items-center gap-2">
                  Booked in Sales
                  <span className="rounded-full bg-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-200">
                    {typeof quotation.conversion?.sale_id === "object"
                      ? quotation.conversion?.sale_id?.sale_no || "Sale Created"
                      : "Sale Created"}
                  </span>
                </h4>
                <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                  This quotation has been converted into an active Sale record.
                </p>
              </div>
            </div>
            {quotation.conversion?.sale_id && (
              <Link
                href={`${portalHome}/sales/${
                  typeof quotation.conversion.sale_id === "object"
                    ? quotation.conversion.sale_id._id
                    : quotation.conversion.sale_id
                }`}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
              >
                <span>View Sale</span>
                <ChevronRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Rejection Notice Banner */}
      {isRejected && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-start gap-3">
            <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
            <div>
              <h4 className="text-sm font-extrabold">Quotation Rejected</h4>
              <p className="mt-1 text-xs leading-relaxed">
                {quotation.rejection_reason || "No specific reason was provided by the signatory."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tabs Navigation Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-white/10 no-scrollbar">
        {[
          { id: "preview", label: "Quotation Document", icon: FileText },
          {
            id: "items",
            label: `Line Items & Terms (${displayedQuotation.items?.length || 0})`,
            icon: ShoppingCart,
          },
          {
            id: "versions",
            label: `Version History (${availableVersions.length})`,
            icon: History,
          },
          {
            id: "catalogs",
            label: `Attached Catalogues (${displayedQuotation.catalogs?.length || 0})`,
            icon: BookOpen,
          },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex items-center gap-2 whitespace-nowrap px-4 py-3 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Quotation Document & Letterhead */}
      {activeTab === "preview" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Letterhead PDF Container (8 Cols) */}
          <div className="lg:col-span-8 flex flex-col items-center">
            {!canViewPdf ? (
              <div className="my-8 w-full max-w-md rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xl dark:border-amber-900/40 dark:bg-slate-900">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                  <Lock className="h-7 w-7" />
                </div>
                <h4 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                  PDF Preview Restricted
                </h4>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  This quotation is currently <strong>Pending Signatory Approval</strong>.
                </p>
                <p className="mt-3 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 p-3 rounded-xl dark:bg-amber-950/40 font-semibold leading-relaxed">
                  Only the assigned signatory (<strong>{quotation.signatory_name || "Authorized Signatory"}</strong>) can preview or download the PDF prior to approval. Creators can preview and download the PDF after approval.
                </p>
              </div>
            ) : (
              <div
                ref={containerRef}
                className="w-full max-w-[794px] bg-white shadow-xl rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 flex justify-center"
              >
                <QuotationPdfTemplate
                  quotation={displayedQuotation}
                  portalLabel="Lead Manager"
                  downloadedBy={downloadedBy}
                />
              </div>
            )}
          </div>

          {/* Right Column: Metadata Cards (4 Cols) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Quotation Summary Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-slate-900 space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" /> Quotation Summary
              </h3>
              
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500">Quotation No:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{displayedQuotation.quotation_no}</span>
                </div>
                {displayedQuotation.ref_no && (
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                    <span className="text-slate-500">Ref No:</span>
                    <span className="font-bold text-slate-900 dark:text-white">{displayedQuotation.ref_no}</span>
                  </div>
                )}
                {displayedQuotation.customer_ref && (
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                    <span className="text-slate-500">Customer Ref:</span>
                    <span className="font-bold text-slate-900 dark:text-white">{displayedQuotation.customer_ref}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500">Quotation Date:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {displayedQuotation.quotation_date ? new Date(displayedQuotation.quotation_date).toLocaleDateString("en-IN") : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500">Valid Until:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {displayedQuotation.valid_until ? new Date(displayedQuotation.valid_until).toLocaleDateString("en-IN") : "N/A"}
                    {displayedQuotation.validity_days ? ` (${displayedQuotation.validity_days} days)` : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Customer / Party Info Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-slate-900 space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" /> Customer Details
              </h3>

              <div className="space-y-2 text-xs">
                <div className="font-bold text-sm text-slate-900 dark:text-white">
                  {displayedQuotation.customer_name || "N/A"}
                </div>
                {displayedQuotation.kind_attn && (
                  <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" /> Kind Attn: {displayedQuotation.kind_attn}
                  </div>
                )}
                {displayedQuotation.phone && (
                  <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" /> {displayedQuotation.phone}
                  </div>
                )}
                {displayedQuotation.email && (
                  <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" /> {displayedQuotation.email}
                  </div>
                )}
                {displayedQuotation.gstin && (
                  <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-slate-400" /> GSTIN: {displayedQuotation.gstin}
                  </div>
                )}
                {(() => {
                  const addr = displayedQuotation.address;
                  const line1 = addr?.address_line_1?.trim() || "";
                  const cityVal = addr?.city?.trim() || "";
                  const districtVal = addr?.district?.trim() || "";
                  const stateVal = addr?.state?.trim() || "";
                  const pincodeVal = addr?.pincode?.trim() || "";
                  const countryVal = addr?.country?.trim() || "";
                  const hasAnyAddress = Boolean(line1 || cityVal || districtVal || stateVal || pincodeVal);
                  if (!hasAnyAddress) return null;

                  const dedupedGeo = [cityVal, districtVal, stateVal].filter(
                    (v, idx, arr) =>
                      Boolean(v) &&
                      arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx
                  );
                  const mainLine = [line1, ...dedupedGeo].filter(Boolean).join(", ");

                  return (
                    <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300 space-y-1.5">
                      <div>
                        {mainLine}
                        {pincodeVal ? `${mainLine ? " - " : ""}${pincodeVal}` : ""}
                        {countryVal ? `${mainLine || pincodeVal ? ", " : ""}${countryVal}` : ""}
                      </div>
                      {(stateVal || districtVal || cityVal) && (
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 border-t border-slate-200/70 pt-1 text-[10px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                          {stateVal && <span><strong className="text-slate-600 dark:text-slate-300">State:</strong> {stateVal}</span>}
                          {districtVal && <span><strong className="text-slate-600 dark:text-slate-300">District:</strong> {districtVal}</span>}
                          {cityVal && <span><strong className="text-slate-600 dark:text-slate-300">City / Town:</strong> {cityVal}</span>}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Financial Breakdown Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-slate-900 space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-emerald-600" /> Financial Summary
              </h3>

              <div className="space-y-2 text-xs">
                {Boolean(displayedQuotation.total_discount && displayedQuotation.total_discount > 0) ? (
                  <>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Gross Total:</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatCurrencyINR((displayedQuotation.subtotal || 0) + (displayedQuotation.total_discount || 0))}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                      <span>Total Discount:</span>
                      <span className="font-semibold">-{formatCurrencyINR(displayedQuotation.total_discount || 0)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Taxable Subtotal:</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{formatCurrencyINR(displayedQuotation.subtotal || 0)}</span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Subtotal ({displayedQuotation.items?.length || 0} items):</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{formatCurrencyINR(displayedQuotation.subtotal || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span className="flex items-center gap-1.5">
                    Total GST:
                    {displayedQuotation.gst_enabled === false && !displayedQuotation.gst_text?.trim() && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                        Exempt
                      </span>
                    )}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {displayedQuotation.gst_enabled === false
                      ? displayedQuotation.gst_text?.trim() || "₹0.00"
                      : formatCurrencyINR(displayedQuotation.total_gst || 0)}
                  </span>
                </div>
                {Boolean(displayedQuotation.round_off) && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Round Off:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{formatCurrencyINR(displayedQuotation.round_off || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-white/10 text-sm font-black text-slate-900 dark:text-white">
                  <span>Grand Total:</span>
                  <span className="text-emerald-600 dark:text-emerald-400">{formatCurrencyINR(displayedQuotation.grand_total || 0)}</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 italic">
                  &ldquo;{(displayedQuotation.amount_in_words && displayedQuotation.amount_in_words.trim()) || numberToIndianWords(displayedQuotation.grand_total) || "Zero Rupees Only"}&rdquo;
                </div>
              </div>
            </div>

            {/* Signatory & Creator Info Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-slate-900 space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" /> Signatory & Creator
              </h3>

              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Authorized Signatory</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {displayedQuotation.signatory_name || "Authorized Signatory"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {displayedQuotation.signatory_designation || "Signatory"}
                  </div>
                  {displayedQuotation.signatory_email && (
                    <div className="text-[11px] text-slate-400 truncate">{displayedQuotation.signatory_email}</div>
                  )}
                </div>

                {(displayedQuotation.sales_person_name ||
                  displayedQuotation.sales_person_user ||
                  (displayedQuotation.secondary_sales_persons && displayedQuotation.secondary_sales_persons.length > 0)) && (
                  <div className="rounded-xl bg-emerald-50/60 p-3 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Sales Representative (Internal)
                      </div>
                      <span className="rounded-full bg-emerald-600/15 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        Primary
                      </span>
                    </div>
                    {(displayedQuotation.sales_person_name || displayedQuotation.sales_person_user) && (
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                          {displayedQuotation.sales_person_name ||
                            (typeof displayedQuotation.sales_person_user === "object" ? displayedQuotation.sales_person_user?.name : "") ||
                            "Sales Executive"}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {displayedQuotation.sales_person_designation || "Sales Department"}
                        </div>
                        {(displayedQuotation.sales_person_phone || displayedQuotation.sales_person_email) && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {[displayedQuotation.sales_person_phone, displayedQuotation.sales_person_email].filter(Boolean).join(" • ")}
                          </div>
                        )}
                      </div>
                    )}
                    {displayedQuotation.secondary_sales_persons && displayedQuotation.secondary_sales_persons.length > 0 && (
                      <div className="border-t border-emerald-200/70 pt-2 dark:border-emerald-900/40 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-400/80">
                          Secondary ({displayedQuotation.secondary_sales_persons.length})
                        </div>
                        <div className="space-y-1">
                          {displayedQuotation.secondary_sales_persons.map((sec, idx) => {
                            const uObj = typeof sec.user === "object" && sec.user !== null ? sec.user : null;
                            const name = sec.name || uObj?.name || sec.email || uObj?.email || "Sales Rep";
                            const desig = sec.designation || uObj?.designation || "";
                            const contact = [sec.phone || uObj?.phone, sec.email || uObj?.email].filter(Boolean).join(" • ");
                            return (
                              <div key={String(uObj?._id || sec.user || idx)} className="text-[11px]">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">{name}</span>
                                {desig && <span className="text-slate-500 dark:text-slate-400"> • {desig}</span>}
                                {contact && <div className="text-[10px] text-slate-500 dark:text-slate-400">{contact}</div>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Departments (Internal Purpose) */}
                {(() => {
                  const depts = getLeadDepartments(displayedQuotation as any);
                  if (depts.length === 0) return null;
                  return (
                    <div className="rounded-xl bg-purple-50/60 p-3 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/30">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400">
                        Departments (Internal)
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {depts.map((d) => (
                          <span
                            key={d}
                            className="inline-flex items-center rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-purple-800 shadow-2xs ring-1 ring-purple-200 dark:bg-purple-900 dark:text-purple-200 dark:ring-purple-700"
                          >
                            {getDeptLabel(d)}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {quotation.created_by && (
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quotation Creator</div>
                    <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {quotation.created_by.name || quotation.created_by.email || "System"}
                    </div>
                    {quotation.createdAt && (
                      <div className="text-[11px] text-slate-400">
                        Created: {new Date(quotation.createdAt).toLocaleDateString("en-IN")}
                      </div>
                    )}
                  </div>
                )}

                {(quotation.updated_by || quotation.updatedAt) && (
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Last Updated By</div>
                    <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {typeof quotation.updated_by === "object" && quotation.updated_by !== null
                        ? quotation.updated_by.name || quotation.updated_by.email || "System"
                        : quotation.created_by?.name || quotation.created_by?.email || "System"}
                    </div>
                    {quotation.updatedAt && (
                      <div className="text-[11px] text-slate-400">
                        Updated:{" "}
                        {new Date(quotation.updatedAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Line Items & Commercials */}
      {activeTab === "items" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-white/10 dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-white/10">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-primary" /> Line Items &amp; Technical Specifications
                </h3>
                <p className="text-xs text-slate-500">
                  {displayedQuotation.items?.length || 0} item{(displayedQuotation.items?.length || 0) !== 1 ? "s" : ""} included in this quotation • Rich formatting supported
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500">Grand Total: </span>
                <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                  {formatCurrencyINR(displayedQuotation.grand_total || 0)}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/90 shadow-2xs dark:border-white/10">
              <table className="w-full text-left text-xs min-w-[980px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-white/10 dark:bg-slate-800/60">
                    <th className="py-3 px-3 w-12 text-center">#</th>
                    <th className="py-3 px-4 min-w-[340px]">Product / Technical Specifications</th>
                    <th className="py-3 px-3 w-28 text-center whitespace-nowrap">HSN Code</th>
                    <th className="py-3 px-3 w-24 text-right whitespace-nowrap">Qty</th>
                    <th className="py-3 px-3 w-32 text-right whitespace-nowrap">Unit Rate</th>
                    <th className="py-3 px-3 w-24 text-right whitespace-nowrap">Discount</th>
                    <th className="py-3 px-3 w-32 text-right whitespace-nowrap">Taxable</th>
                    <th className="py-3 px-3 w-24 text-right whitespace-nowrap">GST</th>
                    <th className="py-3 px-3 w-36 text-right whitespace-nowrap">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5 bg-white dark:bg-slate-900">
                  {(displayedQuotation.items || []).map((item, idx) => {
                    const isItemGstOff = displayedQuotation.gst_enabled === false || item.gst_enabled === false;
                    const itemGstLabel = isItemGstOff
                      ? item.gst_text?.trim() ||
                        (displayedQuotation.gst_enabled === false ? displayedQuotation.gst_text?.trim() : "") ||
                        "Exempt"
                      : `${item.gst_rate || 0}%`;
                    const gstAmount = (item.cgst_amount || 0) + (item.sgst_amount || 0) + (item.igst_amount || 0);
                    const itemTotal = (item.taxable_amount || 0) + (isItemGstOff ? 0 : gstAmount);
                    const prodId = idFromRef(item.product);
                    const prodType =
                      typeof item.product === "object" && item.product !== null
                        ? String((item.product as { product_type?: unknown }).product_type || "").toLowerCase()
                        : "";
                    const rowIsKit =
                      prodType === "kit" ||
                      isKitProductId(prodId, kitCompositionByProductId);
                    return (
                      <React.Fragment key={item._id || idx}>
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 align-top transition-colors">
                        <td className="py-3.5 px-3 text-center font-bold text-slate-400 text-xs">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-4 min-w-[340px]">
                          <div className="flex items-center gap-1.5 flex-wrap font-bold text-slate-900 dark:text-white text-xs leading-snug">
                            <span>{item.product_name}</span>
                            {rowIsKit && (
                              <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                                KIT
                              </span>
                            )}
                          </div>
                          {item.description ? (
                            <div className="mt-2 w-full max-w-xl overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-slate-800/40">
                              <RichTextDisplay
                                content={item.description}
                                className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed"
                              />
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 italic mt-1">
                              No technical specifications added
                            </div>
                          )}
                          {canEdit && isCurrentVersion && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditItemDescription(idx)}
                              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 transition cursor-pointer border border-blue-200/60 dark:border-blue-800/40"
                              title="Edit specifications with full rich text editor"
                            >
                              <Sparkles className="h-3 w-3" />
                              {item.description ? "Edit Specifications (Rich Editor)" : "+ Add Specifications (Rich Editor)"}
                            </button>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center text-slate-600 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                          {item.hsn_code || "—"}
                        </td>
                        <td className="py-3.5 px-3 text-right font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {item.quantity} {item.unit || ""}
                        </td>
                        <td className="py-3.5 px-3 text-right font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {formatCurrencyINR(item.rate)}
                        </td>
                        <td className="py-3.5 px-3 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {item.discount_percent ? `${item.discount_percent}%` : "—"}
                        </td>
                        <td className="py-3.5 px-3 text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {formatCurrencyINR(item.taxable_amount || 0)}
                        </td>
                        <td className="py-3.5 px-3 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {itemGstLabel}
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {formatCurrencyINR(itemTotal)}
                        </td>
                      </tr>
                      {rowIsKit && prodId && (
                        <KitBucketPreviewSubRow
                          colSpan={9}
                          kitProductId={prodId}
                          quantity={Number(item.quantity) || 1}
                          compositionByKitId={kitCompositionByProductId}
                          headerLabel="Kit bucket items"
                          onConfigureKit={
                            canEdit && isCurrentVersion
                              ? (kitId) => setConfigureKitId(kitId)
                              : undefined
                          }
                        />
                      )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Commercial Terms & Conditions Block with Rich Editor Support */}
            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-white/10">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    Commercial Terms &amp; Conditions
                  </h4>
                  <p className="text-xs text-slate-500">
                    {(displayedQuotation.terms_and_conditions || []).length} condition{((displayedQuotation.terms_and_conditions || []).length !== 1) ? "s" : ""} configured for this quotation
                  </p>
                </div>
                {canEdit && isCurrentVersion && !isEditingTerms && (
                  <button
                    type="button"
                    onClick={handleOpenEditTerms}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 transition cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Terms (Rich Editor)
                  </button>
                )}
              </div>

              {/* Terms View Mode */}
              {!isEditingTerms && (
                <>
                  {displayedQuotation.terms_and_conditions && displayedQuotation.terms_and_conditions.length > 0 ? (
                    <div className="space-y-3 pt-1">
                      {displayedQuotation.terms_and_conditions.map((term, tIdx) => (
                        <div
                          key={tIdx}
                          className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-white/5 dark:bg-slate-800/40"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300 mt-0.5">
                            {tIdx + 1}
                          </span>
                          <div className="flex-1 text-slate-800 dark:text-slate-200">
                            <RichTextDisplay content={term} />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-white/10">
                      <p className="text-xs text-slate-500">No terms and conditions configured for this quotation.</p>
                      {canEdit && isCurrentVersion && (
                        <button
                          type="button"
                          onClick={handleOpenEditTerms}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer hover:opacity-95"
                        >
                          <Sparkles className="h-3.5 w-3.5" /> Configure Terms with Rich Editor
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Terms Edit Mode */}
              {isEditingTerms && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/30 p-4 dark:border-blue-900/40 dark:bg-blue-950/20 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200/60 pb-3 dark:border-blue-900/40">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-primary" />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Editing Terms &amp; Conditions with Rich Editor
                      </span>
                    </div>

                    {/* Master Terms Template Quick-Apply */}
                    {masterTermsData && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500">Preset Template:</span>
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              handleApplyMasterTemplate(e.target.value);
                              e.target.value = "";
                            }
                          }}
                          className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          <option value="">Insert preset terms...</option>
                          {(
                            masterTermsData.terms_and_conditions ||
                            (masterTermsData as any)?.data ||
                            (masterTermsData as any)?.items ||
                            (Array.isArray(masterTermsData) ? masterTermsData : [])
                          ).map(
                            (tpl: any) => (
                              <option key={tpl._id} value={tpl._id}>
                                {tpl.title} ({tpl.terms_text?.length || 0} conditions)
                              </option>
                            )
                          )}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    {editableTerms.map((term, tIdx) => (
                      <div
                        key={tIdx}
                        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-white/10 dark:bg-slate-900 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-white/5">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-xs font-black text-primary">
                              {tIdx + 1}
                            </span>
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              Condition #{tIdx + 1}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={tIdx === 0}
                              onClick={() => handleMoveTerm(tIdx, "up")}
                              title="Move Up"
                              className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={tIdx === editableTerms.length - 1}
                              onClick={() => handleMoveTerm(tIdx, "down")}
                              title="Move Down"
                              className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveTerm(tIdx)}
                              title="Delete Condition"
                              className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 cursor-pointer ml-1"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <RichTextEditor
                          value={term}
                          onChange={(html) => handleUpdateTerm(tIdx, html)}
                          placeholder={`Enter condition line #${tIdx + 1} (e.g. Validity, Payment schedule, Delivery, Warranty)...`}
                          minHeight="60px"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleAddTerm}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-primary hover:text-primary dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" /> Add Another Condition
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingTerms(false);
                          setEditableTerms(displayedQuotation.terms_and_conditions || []);
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={handleSaveTerms}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
                      >
                        {isUpdating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        Save Terms &amp; Conditions
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Version History */}
      {activeTab === "versions" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-white/10 dark:bg-slate-900 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-white/10">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="h-4 w-4 text-indigo-500" /> Quotation Version History
              </h3>
              <p className="text-xs text-slate-500">
                Track full version snapshots, compare pricing and product revisions over time
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCompareFromVersion(activeVersion > 1 ? activeVersion - 1 : 1);
                setCompareToVersion(currentVersion);
                setShowCompareModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-300 transition cursor-pointer"
            >
              <GitCompare className="h-3.5 w-3.5" /> Compare Versions
            </button>
          </div>

          <div className="space-y-3">
            {/* Current Active Version Entry */}
            <div
              className={`rounded-2xl border p-4 text-xs space-y-2 transition-all ${
                activeVersion === currentVersion
                  ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30"
                  : "border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-emerald-800 dark:text-emerald-300">
                    Version {currentVersion}
                  </span>
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    Current Active
                  </span>
                  {activeVersion === currentVersion && (
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-slate-900">
                      Currently Selected
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">
                  Last updated:{" "}
                  {quotation.updatedAt
                    ? new Date(quotation.updatedAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "N/A"}
                  {typeof quotation.updated_by === "object" &&
                  quotation.updated_by !== null &&
                  (quotation.updated_by.name || quotation.updated_by.email)
                    ? ` by ${quotation.updated_by.name || quotation.updated_by.email}`
                    : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300 pt-1">
                <span>Total: <strong className="text-slate-900 dark:text-white font-bold">{formatCurrencyINR(quotation.grand_total || 0)}</strong></span>
                <span>{quotation.items?.length || 0} line items</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVersion(null);
                    setActiveTab("preview");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" /> View in Document Tab
                </button>
              </div>
            </div>

            {/* Historical Revisions */}
            {quotation.revision_history &&
              quotation.revision_history
                .slice()
                .reverse()
                .map((rev, idx) => {
                  const isSelected = activeVersion === rev.version;
                  return (
                    <div
                      key={rev._id || idx}
                      className={`rounded-2xl border p-4 text-xs space-y-2 transition-all ${
                        isSelected
                          ? "border-indigo-400 bg-indigo-50/70 shadow-xs dark:border-indigo-700 dark:bg-indigo-950/40"
                          : "border-slate-200 bg-slate-50/60 dark:border-white/5 dark:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-indigo-700 dark:text-indigo-400">
                            Version {rev.version}
                          </span>
                          {isSelected && (
                            <span className="rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              Viewing
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400">
                          {rev.saved_at
                            ? new Date(rev.saved_at).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : ""}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                        <span>Total: <strong className="text-slate-900 dark:text-white font-bold">{formatCurrencyINR(rev.grand_total || 0)}</strong></span>
                        <span>{rev.items?.length || 0} line items</span>
                        {rev.saved_by && (
                          <span className="text-slate-400">
                            Revised by {typeof rev.saved_by === "object" ? rev.saved_by.name : "Staff"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/60 dark:border-white/5">
                        <button
                          type="button"
                          onClick={() => {
                            setCompareFromVersion(rev.version);
                            setCompareToVersion(currentVersion);
                            setShowCompareModal(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          <GitCompare className="h-3.5 w-3.5 text-indigo-500" /> Compare with Current
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVersion(rev.version);
                            setActiveTab("preview");
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer shadow-xs"
                        >
                          <Eye className="h-3.5 w-3.5" /> View in Document Tab
                        </button>
                      </div>
                    </div>
                  );
                })}
          </div>
        </div>
      )}

      {/* Tab 4: Attached Catalogues & Technical Collateral */}
      {activeTab === "catalogs" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-slate-900">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-blue-600" />
                Attached Catalogues &amp; Technical Collateral ({displayedQuotation.catalogs?.length || 0})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Product brochures, technical specifications, and certificates linked to this quotation proposal.
              </p>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => setShowEditModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer shadow-2xs"
              >
                <Pencil className="h-3.5 w-3.5" />
                Manage Attached Catalogues
              </button>
            )}
          </div>

          {!displayedQuotation.catalogs || displayedQuotation.catalogs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center dark:border-white/10 dark:bg-slate-900">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <BookOpen className="h-7 w-7" />
              </div>
              <h4 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                No Catalogues Attached
              </h4>
              <p className="mt-2 text-xs text-slate-500 max-w-sm mx-auto">
                No product brochures or technical datasheets have been attached to this quotation yet.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Attach Catalogues to Quotation
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedQuotation.catalogs.map((catalogItem: any, idx: number) => {
                const catalog = typeof catalogItem === "object" ? catalogItem : { _id: String(catalogItem), title: `Catalogue #${idx + 1}` };
                const isPdf = catalog.mime_type?.includes("pdf") || catalog.filename?.endsWith(".pdf");
                return (
                  <div
                    key={catalog._id || idx}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:shadow-md dark:border-white/10 dark:bg-slate-900"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                          {isPdf ? <FileText className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
                        </div>
                        {catalog.category && (
                          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                            {String(catalog.category).replace("_", " ")}
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1" title={catalog.title}>
                            {catalog.title || catalog.original_name || "Document"}
                          </h4>
                          {catalog.code && (
                            <span className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded">
                              {catalog.code}
                            </span>
                          )}
                        </div>
                        {catalog.description && (
                          <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                            {catalog.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-white/5">
                        <span>{isPdf ? "PDF Document" : "Image File"}</span>
                        {catalog.size ? (
                          <>
                            <span>•</span>
                            <span>{formatBytes(catalog.size)}</span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => setPreviewingCatalogDoc(catalog)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const linkToCopy = catalog._id
                              ? `${LEAD_MANAGER_SERVICE_URL}/api/catalogs/${catalog._id}/file`
                              : catalog.url || "";
                            if (linkToCopy) {
                              navigator.clipboard.writeText(linkToCopy);
                              toast.success("Document link copied to clipboard");
                            }
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          title="Copy link"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <a
                          href={
                            catalog._id
                              ? `${LEAD_MANAGER_SERVICE_URL}/api/catalogs/${catalog._id}/file?download=1`
                              : catalog.download_url || catalog.url
                          }
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => {
                            if (catalog._id) {
                              trackCatalogDownload(catalog._id).catch(() => {});
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Approve Confirmation Modal */}
      {showApproveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Approve Quotation
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to approve quotation <strong>{quotation.quotation_no}</strong>? This will unlock the PDF preview and letterhead download for the creator.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowApproveModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isApproving}
                onClick={handleConfirmApprove}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
              >
                Confirm Approval
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Accept Confirmation Modal */}
      {showAcceptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-teal-600 dark:text-teal-400">
              <CheckCircle2 className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Mark Quotation as Accepted
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to mark quotation <strong>{quotation.quotation_no}</strong> as <strong>Accepted</strong> by customer?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAcceptModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleConfirmAccept}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-teal-700 cursor-pointer disabled:opacity-50"
              >
                Confirm Accepted
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <XCircle className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Reject Quotation
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Please specify the reason for rejecting quotation <strong>{quotation.quotation_no}</strong>:
            </p>
            <textarea
              rows={3}
              placeholder="Enter rejection reason..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-white/10 dark:bg-slate-800 dark:text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRejecting}
                onClick={handleConfirmReject}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* On Hold / Resume Confirmation Modal */}
      {showOnHoldModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <PauseCircle className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {quotation.status === "on_hold" ? "Resume Quotation?" : "Put Quotation On Hold?"}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {quotation.status === "on_hold"
                ? `Are you sure you want to resume Quotation #${quotation.quotation_no}? Status will return to active.`
                : `Are you sure you want to put Quotation #${quotation.quotation_no} on hold?`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOnHoldModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => handleConfirmOnHold(quotation.status === "on_hold" ? "sent" : "on_hold")}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-amber-700 cursor-pointer disabled:opacity-50"
              >
                {quotation.status === "on_hold" ? "Resume Quotation" : "Put On Hold"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Email Modal */}
      {emailModalOpen && (
        <SendQuotationEmailModal
          quotation={quotation}
          lead={
            quotation.lead && typeof quotation.lead === "object"
              ? (quotation.lead as LeadRecord)
              : null
          }
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
        />
      )}

      {/* Customer Rejection / Lost Deal Modal */}
      <CustomerRejectQuotationModal
        quotation={quotation}
        open={showCustomerRejectModal}
        onClose={() => {
          setShowCustomerRejectModal(false);
          refetch();
        }}
      />

      {/* Extend Quotation Validity Modal */}
      <ExtendQuotationValidityModal
        quotation={quotation}
        open={showExtendValidityModal}
        onClose={() => setShowExtendValidityModal(false)}
        onSuccess={() => refetch()}
      />

      {/* Send to Sales Modal */}
      <SendToSalesModal
        quotation={quotation}
        open={sendToSalesOpen}
        onClose={() => setSendToSalesOpen(false)}
        portalHome={portalHome}
        onSuccess={() => {
          refetch();
        }}
      />

      {/* Modal: Edit Line Item Rich Specifications */}
      {editingItemIdx !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-white/10 dark:bg-slate-800/60">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Product Specifications &amp; Scope (Rich Editor)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {editingItemName} • Use headings, bold, bullet points, tables, highlights, or links
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItemIdx(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <RichTextEditor
                value={editingItemDescription}
                onChange={setEditingItemDescription}
                placeholder="Enter detailed technical specifications, dimensions, features, tables, scope of supply, standard compliance..."
                minHeight="240px"
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/50 px-6 py-3.5 dark:border-white/10 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => setEditingItemIdx(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleSaveItemDescription}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-md shadow-primary/20 hover:opacity-95 transition cursor-pointer disabled:opacity-50"
              >
                {isUpdating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Save Specifications
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quotation Version Diff & Comparison Modal */}
      {showCompareModal && (
        <QuotationVersionDiffModal
          quotation={quotation}
          open={showCompareModal}
          onClose={() => setShowCompareModal(false)}
          initialFromVersion={compareFromVersion}
          initialToVersion={compareToVersion}
        />
      )}

      {/* Edit Quotation Modal */}
      {showEditModal && (
        <QuotationFormModal
          open={showEditModal}
          quotation={quotation}
          lead={
            quotation.lead && typeof quotation.lead === "object"
              ? (quotation.lead as LeadRecord)
              : null
          }
          portalHome={portalHome}
          onClose={() => setShowEditModal(false)}
          onSuccess={() => {
            setShowEditModal(false);
            refetch();
          }}
        />
      )}

      {/* Select Target Lead for Copy */}
      <CopyQuotationLeadModal
        open={showCopyLeadModal}
        quotation={quotation}
        portalHome={portalHome}
        onClose={() => setShowCopyLeadModal(false)}
        onConfirm={(targetLead) => {
          setShowCopyLeadModal(false);
          setCopyTargetLead(targetLead);
          setShowCopyFormModal(true);
        }}
      />

      {/* Copy Quotation Modal */}
      {showCopyFormModal && copyTargetLead && (
        <QuotationFormModal
          open={showCopyFormModal}
          quotation={quotation}
          lead={copyTargetLead}
          isCopy
          portalHome={portalHome}
          onClose={() => {
            setShowCopyFormModal(false);
            setCopyTargetLead(null);
          }}
          onSuccess={(created) => {
            setShowCopyFormModal(false);
            setCopyTargetLead(null);
            if (created?._id) {
              router.push(`${portalHome}/quotations/${created._id}`);
            } else {
              refetch();
            }
          }}
        />
      )}

      {/* Catalog Document Quick Preview Modal */}
      {previewingCatalogDoc && (
        <DocumentPreviewModal
          document={previewingCatalogDoc}
          isOpen={Boolean(previewingCatalogDoc)}
          onClose={() => setPreviewingCatalogDoc(null)}
        />
      )}

      {/* Configure Kit Bucket Items Modal */}
      <ProductDetailModal
        open={Boolean(configureKitId)}
        productId={configureKitId}
        create={false}
        initialTab="kit_items"
        onClose={() => setConfigureKitId(null)}
      />
    </div>
  );
}
