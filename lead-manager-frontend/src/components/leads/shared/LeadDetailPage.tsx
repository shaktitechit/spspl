/**
 * @fileoverview Lead Details Page with 3-Column Split-Pane Workspace, Interactive Lifecycle Stepper,
 * Sticky Contact Rail, Follow-Up Collaboration Hub, and Responsive Tabs.
 * @module components/leads/LeadDetailPage
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState, useMemo } from "react";
import {
  ArrowLeft,
  Pencil,
  UserCheck,
  Activity,
  CalendarPlus,
  CheckCircle,
  AlertTriangle,
  FileText,
  FilePlus,
  Paperclip,
  Clock,
  Building2,
  Phone,
  Mail,
  MapPin,
  Package,
  Layers,
  ExternalLink,
  Copy,
  Plus,
  Download,
  Trash2,
  Eye,
  CheckCircle2,
  XCircle,
  Send,
  ShoppingCart,
  RotateCcw,
  Trophy,
  Calendar,
  Check,
  X,
  Lock,
  Sparkles,
  ChevronRight,
  User,
  ShieldCheck,
  Tag,
  Link2,
  Unlink,
  MessageSquare,
  PauseCircle,
} from "lucide-react";
import {
  useGetLeadQuery,
  useChangeLeadStatusMutation,
  useListAttachmentsQuery,
  useCreateAttachmentMutation,
  useDeleteAttachmentMutation,
  useListLeadFollowUpsQuery,
  useListLeadQuotationsQuery,
  useUnlinkQuotationFromLeadMutation,
  useSubmitLeadQuotationForApprovalMutation,
  useApproveLeadQuotationMutation,
  useRejectLeadQuotationMutation,
  useUpdateLeadQuotationMutation,
  useGetCompanyInfoQuery,
  useListProductKitItemsQuery,
  type LeadRecord,
  type LeadFollowUpRecord,
  type LeadQuotationRecord,
} from "@/store/api";
import { useAppSelector } from "@/store/hooks";
import { toast } from "@/lib/toast";
import { mutationRejectedMessage } from "@/lib/mutationMessages";
import { PortalBusyOverlay } from "@/components/portal/shared/PortalBusyOverlay";
import { FilePreviewModal, useFilePreview } from "@/components/portal/shared/FilePreviewModal";
import {
  buildKitCompositionMap,
  idFromRef,
  isKitProductId,
} from "@/components/portal/shared/lib/kitBucketExpand";
import { KitBucketPreviewSubRow } from "@/components/portal/shared/orders/components/KitBucketPreviewSubRow";
import {
  formatCurrencyINR,
  formatLeadDate,
  formatLeadDateTime,
  formatLeadAssignees,
  splitLeadAssignees,
  isFollowUpOverdue,
  isFollowUpToday,
  isLeadAdmin,
  canAssignLead,
  canViewLeadPricing,
  canManageQuotations,
  leadLineValue,
  leadEstimatedValue,
  LEAD_STATUS_CONFIG,
  LEAD_PRIORITY_CONFIG,
  FOLLOWUP_TYPE_CONFIG,
  getDeptLabel,
  getLeadDepartments,
} from "../leadUtils";
import { AssignLeadModal } from "./modals/AssignLeadModal";
import { MarkWonModal } from "./modals/MarkWonModal";
import { MarkLostModal } from "./modals/MarkLostModal";
import { FollowUpModal } from "./modals/FollowUpModal";
import { CompleteFollowUpModal } from "./modals/CompleteFollowUpModal";
import { LinkQuotationModal } from "./modals/LinkQuotationModal";
import { LeadTimelineTab } from "./LeadTimelineTab";
import { QuotationFormModal } from "@/components/quotations/shared/modals/QuotationFormModal";
import { SendQuotationEmailModal } from "@/components/quotations/shared/modals/SendQuotationEmailModal";
import { CustomerRejectQuotationModal } from "@/components/quotations/shared/modals/CustomerRejectQuotationModal";
import { ExtendQuotationValidityModal } from "@/components/quotations/shared/modals/ExtendQuotationValidityModal";
import { buildQuotationPdf } from "@/components/quotations/shared/buildQuotationPdf";
import {
  isAssignedSignatory,
  canViewQuotationPdf,
  canEmailQuotation,
  canEditQuotation,
  canSubmitForApproval,
  isQuotationApproved,
  isQuotationExpired,
  isWonOrConvertedQuotationOrLead,
} from "@/components/quotations/quotationUtils";
import { FollowUpChatPanel } from "@/components/shared/followups/FollowUpChatPanel";
import { readSessionFromStorage } from "@/utils/authStorage";

import { DetailWorkspaceSkeleton } from "@/components/shared/Skeletons";

type Props = {
  leadId: string;
  portalHome?: string;
};

export function LeadDetailPage({ leadId, portalHome = "/dashboard" }: Props) {
  const router = useRouter();
  const reduxUser = useAppSelector((state) => state.auth.user);
  const sessionUser = useMemo(() => readSessionFromStorage()?.user || null, []);
  const authUser = (reduxUser || sessionUser) as any;
  const isAdmin = isLeadAdmin(authUser, portalHome);
  const showPricing = canViewLeadPricing(authUser, portalHome);

  const [activeTab, setActiveTab] = useState<
    "overview" | "products" | "followups" | "quotations" | "attachments" | "timeline"
  >("overview");

  // Modals state
  const [assignOpen, setAssignOpen] = useState(false);
  const [wonOpen, setWonOpen] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [quotationOpen, setQuotationOpen] = useState(false);
  const [linkQuotationOpen, setLinkQuotationOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<LeadQuotationRecord | null>(null);
  const openCreateQuotation = () => {
    setEditingQuotation(null);
    setQuotationOpen(true);
  };
  const openEditQuotation = (q: LeadQuotationRecord) => {
    setEditingQuotation(q);
    setQuotationOpen(true);
  };
  const [completingFollowUp, setCompletingFollowUp] = useState<LeadFollowUpRecord | null>(null);

  // File preview
  const {
    previewDoc,
    previewBlobUrl,
    previewLoading,
    openPreview,
    closePreview,
    downloadFile,
  } = useFilePreview(null);
  const [uploadRemarks, setUploadRemarks] = useState<string>("");

  const { data: lead, isLoading, isFetching, refetch } = useGetLeadQuery(leadId);
  const { data: kitItemsData } = useListProductKitItemsQuery({ paginate: "false" });
  const kitCompositionByProductId = useMemo(
    () => buildKitCompositionMap(kitItemsData),
    [kitItemsData],
  );
  const { data: attachments = [], refetch: refetchAttachments } = useListAttachmentsQuery({
    entity_type: "lead",
    entity_id: leadId,
  });

  const { data: followUps, refetch: refetchFollowUps } = useListLeadFollowUpsQuery(leadId);
  const { data: leadQuotations = [], refetch: refetchQuotations } = useListLeadQuotationsQuery(leadId);
  const activeQuotation = leadQuotations[0] || null;

  const [createAttachment, { isLoading: uploading }] = useCreateAttachmentMutation();
  const [deleteAttachment] = useDeleteAttachmentMutation();
  const [changeStatus, { isLoading: isChangingStatus }] = useChangeLeadStatusMutation();
  const [unlinkQuotation, { isLoading: isUnlinking }] = useUnlinkQuotationFromLeadMutation();

  // Quotation Workflow Mutations & State
  const [submitForApproval, { isLoading: isSubmittingApproval }] = useSubmitLeadQuotationForApprovalMutation();
  const [approveQuotation, { isLoading: isApprovingQuotation }] = useApproveLeadQuotationMutation();
  const [rejectQuotation, { isLoading: isRejectingQuotation }] = useRejectLeadQuotationMutation();
  const [updateQuotation, { isLoading: isUpdatingQuotation }] = useUpdateLeadQuotationMutation();
  const { data: companyData } = useGetCompanyInfoQuery();

  const [emailTarget, setEmailTarget] = useState<LeadQuotationRecord | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<LeadQuotationRecord | null>(null);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<LeadQuotationRecord | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [acceptTarget, setAcceptTarget] = useState<LeadQuotationRecord | null>(null);
  const [showAcceptModal, setShowAcceptModal] = useState(false);
  const [onHoldTarget, setOnHoldTarget] = useState<LeadQuotationRecord | null>(null);
  const [showOnHoldModal, setShowOnHoldModal] = useState(false);
  const [customerRejectTarget, setCustomerRejectTarget] = useState<LeadQuotationRecord | null>(null);
  const [showCustomerRejectModal, setShowCustomerRejectModal] = useState(false);
  const [extendValidityTarget, setExtendValidityTarget] = useState<LeadQuotationRecord | null>(null);
  const [showExtendValidityModal, setShowExtendValidityModal] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  const downloadedBy = useMemo(() => {
    if (!authUser) return "User";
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
    return "User";
  }, [authUser]);

  const handleConfirmSubmitForApproval = async (q: LeadQuotationRecord) => {
    try {
      await submitForApproval({
        quotationId: q._id,
        leadId: leadId,
      }).unwrap();
      toast.success(`Quotation ${q.quotation_no || q.ref_no || ""} submitted for signatory approval`);
      refetchQuotations();
      refetch();
    } catch (err) {
      toast.error(mutationRejectedMessage(err) || "Failed to submit quotation for approval");
    }
  };

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    try {
      await approveQuotation({
        quotationId: approveTarget._id,
        leadId: leadId,
      }).unwrap();
      toast.success(`Quotation ${approveTarget.quotation_no || approveTarget.ref_no || ""} approved successfully`);
      setShowApproveModal(false);
      setApproveTarget(null);
      refetchQuotations();
      refetch();
    } catch (err) {
      toast.error(mutationRejectedMessage(err) || "Failed to approve quotation");
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    if (!rejectionReason.trim()) {
      toast.error("Please provide a reason for rejecting this quotation");
      return;
    }
    try {
      await rejectQuotation({
        quotationId: rejectTarget._id,
        leadId: leadId,
        rejection_reason: rejectionReason.trim(),
      }).unwrap();
      toast.success(`Quotation ${rejectTarget.quotation_no || rejectTarget.ref_no || ""} rejected`);
      setShowRejectModal(false);
      setRejectTarget(null);
      setRejectionReason("");
      refetchQuotations();
      refetch();
    } catch (err) {
      toast.error(mutationRejectedMessage(err) || "Failed to reject quotation");
    }
  };

  const handleMarkSent = async (q: LeadQuotationRecord) => {
    try {
      await updateQuotation({
        quotationId: q._id,
        leadId: leadId,
        body: { status: "sent" },
      }).unwrap();
      toast.success(`Quotation ${q.quotation_no || q.ref_no || ""} marked as Sent`);
      refetchQuotations();
      refetch();
    } catch (err) {
      toast.error(mutationRejectedMessage(err) || "Failed to mark quotation as sent");
    }
  };

  const handleConfirmAccept = async () => {
    if (!acceptTarget) return;
    try {
      await updateQuotation({
        quotationId: acceptTarget._id,
        leadId: leadId,
        body: { status: "accepted" },
      }).unwrap();
      toast.success(`Quotation ${acceptTarget.quotation_no || acceptTarget.ref_no || ""} marked as Accepted`);
      setShowAcceptModal(false);
      setAcceptTarget(null);
      refetchQuotations();
      refetch();
    } catch (err) {
      toast.error(mutationRejectedMessage(err) || "Failed to mark quotation as accepted");
    }
  };

  const handleConfirmOnHold = async (newStatus: "on_hold" | "sent") => {
    if (!onHoldTarget) return;
    try {
      await updateQuotation({
        quotationId: onHoldTarget._id,
        leadId: leadId,
        body: { status: newStatus },
      }).unwrap();
      toast.success(
        newStatus === "on_hold"
          ? `Quotation ${onHoldTarget.quotation_no || onHoldTarget.ref_no || ""} put On Hold`
          : `Quotation ${onHoldTarget.quotation_no || onHoldTarget.ref_no || ""} resumed`
      );
      setShowOnHoldModal(false);
      setOnHoldTarget(null);
      refetchQuotations();
      refetch();
    } catch (err) {
      toast.error(mutationRejectedMessage(err) || "Failed to update quotation status");
    }
  };

  const handleDownloadPdf = async (q: LeadQuotationRecord) => {
    if (!q || !canViewQuotationPdf(authUser, q)) return;
    try {
      setDownloadingPdfId(q._id);
      const pdf = await buildQuotationPdf({
        quotation: q,
        company: companyData as any,
        portalLabel: "Lead Manager",
        downloadedBy: downloadedBy || q.signatory_name || "User",
        kitCompositionByProductId,
      });
      const fileName = `Quotation_${q.ref_no || q.quotation_no || "Document"}.pdf`;
      pdf.save(fileName);
      toast.success(`Quotation PDF (${q.quotation_no || "v" + (q.version || 1)}) downloaded successfully`);
    } catch (err: any) {
      console.error("PDF download failed", err);
      toast.error("Failed to generate Quotation PDF");
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const getQuotationStatusBadge = (q: LeadQuotationRecord) => {
    switch (q.status) {
      case "approved":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/40">
            <CheckCircle2 className="h-3 w-3" /> Approved
          </span>
        );
      case "pending_approval":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/40">
            <Clock className="h-3 w-3" /> Pending Signatory Approval
          </span>
        );
      case "sent":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-300/40">
            <Send className="h-3 w-3" /> Sent to Customer
          </span>
        );
      case "in_negotiation":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-300/40">
            <MessageSquare className="h-3 w-3" /> In Negotiation
          </span>
        );
      case "accepted":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950/80 dark:text-teal-300 border border-teal-300/40">
            <CheckCircle className="h-3 w-3" /> Accepted
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/40">
            <XCircle className="h-3 w-3" /> Rejected
          </span>
        );
      case "expired":
        if (isWonOrConvertedQuotationOrLead(q)) {
          return (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/40">
              <CheckCircle className="h-3 w-3" /> Won / Converted
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/40">
            <Clock className="h-3 w-3" /> Expired
          </span>
        );
      case "on_hold":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/40">
            <PauseCircle className="h-3 w-3" /> On Hold
          </span>
        );
      default:
        if (isQuotationExpired(q)) {
          return (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/40">
              <Clock className="h-3 w-3" /> Expired
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <FileText className="h-3 w-3" /> Draft
          </span>
        );
    }
  };

  const handleUnlinkQuotation = async (q: LeadQuotationRecord) => {
    if (!canManageQuotations(authUser)) {
      toast.error("Only admin, manager, and coordinator are allowed to unlink quotations");
      return;
    }
    const qNo = q.quotation_no || q.ref_no || "Quotation";
    if (!window.confirm(`Are you sure you want to unlink ${qNo} from this lead?`)) {
      return;
    }
    try {
      await unlinkQuotation({ quotationId: q._id, leadId: leadId }).unwrap();
      toast.success(`${qNo} unlinked from this lead`);
      refetch();
      refetchQuotations();
    } catch (err) {
      toast.error(mutationRejectedMessage(err) || "Failed to unlink quotation");
    }
  };

  if (isLoading || !lead) {
    return <DetailWorkspaceSkeleton />;
  }

  const statusCfg = LEAD_STATUS_CONFIG[lead.status];
  const priorityCfg = LEAD_PRIORITY_CONFIG[lead.priority];

  const isWon = lead.status === "won";
  const isLost = lead.status === "lost";
  const isConverted = lead.status === "converted";
  const isClosed = isWon || isLost || isConverted;
  const isOverdue = isFollowUpOverdue(lead.next_follow_up_at);
  const isToday = isFollowUpToday(lead.next_follow_up_at);
  const estValue = leadEstimatedValue(lead);

  const handleCopyLeadNo = () => {
    navigator.clipboard.writeText(lead.lead_no);
    toast.success(`Copied ${lead.lead_no} to clipboard`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("entity_type", "lead");
    formData.append("entity_id", lead._id);
    if (uploadRemarks.trim()) {
      formData.append("remarks", uploadRemarks.trim());
    }

    try {
      await createAttachment(formData).unwrap();
      toast.success("Attachment uploaded successfully");
      setUploadRemarks("");
      refetchAttachments();
      if (e.target) e.target.value = "";
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  const handleDeleteAttachment = async (attId: string) => {
    try {
      await deleteAttachment(attId).unwrap();
      toast.success("Attachment removed");
      refetchAttachments();
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  return (
    <div className="relative min-h-screen space-y-5 pb-24 font-sans">
      <PortalBusyOverlay
        active={
          isFetching ||
          uploading ||
          isChangingStatus ||
          isSubmittingApproval ||
          isApprovingQuotation ||
          isRejectingQuotation ||
          isUpdatingQuotation
        }
      />

      {/* TOP HEADER & ACTION CLUSTER */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Back & Title */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={`${portalHome}/leads`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted shadow-2xs hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
              title="Back to Leads Pipeline"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-lg border border-primary/20">
                  #{lead.lead_no}
                </span>
                <button
                  type="button"
                  onClick={handleCopyLeadNo}
                  title="Copy Lead Number"
                  className="text-muted hover:text-foreground cursor-pointer p-0.5"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <h1 className="text-xl font-bold tracking-tight text-foreground truncate">
                  {lead.name}
                </h1>
              </div>

              {(lead.company_name || lead.industry) && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted mt-0.5 truncate">
                  {lead.company_name && (
                    <span className="flex items-center gap-1.5 font-semibold text-foreground/80">
                      <Building2 className="h-3.5 w-3.5 shrink-0" />
                      {lead.company_name}
                    </span>
                  )}
                  {lead.company_name && lead.industry && <span>•</span>}
                  {lead.industry && (
                    <span className="inline-flex items-center rounded-md bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                      {lead.industry}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons Cluster */}
          <div className="flex flex-wrap items-center gap-2">
            {!isClosed && (
              <Link
                href={`${portalHome}/leads/${lead._id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground shadow-2xs hover:bg-surface-muted transition"
              >
                <Pencil className="h-3.5 w-3.5 text-muted" />
                <span>Edit Lead</span>
              </Link>
            )}

            <Link
              href={`${portalHome}/leads/new?copy_from=${lead._id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground shadow-2xs hover:bg-surface-muted transition"
              title="Copy this lead to create a new lead"
            >
              <Copy className="h-3.5 w-3.5 text-indigo-500" />
              <span className="hidden sm:inline">Copy</span>
            </Link>

            {!isClosed && (
              <button
                type="button"
                onClick={() => setFollowUpOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 shadow-2xs hover:bg-amber-500/20 transition cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Schedule Follow-up</span>
              </button>
            )}

            {!isClosed && (
              <button
                type="button"
                onClick={openCreateQuotation}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs font-bold text-purple-700 dark:text-purple-300 shadow-2xs hover:bg-purple-500/20 transition cursor-pointer"
              >
                <FilePlus className="h-3.5 w-3.5" />
                <span>Create Quotation</span>
              </button>
            )}

            {!isClosed && canAssignLead(authUser, portalHome) && (
              <button
                type="button"
                onClick={() => setAssignOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-bold text-primary shadow-2xs hover:bg-primary/20 transition cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Assign</span>
              </button>
            )}

            {!isWon && !isLost && !isConverted && (
              <button
                type="button"
                onClick={() => setWonOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer"
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Mark Won</span>
              </button>
            )}

            {!isWon && !isLost && !isConverted && (
              <button
                type="button"
                onClick={() => setLostOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 shadow-2xs hover:bg-rose-500/20 transition cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Mark Lost</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* INTERACTIVE LIFECYCLE PIPELINE STEPPER */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3 mb-3.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
              Lifecycle Stage Pipeline
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">Current Status:</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusCfg?.bg} ${statusCfg?.text} ${statusCfg?.border}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusCfg?.dot}`} />
              {statusCfg?.label || lead.status}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {/* Step 1: Intake */}
          <div
            className={`relative flex items-center gap-3 rounded-xl border p-2.5 transition-all ${
              lead.status === "new"
                ? "border-primary bg-primary/10 shadow-2xs ring-1 ring-primary/30"
                : "border-border bg-surface-muted/30"
            }`}
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                lead.status === "new"
                  ? "bg-primary text-white"
                  : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {lead.status === "new" ? "1" : "✓"}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground">1. New Intake</div>
              <div className="text-[10px] text-muted truncate">
                {formatLeadDate(lead.createdAt) || "Received"}
              </div>
            </div>
          </div>

          {/* Step 2: Assigned */}
          {(() => {
            const hasAssigned =
              Boolean(lead.assigned_to) ||
              ["assigned", "follow_up", "quotation", "won", "converted"].includes(lead.status);
            const isCurrent = lead.status === "assigned";
            return (
              <div
                className={`relative flex items-center gap-3 rounded-xl border p-2.5 transition-all ${
                  isCurrent
                    ? "border-indigo-500/40 bg-indigo-500/10 shadow-2xs ring-1 ring-indigo-500/30"
                    : hasAssigned
                    ? "border-border bg-surface-muted/30"
                    : "border-border/40 bg-surface-muted/10 opacity-50"
                }`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    isCurrent
                      ? "bg-indigo-600 text-white"
                      : hasAssigned
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      : "bg-surface-muted text-muted"
                  }`}
                >
                  {isCurrent ? "2" : hasAssigned ? "✓" : "2"}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">2. Assigned</div>
                  <div className="text-[10px] text-muted truncate">
                    {formatLeadAssignees(lead) || "Unassigned"}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Step 3: Follow Up */}
          {(() => {
            const hasFollowUp =
              (followUps && followUps.length > 0) ||
              ["follow_up", "quotation", "won", "converted"].includes(lead.status);
            const isCurrent = lead.status === "follow_up";
            return (
              <div
                className={`relative flex items-center gap-3 rounded-xl border p-2.5 transition-all ${
                  isCurrent
                    ? "border-amber-500/40 bg-amber-500/10 shadow-2xs ring-1 ring-amber-500/30"
                    : hasFollowUp
                    ? "border-border bg-surface-muted/30"
                    : "border-border/40 bg-surface-muted/10 opacity-50"
                }`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    isCurrent
                      ? "bg-amber-600 text-white"
                      : hasFollowUp
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      : "bg-surface-muted text-muted"
                  }`}
                >
                  {isCurrent ? "3" : hasFollowUp ? "✓" : "3"}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">3. Follow Up</div>
                  <div className="text-[10px] text-muted truncate">
                    {followUps && followUps.length > 0
                      ? `${followUps.length} touchpoint${followUps.length > 1 ? "s" : ""}`
                      : "Touchpoint scheduled"}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Step 4: Quotation */}
          {(() => {
            const latestQuote = leadQuotations[0];
            const hasQuotation =
              leadQuotations.length > 0 ||
              ["quotation", "won", "converted"].includes(lead.status);
            const isCurrent = lead.status === "quotation";
            return (
              <button
                type="button"
                onClick={() => setActiveTab("quotations")}
                className={`relative flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                  isCurrent
                    ? "border-purple-500/40 bg-purple-500/10 shadow-2xs ring-1 ring-purple-500/30"
                    : hasQuotation
                    ? "border-border bg-surface-muted/30 hover:border-purple-500/30"
                    : "border-border/40 bg-surface-muted/10 opacity-60 hover:opacity-100"
                }`}
                title="View or create quotations for this lead"
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    isCurrent
                      ? "bg-purple-600 text-white"
                      : hasQuotation
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      : "bg-surface-muted text-muted"
                  }`}
                >
                  {isCurrent ? "4" : hasQuotation ? "✓" : "4"}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">4. Quotation</div>
                  <div className="text-[10px] text-muted truncate">
                    {latestQuote
                      ? `${latestQuote.quotation_no || latestQuote.ref_no || "Draft"} (v${latestQuote.version || 1}) • ${latestQuote.status}`
                      : isCurrent
                      ? "Quotation stage"
                      : "No quotation yet"}
                  </div>
                </div>
              </button>
            );
          })()}

          {/* Step 5: Outcome */}
          {(() => {
            if (isWon || isConverted) {
              return (
                <div className="relative flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 shadow-2xs ring-1 ring-emerald-500/30">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                    <Trophy className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      5. Deal Won 🎉
                    </div>
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate">
                      Closed Converted
                    </div>
                  </div>
                </div>
              );
            }
            if (isLost) {
              return (
                <div className="relative flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 shadow-2xs ring-1 ring-rose-500/30">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
                    <XCircle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-rose-700 dark:text-rose-300">
                      5. Closed (Lost)
                    </div>
                    <div className="text-[10px] text-rose-600 dark:text-rose-400 truncate">
                      {lead.lost_info?.lost_reason || "Deal lost"}
                    </div>
                  </div>
                </div>
              );
            }
            return (
              <div className="relative flex items-center gap-3 rounded-xl border border-border/40 bg-surface-muted/10 p-2.5 opacity-50">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-xs font-bold text-muted">
                  5
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">5. Decision</div>
                  <div className="text-[10px] text-muted truncate">Pipeline Active</div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* 3-COLUMN SPLIT-PANE WORKSPACE */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* LEFT RAIL (320px / 3 cols on xl): Contact Profile, Location & Key Metrics */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-4">
          {/* Quick Contact Card */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-4">
            <div className="border-b border-border/60 pb-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                Contact Profile
              </h3>
              <p className="text-base font-bold text-foreground mt-1">{lead.name}</p>
              {lead.designation && (
                <p className="text-xs text-muted">{lead.designation}</p>
              )}
            </div>

            {/* Direct Connect Buttons */}
            <div className="grid grid-cols-2 gap-2">
              {lead.phone ? (
                <a
                  href={`tel:${lead.phone}`}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted/60 py-2 px-2 text-xs font-bold text-foreground hover:border-primary/40 transition cursor-pointer"
                >
                  <Phone className="h-3.5 w-3.5 text-primary" />
                  <span>Call</span>
                </a>
              ) : (
                <div className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted/20 py-2 px-2 text-xs text-muted opacity-50">
                  <Phone className="h-3.5 w-3.5" />
                  <span>No Phone</span>
                </div>
              )}

              {lead.email ? (
                <a
                  href={`mailto:${lead.email}`}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted/60 py-2 px-2 text-xs font-bold text-foreground hover:border-primary/40 transition cursor-pointer"
                >
                  <Mail className="h-3.5 w-3.5 text-primary" />
                  <span>Email</span>
                </a>
              ) : (
                <div className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted/20 py-2 px-2 text-xs text-muted opacity-50">
                  <Mail className="h-3.5 w-3.5" />
                  <span>No Email</span>
                </div>
              )}
            </div>

            {/* Detailed Properties List */}
            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-muted text-[11px] font-semibold">Phone Number</dt>
                <dd className="font-mono font-bold text-foreground mt-0.5">
                  {lead.phone || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-muted text-[11px] font-semibold">Email</dt>
                <dd className="font-semibold text-foreground mt-0.5 truncate">
                  {lead.email || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-muted text-[11px] font-semibold">Company</dt>
                <dd className="font-semibold text-foreground mt-0.5">
                  {lead.company_name || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-muted text-[11px] font-semibold">Industry / Domain</dt>
                <dd className="mt-0.5">
                  {lead.industry ? (
                    <span className="inline-flex items-center rounded-md bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                      {lead.industry}
                    </span>
                  ) : (
                    <span className="text-slate-400 font-normal">—</span>
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-muted text-[11px] font-semibold">Lead Source</dt>
                <dd className="mt-0.5">
                  <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
                    {lead.source}
                  </span>
                </dd>
              </div>

              {getLeadDepartments(lead).length > 0 && (
                <div>
                  <dt className="text-muted text-[11px] font-semibold">
                    {getLeadDepartments(lead).length > 1 ? "Departments" : "Department"}
                  </dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {getLeadDepartments(lead).map((dept) => (
                      <span
                        key={dept}
                        className="rounded-md bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 text-[11px] font-bold text-purple-700 dark:text-purple-300"
                      >
                        {getDeptLabel(dept)}
                      </span>
                    ))}
                  </dd>
                </div>
              )}

              <div>
                <dt className="text-muted text-[11px] font-semibold">Priority</dt>
                <dd className="mt-0.5">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${priorityCfg?.bg} ${priorityCfg?.text} ${priorityCfg?.border}`}
                  >
                    {priorityCfg?.label || lead.priority}
                  </span>
                </dd>
              </div>

              {showPricing && (
                <div>
                  <dt className="text-muted text-[11px] font-semibold">Estimated Value</dt>
                  <dd className="font-mono text-base font-bold text-foreground mt-0.5">
                    {estValue > 0 ? formatCurrencyINR(estValue) : "₹0"}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Location & Address Card */}
          {(() => {
            const addr = lead.billing_address;
            const partyAddr = lead.party_id?.billing_address;
            const line1 = addr?.address_line_1 || partyAddr?.address_line_1 || "";
            const line2 = addr?.address_line_2 || partyAddr?.address_line_2 || "";
            const cityVal = addr?.city || partyAddr?.city || lead.party_id?.city || "";
            const districtVal = addr?.district || partyAddr?.district || lead.party_id?.district || "";
            const stateVal = addr?.state || partyAddr?.state || lead.party_id?.state || "";
            const pincodeVal = addr?.pincode || partyAddr?.pincode || "";
            const countryVal = addr?.country || partyAddr?.country || "India";
            const dedupedRegion = [cityVal, districtVal, stateVal].filter(
              (v, idx, arr) =>
                Boolean(v?.trim()) &&
                arr.findIndex((x) => (x || "").trim().toLowerCase() === (v || "").trim().toLowerCase()) === idx
            );
            const summaryLine = [...dedupedRegion, pincodeVal].filter(Boolean).join(", ");
            const hasGeoBreakdown = Boolean(cityVal || districtVal || stateVal);

            return (
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-primary" /> Location &amp; Address
                </h3>
                <div className="text-xs text-foreground space-y-1">
                  {line1 && <p>{line1}</p>}
                  {line2 && <p>{line2}</p>}
                  <p className="font-semibold text-foreground">
                    {summaryLine || "No address on file"}
                  </p>
                  <p className="text-muted text-[11px]">{countryVal}</p>
                </div>
                {hasGeoBreakdown && (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border/70 pt-2.5 text-[11px]">
                    {stateVal && (
                      <div>
                        <dt className="text-muted font-semibold">State</dt>
                        <dd className="font-medium text-foreground">{stateVal}</dd>
                      </div>
                    )}
                    {districtVal && (
                      <div>
                        <dt className="text-muted font-semibold">District</dt>
                        <dd className="font-medium text-foreground">{districtVal}</dd>
                      </div>
                    )}
                    {cityVal && (
                      <div>
                        <dt className="text-muted font-semibold">City / Town</dt>
                        <dd className="font-medium text-foreground">{cityVal}</dd>
                      </div>
                    )}
                    {pincodeVal && (
                      <div>
                        <dt className="text-muted font-semibold">Pincode</dt>
                        <dd className="font-mono font-medium text-foreground">{pincodeVal}</dd>
                      </div>
                    )}
                  </dl>
                )}
              </div>
            );
          })()}
        </div>

        {/* CENTER STAGE (6 cols on xl / 8 cols on lg): Activity Feed, Requirements & Collaboration */}
        <div className="lg:col-span-8 xl:col-span-6 space-y-4">
          {/* Working Tabs Navigation */}
          <div className="flex overflow-x-auto scrollbar-none border-b border-border/80 gap-1 pb-1">
            {[
              { id: "overview", label: "Overview & Scope", count: null },
              {
                id: "products",
                label: "Requirements",
                count: lead.products?.length || null,
              },
              {
                id: "followups",
                label: "Follow-Up Chat",
                count: followUps?.length || null,
              },
              {
                id: "quotations",
                label: "Quotations",
                count: leadQuotations.length || null,
              },
              {
                id: "attachments",
                label: "Documents",
                count: attachments?.length || null,
              },
              { id: "timeline", label: "Audit Timeline", count: null },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? "bg-primary text-white shadow-2xs"
                      : "text-muted hover:bg-surface-muted hover:text-foreground"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        isActive ? "bg-white/20 text-white" : "bg-surface-muted text-muted"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab 1: Overview */}
          {activeTab === "overview" && (
            <div className="space-y-4">
              {/* Requirement Description */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                    Requirement Summary &amp; Scope
                  </h3>
                  {!isClosed && (
                    <Link
                      href={`${portalHome}/leads/${lead._id}/edit`}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Edit Requirements
                    </Link>
                  )}
                </div>

                {lead.requirement ? (
                  <p className="text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                    {lead.requirement}
                  </p>
                ) : (
                  <p className="text-xs text-muted italic">No requirement description entered.</p>
                )}
              </div>

              {/* Product Requirements Preview Table */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                    Required Products ({lead.products?.length || 0})
                  </h3>
                  {!isClosed && (
                    <Link
                      href={`${portalHome}/leads/${lead._id}/edit`}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Manage Products
                    </Link>
                  )}
                </div>

                {!lead.products || lead.products.length === 0 ? (
                  <p className="text-xs text-muted py-2 italic">
                    No specific catalog product line items attached.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left text-xs text-foreground">
                      <thead className="border-b border-border bg-surface-muted/60 font-bold uppercase text-muted text-[10px]">
                        <tr>
                          <th className="px-3.5 py-2">Item Name</th>
                          <th className="px-3.5 py-2 text-center">Qty</th>
                          {showPricing && <th className="px-3.5 py-2 text-right">Target Price</th>}
                          {showPricing && <th className="px-3.5 py-2 text-right">Line Total</th>}
                          <th className="px-3.5 py-2">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {lead.products.map((p, idx) => {
                          const prodId = idFromRef(p.product);
                          const prodType =
                            typeof p.product === "object" && p.product !== null
                              ? String((p.product as { product_type?: unknown }).product_type || "").toLowerCase()
                              : "";
                          const rowIsKit =
                            prodType === "kit" ||
                            isKitProductId(prodId, kitCompositionByProductId);
                          return (
                            <React.Fragment key={idx}>
                              <tr className="hover:bg-surface-muted/40 transition">
                                <td className="px-3.5 py-2.5 font-bold text-foreground">
                                  <span className="inline-flex items-center gap-1.5 flex-wrap">
                                    <span>{p.product_name}</span>
                                    {rowIsKit && (
                                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                                        KIT
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="px-3.5 py-2.5 text-center font-mono font-bold">
                                  {p.quantity} {p.unit || "pcs"}
                                </td>
                                {showPricing && (
                                  <td className="px-3.5 py-2.5 text-right font-mono text-muted">
                                    {Number(p.target_price || 0) > 0
                                      ? formatCurrencyINR(p.target_price)
                                      : "—"}
                                  </td>
                                )}
                                {showPricing && (
                                  <td className="px-3.5 py-2.5 text-right font-mono font-bold text-foreground">
                                    {leadLineValue(p) > 0 ? formatCurrencyINR(leadLineValue(p)) : "—"}
                                  </td>
                                )}
                                <td className="px-3.5 py-2.5 text-muted text-[11px]">
                                  {p.remarks || "—"}
                                </td>
                              </tr>
                              {rowIsKit && prodId && (
                                <KitBucketPreviewSubRow
                                  colSpan={showPricing ? 5 : 3}
                                  kitProductId={prodId}
                                  quantity={Number(p.quantity) || 1}
                                  compositionByKitId={kitCompositionByProductId}
                                  headerLabel="Kit bucket items"
                                />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Additional Contacts */}
              {lead.contacts && lead.contacts.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-border/60 pb-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                      Additional Contacts ({lead.contacts.length})
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {lead.contacts.map((c, i) => (
                      <div
                        key={c._id || i}
                        className="rounded-xl border border-border bg-surface-muted/40 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-foreground">{c.name}</span>
                          {c.designation && (
                            <span className="rounded bg-primary/10 text-primary px-1.5 py-0.2 text-[10px] font-semibold">
                              {c.designation}
                            </span>
                          )}
                        </div>
                        {c.department && (
                          <p className="text-[10px] text-muted">Dept: {c.department}</p>
                        )}
                        {c.phone && (
                          <p className="font-mono text-muted flex items-center gap-1 text-[11px]">
                            <Phone className="h-3 w-3 text-muted" /> {c.phone}
                          </p>
                        )}
                        {c.email && (
                          <p className="text-muted flex items-center gap-1 text-[11px] truncate">
                            <Mail className="h-3 w-3 text-muted" /> {c.email}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Internal Notes */}
              {lead.notes && (
                <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted border-b border-border/60 pb-2">
                    Internal Collaboration Notes
                  </h3>
                  <p className="text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                    {lead.notes}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Full Products Workspace */}
          {activeTab === "products" && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Required Product Catalog Items
                  </h3>
                  <p className="text-xs text-muted">
                    Specifications, HSN codes, and target pricing
                  </p>
                </div>
                {!isClosed && (
                  <Link
                    href={`${portalHome}/leads/${lead._id}/edit`}
                    className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-primary-hover transition"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Manage Items</span>
                  </Link>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-xs text-foreground">
                  <thead className="border-b border-border bg-surface-muted/60 font-bold uppercase text-muted text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Product Name</th>
                      <th className="px-4 py-3">HSN Code</th>
                      <th className="px-4 py-3 text-center">Required Qty</th>
                      {showPricing && <th className="px-4 py-3 text-right">Target Price</th>}
                      {showPricing && <th className="px-4 py-3 text-right">Line Total</th>}
                      <th className="px-4 py-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {!lead.products || lead.products.length === 0 ? (
                      <tr>
                        <td colSpan={showPricing ? 6 : 4} className="py-12 text-center text-muted">
                          No product line items added.
                        </td>
                      </tr>
                    ) : (
                      lead.products.map((p, idx) => {
                        const catalog = typeof p.product === "object" ? p.product : null;
                        const prodId = idFromRef(p.product);
                        const prodType = catalog
                          ? String((catalog as { product_type?: unknown }).product_type || "").toLowerCase()
                          : "";
                        const rowIsKit =
                          prodType === "kit" ||
                          isKitProductId(prodId, kitCompositionByProductId);
                        return (
                          <React.Fragment key={idx}>
                            <tr className="hover:bg-surface-muted/40 transition">
                              <td className="px-4 py-3 font-bold text-foreground">
                                <span className="inline-flex items-center gap-1.5 flex-wrap">
                                  <span>{p.product_name}</span>
                                  {rowIsKit && (
                                    <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                                      KIT
                                    </span>
                                  )}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono text-muted text-[11px]">
                                {catalog?.hsn_code || "—"}
                              </td>
                              <td className="px-4 py-3 text-center font-mono font-bold">
                                {p.quantity} {p.unit || "pcs"}
                              </td>
                              {showPricing && (
                                <td className="px-4 py-3 text-right font-mono text-muted">
                                  {Number(p.target_price || 0) > 0
                                    ? formatCurrencyINR(p.target_price)
                                    : "—"}
                                </td>
                              )}
                              {showPricing && (
                                <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                                  {leadLineValue(p) > 0 ? formatCurrencyINR(leadLineValue(p)) : "—"}
                                </td>
                              )}
                              <td className="px-4 py-3 text-muted text-[11px]">
                                {p.remarks || "—"}
                              </td>
                            </tr>
                            {rowIsKit && prodId && (
                              <KitBucketPreviewSubRow
                                colSpan={showPricing ? 6 : 4}
                                kitProductId={prodId}
                                quantity={Number(p.quantity) || 1}
                                compositionByKitId={kitCompositionByProductId}
                                headerLabel="Kit bucket items"
                              />
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Collaborative Follow-up Chat */}
          {activeTab === "followups" && (
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <FollowUpChatPanel context="lead" lead={lead} disabled={isClosed} />
            </div>
          )}

          {/* Tab 4: Quotations */}
          {activeTab === "quotations" && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Quotations ({leadQuotations.length})
                  </h3>
                  <p className="text-xs text-muted">
                    Create and manage multiple quotations for this lead
                  </p>
                </div>
                {!isClosed && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLinkQuotationOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 transition cursor-pointer"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Link Quotation</span>
                    </button>
                    <button
                      type="button"
                      onClick={openCreateQuotation}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-primary-hover transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Create Quotation</span>
                    </button>
                  </div>
                )}
              </div>

              {!activeQuotation ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-xs text-muted">No quotation created or linked for this lead yet.</p>
                  {!isClosed && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={openCreateQuotation}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-primary-hover transition cursor-pointer"
                      >
                        <FilePlus className="h-3.5 w-3.5" />
                        <span>Create Quotation</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLinkQuotationOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 transition cursor-pointer"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>Link Quotation</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  {leadQuotations.map((q: LeadQuotationRecord) => {
                    const isSignatory = isAssignedSignatory(authUser, q);
                    const canViewPdf = canViewQuotationPdf(authUser, q);
                    const canEmail = canEmailQuotation(q);
                    const canEdit = canEditQuotation(authUser, q);
                    const canSubmit = canSubmitForApproval(
                      authUser,
                      q as unknown as Parameters<typeof canSubmitForApproval>[1]
                    );
                    const isPending =
                      q.approval_status === "pending_approval" || q.status === "pending_approval";

                    return (
                      <div
                        key={q._id}
                        className="rounded-xl border border-border bg-card p-4 text-xs space-y-3.5 shadow-2xs hover:border-border/80 transition"
                      >
                        {/* Header: Quotation info, badges, and financial total */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link
                                href={`${portalHome}/quotations/${q._id}`}
                                className="text-sm font-bold text-foreground hover:text-primary hover:underline"
                              >
                                {q.quotation_no || q.ref_no || "Quotation"}
                              </Link>
                              <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                v{q.version || 1}
                              </span>
                              {getQuotationStatusBadge(q)}
                              {q.approval_status &&
                                (q.approval_status as string) !== (q.status as string) && (
                                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted">
                                    Approval: {q.approval_status.replace(/_/g, " ")}
                                  </span>
                                )}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted">
                              <span>Date: {formatLeadDate(q.quotation_date)}</span>
                              {q.valid_until && (
                                <span>• Valid until: {formatLeadDate(q.valid_until)}</span>
                              )}
                              {q.signatory_name && (
                                <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                                  • <ShieldCheck className="h-3 w-3 text-indigo-500" />
                                  Signatory: {q.signatory_name}
                                </span>
                              )}
                              {q.subject && <span>• {q.subject}</span>}
                            </div>
                          </div>

                          <div className="text-right">
                            {showPricing && typeof q.grand_total === "number" && (
                              <div className="text-sm font-bold text-foreground">
                                {formatCurrencyINR(q.grand_total)}
                              </div>
                            )}
                            {q.items && q.items.length > 0 && (
                              <div className="text-[11px] text-muted">
                                {q.items.length} item{q.items.length > 1 ? "s" : ""}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Workflow Action Buttons Cluster */}
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5">
                          {/* 1. Edit quotation button */}
                          {canEdit && !isClosed && q.status !== "converted" && (
                            <button
                              type="button"
                              onClick={() => openEditQuotation(q)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300 transition cursor-pointer"
                              title="Edit quotation"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                          )}

                          {/* 2. Submit for approval button */}
                          {canSubmit && (
                            <button
                              type="button"
                              disabled={isSubmittingApproval}
                              onClick={() => handleConfirmSubmitForApproval(q)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-primary-hover disabled:opacity-50 cursor-pointer transition"
                              title="Submit quotation for signatory approval"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Send for Approval</span>
                            </button>
                          )}

                          {/* 3. Strict Signatory Approve / Reject Buttons */}
                          {isPending && isSignatory && (
                            <>
                              <button
                                type="button"
                                disabled={isApprovingQuotation || isRejectingQuotation}
                                onClick={() => {
                                  setApproveTarget(q);
                                  setShowApproveModal(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer transition"
                                title="Approve quotation as assigned signatory"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={isApprovingQuotation || isRejectingQuotation}
                                onClick={() => {
                                  setRejectTarget(q);
                                  setRejectionReason("");
                                  setShowRejectModal(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-100 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300 disabled:opacity-50 cursor-pointer transition"
                                title="Reject quotation"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}

                          {/* 4. Approved Status: Mark as Sent button */}
                          {q.status === "approved" && (
                            <button
                              type="button"
                              disabled={isUpdatingQuotation}
                              onClick={() => handleMarkSent(q)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-blue-700 disabled:opacity-50 cursor-pointer transition"
                              title="Mark quotation as sent"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Mark as Sent</span>
                            </button>
                          )}

                          {/* 5. Approved / Sent / In Negotiation / On Hold Status Action Buttons */}
                          {(q.status === "approved" ||
                            q.status === "sent" ||
                            q.status === "in_negotiation" ||
                            q.status === "on_hold") && (
                            <>
                              <button
                                type="button"
                                disabled={isUpdatingQuotation}
                                onClick={() => {
                                  setAcceptTarget(q);
                                  setShowAcceptModal(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-teal-700 disabled:opacity-50 cursor-pointer transition"
                                title="Mark quotation as accepted"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Mark Accepted</span>
                              </button>

                              {q.status === "on_hold" ? (
                                <button
                                  type="button"
                                  disabled={isUpdatingQuotation}
                                  onClick={() => {
                                    setOnHoldTarget(q);
                                    setShowOnHoldModal(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-amber-700 disabled:opacity-50 cursor-pointer transition"
                                  title="Resume quotation"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  <span>Resume Quotation</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isUpdatingQuotation}
                                  onClick={() => {
                                    setOnHoldTarget(q);
                                    setShowOnHoldModal(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-300 disabled:opacity-50 cursor-pointer transition"
                                  title="Put quotation on hold"
                                >
                                  <PauseCircle className="h-3.5 w-3.5" />
                                  <span>Put On Hold</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isUpdatingQuotation || isRejectingQuotation}
                                onClick={() => {
                                  setCustomerRejectTarget(q);
                                  setShowCustomerRejectModal(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-100 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300 disabled:opacity-50 cursor-pointer transition"
                                title="Customer rejected / lost deal"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Customer Rejected</span>
                              </button>
                            </>
                          )}

                          {/* 6. Extend Validity Button */}
                          {!isWonOrConvertedQuotationOrLead(q) && q.status !== "rejected" && (
                            <button
                              type="button"
                              onClick={() => {
                                setExtendValidityTarget(q);
                                setShowExtendValidityModal(true);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                                isQuotationExpired(q)
                                  ? "bg-rose-600 text-white hover:bg-rose-700 shadow-2xs"
                                  : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/60 dark:text-indigo-300"
                              }`}
                              title="Extend quotation validity"
                            >
                              <Calendar className="h-3.5 w-3.5" />
                              <span>Extend Validity</span>
                            </button>
                          )}

                          {/* 7. Email Button */}
                          {canEmail && (
                            <button
                              type="button"
                              onClick={() => {
                                setEmailTarget(q);
                                setEmailModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-900/50 dark:bg-blue-950/60 dark:text-blue-300 transition cursor-pointer"
                              title="Send quotation email to client"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>Send Email</span>
                            </button>
                          )}

                          {/* 8. Download Vector PDF Button */}
                          <button
                            type="button"
                            disabled={!canViewPdf || downloadingPdfId === q._id}
                            onClick={() => handleDownloadPdf(q)}
                            title={
                              canViewPdf
                                ? `Download PDF (v${q.version || 1})`
                                : "PDF preview is locked for non-signatories prior to approval"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-surface-muted transition cursor-pointer ${
                              !canViewPdf ? "opacity-60 cursor-not-allowed" : ""
                            }`}
                          >
                            <Download className="h-3.5 w-3.5 text-primary" />
                            <span>{downloadingPdfId === q._id ? "Generating..." : "Download PDF"}</span>
                          </button>

                          {/* 9. View Detail Page Link */}
                          <Link
                            href={`${portalHome}/quotations/${q._id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-surface-muted transition"
                            title="Open full quotation detail page"
                          >
                            <span>View</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>

                          {/* 10. Unlink Quotation Button */}
                          {!isClosed && q.status !== "converted" && (
                            <button
                              type="button"
                              onClick={() => handleUnlinkQuotation(q)}
                              disabled={isUnlinking}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/20 disabled:opacity-50 transition cursor-pointer sm:ml-auto"
                              title="Unlink quotation from this lead"
                            >
                              <Unlink className="h-3.5 w-3.5" />
                              <span>Unlink</span>
                            </button>
                          )}
                        </div>

                        {/* Previous Versions Snapshot List */}
                        {q.revision_history && q.revision_history.length > 0 && (
                          <div className="border-t border-border/60 pt-2.5 space-y-1.5">
                            <div className="text-[11px] font-semibold text-muted">
                              Previous Versions ({q.revision_history.length})
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {q.revision_history
                                .slice()
                                .sort((a, b) => Number(b.version) - Number(a.version))
                                .map((rev) => (
                                  <Link
                                    key={rev.version}
                                    href={`${portalHome}/quotations/${q._id}?version=${rev.version}`}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] text-foreground hover:border-primary/40 transition"
                                    title={rev.change_summary || `Version ${rev.version}`}
                                  >
                                    <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                      v{rev.version}
                                    </span>
                                    {showPricing && typeof rev.grand_total === "number" && (
                                      <span className="text-muted">
                                        • {formatCurrencyINR(rev.grand_total)}
                                      </span>
                                    )}
                                    {rev.saved_at && (
                                      <span className="text-[10px] text-muted">
                                        • {formatLeadDate(rev.saved_at)}
                                      </span>
                                    )}
                                  </Link>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Attachments & Documents */}
          {activeTab === "attachments" && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Attached Documents</h3>
                  <p className="text-xs text-muted">
                    Specifications, visiting cards, client RFQs
                  </p>
                </div>

                <label className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-primary-hover transition cursor-pointer">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Upload File</span>
                  <input type="file" className="hidden" onChange={handleFileUpload} />
                </label>
              </div>

              <div className="space-y-2">
                {!attachments || attachments.length === 0 ? (
                  <div className="py-12 text-center text-xs text-muted">
                    No attachments uploaded yet.
                  </div>
                ) : (
                  attachments.map((att) => (
                    <div
                      key={att._id}
                      className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/30 p-3 text-xs hover:bg-surface-muted/60 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Paperclip className="h-4 w-4 text-primary shrink-0" />
                        <div className="truncate">
                          <p className="font-bold text-foreground truncate">{att.original_name}</p>
                          <p className="text-[10px] text-muted">
                            {Math.round((att.size || 0) / 1024)} KB •{" "}
                            {formatLeadDate(att.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {att.url && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openPreview({
                                  url: att.url || "",
                                  name: att.original_name,
                                  mime: att.mime_type || "application/octet-stream",
                                })
                              }
                              className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
                              title="Preview File"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={att.original_name}
                              className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
                              title="Download File"
                            >
                              <Download className="h-4 w-4" />
                            </a>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att._id)}
                          className="rounded-lg p-1.5 text-muted hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title="Delete File"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab 5: Chronological Timeline */}
          {activeTab === "timeline" && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted border-b border-border/60 pb-3">
                Chronological Activity Stream
              </h3>
              <LeadTimelineTab leadId={lead._id} />
            </div>
          )}
        </div>

        {/* RIGHT RAIL (320px / 3 cols on xl): Assigned Reps, Deadlines, and Metadata */}
        <div className="lg:col-span-12 xl:col-span-3 space-y-4">
          {/* Assigned Team Members Card */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                Assigned Team
              </h3>
              {!isClosed && canAssignLead(authUser, portalHome) && (
                <button
                  type="button"
                  onClick={() => setAssignOpen(true)}
                  className="text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  Manage
                </button>
              )}
            </div>

            <div className="space-y-3 text-xs">
              {(() => {
                const { primary, secondary } = splitLeadAssignees(lead);
                if (!primary && secondary.length === 0) {
                  return <p className="text-xs text-muted italic">No team member assigned yet.</p>;
                }
                return (
                  <>
                    {primary && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                          Primary Assignee
                        </p>
                        <div className="flex items-center justify-between gap-2.5 rounded-xl border border-primary/30 bg-primary/5 p-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-white font-bold text-xs">
                              {(primary.name || "P")[0]}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-foreground truncate">{primary.name}</p>
                              {primary.department && (
                                <p className="text-[10px] text-muted truncate">
                                  Dept: {getDeptLabel(primary.department) || primary.department}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                            Primary
                          </span>
                        </div>
                      </div>
                    )}

                    {secondary.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                          Secondary Assignees ({secondary.length})
                        </p>
                        <div className="space-y-1.5">
                          {secondary.map((u, i) => (
                            <div
                              key={u._id || i}
                              className="flex items-center justify-between gap-2.5 rounded-xl border border-border bg-surface-muted/30 p-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-bold text-[11px]">
                                  {(u.name || "S")[0]}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-foreground truncate">{u.name}</p>
                                  {u.department && (
                                    <p className="text-[10px] text-muted truncate">
                                      Dept: {getDeptLabel(u.department) || u.department}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span className="shrink-0 rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                                Secondary
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Follow-up & Deadlines Card */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted border-b border-border/60 pb-2.5">
              Deadlines &amp; Touchpoints
            </h3>
            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-muted text-[11px] font-semibold">Next Follow-Up</dt>
                <dd
                  className={`mt-0.5 font-bold ${
                    isOverdue
                      ? "text-rose-600 dark:text-rose-400"
                      : isToday
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-foreground"
                  }`}
                >
                  {lead.next_follow_up_at
                    ? `${formatLeadDateTime(lead.next_follow_up_at)}${
                        isOverdue ? " (Overdue)" : isToday ? " (Today)" : ""
                      }`
                    : "None Scheduled"}
                </dd>
              </div>

              <div>
                <dt className="text-muted text-[11px] font-semibold">Expected Closing Date</dt>
                <dd className="font-semibold text-foreground mt-0.5">
                  {formatLeadDate(lead.expected_closing_date) || "Not Set"}
                </dd>
              </div>

              <div>
                <dt className="text-muted text-[11px] font-semibold">Last Contacted</dt>
                <dd className="text-muted font-medium mt-0.5">
                  {formatLeadDateTime(lead.last_contacted_at) || "Never"}
                </dd>
              </div>
            </dl>
          </div>

          {/* Won / Lost Status Reason Card */}
          {lead.status === "lost" && lead.lost_info && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 shadow-xs space-y-1.5">
              <h4 className="text-xs font-extrabold uppercase text-rose-700 dark:text-rose-300">
                Lost Reason
              </h4>
              <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                {lead.lost_info.lost_reason}
              </p>
              {lead.lost_info.lost_remarks && (
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  {lead.lost_info.lost_remarks}
                </p>
              )}
            </div>
          )}

          {lead.status === "converted" && lead.conversion && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 shadow-xs space-y-1.5">
              <h4 className="text-xs font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
                Conversion Details
              </h4>
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Type: {lead.conversion.conversion_type}
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                Converted on: {formatLeadDate(lead.conversion.converted_at)}
              </p>
            </div>
          )}

          {/* Record System Information */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted border-b border-border/60 pb-2">
              System Audit
            </h3>
            <dl className="space-y-2 text-xs">
              <div>
                <dt className="text-muted text-[10px]">Created By</dt>
                <dd className="font-semibold text-foreground text-[11px]">
                  {typeof lead.created_by === "object" && lead.created_by?.name
                    ? lead.created_by.name
                    : typeof lead.created_by === "string" && lead.created_by
                    ? lead.created_by
                    : "System"}
                </dd>
              </div>

              <div>
                <dt className="text-muted text-[10px]">Created Date</dt>
                <dd className="font-mono text-muted text-[11px]">
                  {formatLeadDateTime(lead.createdAt)}
                </dd>
              </div>

              {lead.updatedAt && (
                <div>
                  <dt className="text-muted text-[10px]">Last Modified</dt>
                  <dd className="font-mono text-muted text-[11px]">
                    {formatLeadDateTime(lead.updatedAt)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>

      {/* MODALS */}
      {assignOpen && canAssignLead(authUser, portalHome) && (
        <AssignLeadModal
          lead={lead}
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
          onSuccess={() => refetch()}
        />
      )}

      {wonOpen && (
        <MarkWonModal
          lead={lead}
          open={wonOpen}
          onClose={() => setWonOpen(false)}
          onSuccess={() => refetch()}
        />
      )}

      {lostOpen && (
        <MarkLostModal
          lead={lead}
          open={lostOpen}
          onClose={() => setLostOpen(false)}
          onSuccess={() => refetch()}
        />
      )}

      {followUpOpen && (
        <FollowUpModal
          lead={lead}
          open={followUpOpen}
          onClose={() => setFollowUpOpen(false)}
          onSuccess={() => {
            refetch();
            refetchFollowUps();
          }}
        />
      )}

      {quotationOpen && (
        <QuotationFormModal
          lead={lead}
          quotation={editingQuotation || undefined}
          open={quotationOpen}
          portalHome={portalHome}
          onClose={() => {
            setQuotationOpen(false);
            setEditingQuotation(null);
          }}
          onSuccess={() => {
            refetch();
            refetchQuotations();
            setActiveTab("quotations");
            setEditingQuotation(null);
          }}
        />
      )}

      {linkQuotationOpen && (
        <LinkQuotationModal
          isOpen={linkQuotationOpen}
          lead={lead}
          portalHome={portalHome}
          onClose={() => setLinkQuotationOpen(false)}
          onSuccess={() => {
            refetch();
            refetchQuotations();
            setActiveTab("quotations");
          }}
        />
      )}

      {completingFollowUp && (
        <CompleteFollowUpModal
          followUp={completingFollowUp}
          open={Boolean(completingFollowUp)}
          onClose={() => setCompletingFollowUp(null)}
          onSuccess={() => {
            refetch();
            refetchFollowUps();
          }}
        />
      )}

      {/* Quotation Workflow: Send Email Modal */}
      {emailModalOpen && emailTarget && (
        <SendQuotationEmailModal
          quotation={emailTarget}
          lead={lead}
          open={emailModalOpen}
          onClose={() => {
            setEmailModalOpen(false);
            setEmailTarget(null);
          }}
        />
      )}

      {/* Quotation Workflow: Customer Rejection / Lost Modal */}
      {showCustomerRejectModal && customerRejectTarget && (
        <CustomerRejectQuotationModal
          quotation={customerRejectTarget}
          open={showCustomerRejectModal}
          onClose={() => {
            setShowCustomerRejectModal(false);
            setCustomerRejectTarget(null);
            refetchQuotations();
            refetch();
          }}
        />
      )}

      {/* Quotation Workflow: Extend Quotation Validity Modal */}
      {showExtendValidityModal && extendValidityTarget && (
        <ExtendQuotationValidityModal
          quotation={extendValidityTarget}
          open={showExtendValidityModal}
          onClose={() => {
            setShowExtendValidityModal(false);
            setExtendValidityTarget(null);
          }}
          onSuccess={() => {
            setShowExtendValidityModal(false);
            setExtendValidityTarget(null);
            refetchQuotations();
            refetch();
          }}
        />
      )}

      {/* Quotation Workflow: Approve Confirmation Modal */}
      {showApproveModal && approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Approve Quotation
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to approve quotation{" "}
              <strong>{approveTarget.quotation_no || approveTarget.ref_no}</strong>? This will unlock the PDF preview and letterhead download for the creator.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowApproveModal(false);
                  setApproveTarget(null);
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isApprovingQuotation}
                onClick={handleConfirmApprove}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
              >
                Confirm Approval
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quotation Workflow: Accept Confirmation Modal */}
      {showAcceptModal && acceptTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-teal-600 dark:text-teal-400">
              <CheckCircle2 className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Mark Quotation as Accepted
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to mark quotation{" "}
              <strong>{acceptTarget.quotation_no || acceptTarget.ref_no}</strong> as{" "}
              <strong>Accepted</strong> by customer?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowAcceptModal(false);
                  setAcceptTarget(null);
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingQuotation}
                onClick={handleConfirmAccept}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-teal-700 cursor-pointer disabled:opacity-50"
              >
                Confirm Accepted
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quotation Workflow: Reject Reason Modal */}
      {showRejectModal && rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <XCircle className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Reject Quotation
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Please specify the reason for rejecting quotation{" "}
              <strong>{rejectTarget.quotation_no || rejectTarget.ref_no}</strong>:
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
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectTarget(null);
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRejectingQuotation}
                onClick={handleConfirmReject}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quotation Workflow: On Hold / Resume Confirmation Modal */}
      {showOnHoldModal && onHoldTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <PauseCircle className="h-6 w-6" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {onHoldTarget.status === "on_hold" ? "Resume Quotation?" : "Put Quotation On Hold?"}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {onHoldTarget.status === "on_hold"
                ? `Are you sure you want to resume Quotation #${onHoldTarget.quotation_no || onHoldTarget.ref_no}? Status will return to active.`
                : `Are you sure you want to put Quotation #${onHoldTarget.quotation_no || onHoldTarget.ref_no} on hold?`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowOnHoldModal(false);
                  setOnHoldTarget(null);
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingQuotation}
                onClick={() =>
                  handleConfirmOnHold(onHoldTarget.status === "on_hold" ? "sent" : "on_hold")
                }
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-amber-700 cursor-pointer disabled:opacity-50"
              >
                {onHoldTarget.status === "on_hold" ? "Resume Quotation" : "Put On Hold"}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewDoc && (
        <FilePreviewModal
          doc={previewDoc}
          blobUrl={previewBlobUrl}
          loading={previewLoading}
          onClose={closePreview}
          onDownload={downloadFile}
        />
      )}
    </div>
  );
}
