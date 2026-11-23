/**
 * @fileoverview Dedicated Product Catalogues & Collateral Master Directory Page.
 * @module app/dashboard/quotations/catalogs/page
 */
"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  FolderArchive,
  Plus,
  Pencil,
  Trash2,
  ArrowLeft,
  Star,
  Search,
  Eye,
  Download,
  Copy,
  Check,
  FileText,
  Image as ImageIcon,
  Grid,
  List as ListIcon,
  Tag,
  Filter,
  Package,
  Layers,
} from "lucide-react";
import {
  useListCatalogsQuery,
  useDeleteCatalogMutation,
  useTrackCatalogDownloadMutation,
  type CatalogDocumentRecord,
  type CatalogCategory,
} from "@/store/api";
import { toast } from "@/lib/toast";
import { useAppSelector } from "@/store/hooks";
import {
  isAdmin as checkIsAdmin,
  isManager as checkIsManager,
  isCoordinator as checkIsCoordinator,
  readSessionFromStorage,
} from "@/utils/authStorage";
import { CatalogCard } from "@/components/quotations/catalogs/CatalogCard";
import {
  DocumentPreviewModal,
  formatBytes,
} from "@/components/quotations/catalogs/DocumentPreviewModal";

const CATEGORY_TABS: Array<{ id: string; label: string; value?: CatalogCategory }> = [
  { id: "all", label: "All Collaterals" },
  { id: "full_catalog", label: "Catalogs", value: "full_catalog" },
  { id: "brochure", label: "Brochures", value: "brochure" },
  { id: "datasheet", label: "Datasheets", value: "datasheet" },
  { id: "price_list", label: "Price Lists", value: "price_list" },
  { id: "certificate", label: "Certificates", value: "certificate" },
];

export default function CatalogListingRoutePage() {
  const portalHome = "/dashboard";
  const reduxUser = useAppSelector((state) => state.auth?.user);
  const sessionUser = useMemo(() => readSessionFromStorage()?.user || null, []);
  const authUser = (reduxUser || sessionUser) as any;

  const canManageCatalogs =
    checkIsAdmin(authUser) || checkIsManager(authUser) || checkIsCoordinator(authUser);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [previewDoc, setPreviewDoc] = useState<CatalogDocumentRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: rawData, isLoading, refetch } = useListCatalogsQuery({
    search: searchTerm || undefined,
    category: selectedCategory !== "all" ? selectedCategory : undefined,
  });

  const [deleteCatalog] = useDeleteCatalogMutation();
  const [trackDownload] = useTrackCatalogDownloadMutation();

  const catalogs: CatalogDocumentRecord[] = useMemo(() => {
    if (!rawData) return [];
    if (Array.isArray(rawData.catalogs)) {
      return rawData.catalogs;
    }
    return [];
  }, [rawData]);

  // Aggregate stats
  const stats = useMemo(() => {
    const total = catalogs.length;
    const fullCatalogs = catalogs.filter((c) => c.category === "full_catalog").length;
    const brochures = catalogs.filter((c) => c.category === "brochure").length;
    const datasheets = catalogs.filter((c) => c.category === "datasheet").length;
    const featured = catalogs.filter((c) => c.is_featured).length;
    return { total, fullCatalogs, brochures, datasheets, featured };
  }, [catalogs]);

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Are you sure you want to delete the document "${title}"?`)) {
      return;
    }
    try {
      await deleteCatalog(id).unwrap();
      toast.success(`Catalog document "${title}" deleted`);
      refetch();
    } catch {
      toast.error("Failed to delete catalog document");
    }
  };

  const handleCopyLink = async (doc: CatalogDocumentRecord) => {
    if (!doc.url) {
      toast.error("Document link unavailable");
      return;
    }
    try {
      await navigator.clipboard.writeText(doc.url);
      setCopiedId(doc._id);
      toast.success("Document link copied!");
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const handleDownload = (doc: CatalogDocumentRecord) => {
    const targetUrl = doc.download_url || doc.url;
    if (!targetUrl) {
      toast.error("Document download link is unavailable. Please re-upload.");
      return;
    }
    trackDownload(doc._id).unwrap().catch(() => {});
    window.open(targetUrl, "_blank");
    toast.success("Downloading document...");
  };

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Breadcrumb & Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              href={portalHome}
              className="text-xs font-medium text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Dashboard</span>
            </Link>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Commercial Masters
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-xs">
              <FolderArchive className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Catalogues & Collateral
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Centralized master repository of product brochures, spec sheets, catalogs, and certificates.
              </p>
            </div>
          </div>
        </div>

        {canManageCatalogs && (
          <Link
            href={`${portalHome}/quotations/catalogs/new`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-xl shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Upload Catalogue</span>
          </Link>
        )}
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Collaterals
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {stats.total}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-xs font-medium text-purple-600 dark:text-purple-400">
            Product Catalogs
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {stats.fullCatalogs}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Brochures & Flyers
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {stats.brochures}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Technical Datasheets
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {stats.datasheets}
          </p>
        </div>
      </div>

      {/* Filter and View Controls Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by title, reference code, tags, or description..."
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                Clear
              </button>
            )}
          </div>

          {/* Grid vs Table View Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === "grid"
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title="Grid View"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === "table"
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title="Table View"
            >
              <ListIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 border-t border-slate-100 dark:border-slate-800 scrollbar-none">
          {CATEGORY_TABS.map((tab) => {
            const isActive = selectedCategory === (tab.value || "all");
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.value || "all")}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content Rendering: Grid vs Table */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 animate-pulse space-y-3"
            >
              <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-lg" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-sm w-3/4" />
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-sm w-1/2" />
            </div>
          ))}
        </div>
      ) : catalogs.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
          <div className="p-4 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 mb-3">
            <FolderArchive className="w-8 h-8" />
          </div>
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
            No catalogue documents found
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mt-1">
            {searchTerm || selectedCategory !== "all"
              ? "Try adjusting your search criteria or clearing filters."
              : "Upload company brochures, PDF catalogues, and datasheets to get started."}
          </p>
          {canManageCatalogs && (
            <Link
              href={`${portalHome}/quotations/catalogs/new`}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Upload Document
            </Link>
          )}
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {catalogs.map((doc) => (
            <CatalogCard
              key={doc._id}
              document={doc}
              portalHome={portalHome}
              canManage={canManageCatalogs}
              onPreview={(d) => setPreviewDoc(d)}
              onDelete={handleDelete}
            />
          ))}
        </div>
      ) : (
        /* Table View */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Size / Format</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {catalogs.map((doc) => {
                  const isPdf =
                    doc.mime_type === "application/pdf" ||
                    doc.original_name?.toLowerCase().endsWith(".pdf");

                  return (
                    <tr
                      key={doc._id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                            {isPdf ? (
                              <FileText className="w-4 h-4 text-rose-500" />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-blue-500" />
                            )}
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left line-clamp-1"
                            >
                              {doc.title}
                            </button>
                            <span className="text-[11px] text-slate-400 line-clamp-1">
                              {doc.original_name}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                          {doc.category.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500">
                        {doc.code || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatBytes(doc.size)} • {isPdf ? "PDF" : "Image"}
                      </td>
                      <td className="px-4 py-3">
                        {doc.applicable_products && doc.applicable_products.length > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-medium">
                            <Package className="w-3 h-3" />
                            {doc.applicable_products.length}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                            doc.is_active
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {doc.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            title="Preview"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(doc)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            title="Copy link"
                          >
                            {copiedId === doc._id ? (
                              <Check className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            title="Download"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          {canManageCatalogs && (
                            <>
                              <Link
                                href={`${portalHome}/quotations/catalogs/${doc._id}/edit`}
                                className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                                title="Edit"
                              >
                                <Pencil className="w-4 h-4" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDelete(doc._id, doc.title)}
                                className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      <DocumentPreviewModal
        document={previewDoc}
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
