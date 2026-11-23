/**
 * @fileoverview Form page component for creating and editing Catalog Documents.
 * @module components/quotations/catalogs/CatalogFormPage
 */
"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  UploadCloud,
  FileText,
  X,
  Check,
  Info,
} from "lucide-react";
import {
  useGetCatalogByIdQuery,
  useCreateCatalogMutation,
  useUpdateCatalogMutation,
  type CatalogCategory,
} from "@/store/api";
import { toast } from "@/lib/toast";
import { PortalBusyOverlay } from "@/components/portal/shared/PortalBusyOverlay";
import { formatBytes } from "./DocumentPreviewModal";

type Props = {
  mode: "create" | "edit";
  catalogId?: string;
  portalHome?: string;
};

const CATEGORIES: Array<{ value: CatalogCategory; label: string; desc: string }> = [
  { value: "full_catalog", label: "Full Product Catalog", desc: "Complete multi-product catalog book" },
  { value: "brochure", label: "Product Brochure", desc: "Sales brochure or flyer for customer distribution" },
  { value: "datasheet", label: "Technical Datasheet", desc: "Specifications, schematics and engineering parameters" },
  { value: "price_list", label: "Commercial Price List", desc: "Rate matrix or pricing catalogue" },
  { value: "certificate", label: "Compliance & Certificate", desc: "ISO, CE, FDA, test reports or legal credentials" },
  { value: "other", label: "Other Collateral", desc: "General presentation or marketing collateral" },
];

export function CatalogFormPage({
  mode,
  catalogId,
  portalHome = "/dashboard",
}: Props) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Form State
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [category, setCategory] = useState<CatalogCategory>("brochure");
  const [description, setDescription] = useState("");
  const [tagsInput, setTagsInput] = useState("");

  // Existing doc query for edit mode
  const {
    data: existingDoc,
    isLoading: isFetchingDoc,
    isError: isDocError,
  } = useGetCatalogByIdQuery(catalogId!, {
    skip: mode !== "edit" || !catalogId,
  });

  // Mutations
  const [createCatalog, { isLoading: isCreating }] = useCreateCatalogMutation();
  const [updateCatalog, { isLoading: isUpdating }] = useUpdateCatalogMutation();

  // Populate existing data in edit mode
  useEffect(() => {
    if (mode === "edit" && existingDoc) {
      setTitle(existingDoc.title || "");
      setCode(existingDoc.code || "");
      setCategory(existingDoc.category || "brochure");
      setDescription(existingDoc.description || "");
      setTagsInput(Array.isArray(existingDoc.tags) ? existingDoc.tags.join(", ") : "");
    }
  }, [mode, existingDoc]);

  // Handle file selection
  const handleFileChange = (file: File | null) => {
    if (!file) return;

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/svg+xml",
    ];

    if (!allowedTypes.includes(file.type)) {
      toast.error("Please upload a PDF document or image file (JPG, PNG, WebP).");
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      toast.error("File size cannot exceed 50MB.");
      return;
    }

    setSelectedFile(file);

    // Auto-fill title if empty
    if (!title) {
      const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
      setTitle(nameWithoutExt);
    }

    // Set preview URL for images
    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setFilePreviewUrl(url);
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      toast.error("Please provide a title for the document.");
      return;
    }

    if (mode === "create" && !selectedFile) {
      toast.error("Please select a PDF document or image file to upload.");
      return;
    }

    const formData = new FormData();
    if (selectedFile) {
      formData.append("file", selectedFile);
    }
    formData.append("title", title.trim());
    if (code.trim()) formData.append("code", code.trim().toUpperCase());
    formData.append("category", category);
    if (description.trim()) formData.append("description", description.trim());
    formData.append("tags", tagsInput);
    if (mode === "create") {
      formData.append("is_active", "true");
    }

    try {
      if (mode === "create") {
        await createCatalog(formData).unwrap();
        toast.success("Catalog document uploaded successfully!");
      } else {
        await updateCatalog({ id: catalogId!, body: formData }).unwrap();
        toast.success("Catalog document updated successfully!");
      }
      router.push(`${portalHome}/quotations/catalogs`);
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to save catalog document";
      toast.error(msg);
    }
  };

  const isSaving = isCreating || isUpdating;

  if (mode === "edit" && isDocError) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center space-y-3">
        <div className="p-4 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600">
          <Info className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Document Not Found
        </h2>
        <p className="text-xs text-slate-500 max-w-sm">
          This catalogue document could not be found or has been removed.
        </p>
        <Link
          href={`${portalHome}/quotations/catalogs`}
          className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl"
        >
          Return to Catalogues
        </Link>
      </div>
    );
  }

  return (
    <div className="relative min-h-[calc(100vh-4rem)] p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <PortalBusyOverlay active={isSaving || isFetchingDoc} />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            href={`${portalHome}/quotations/catalogs`}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Back to Catalogues"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                {mode === "create" ? "New Collateral" : "Edit Collateral"}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {mode === "create" ? "Upload Catalogue Document" : `Edit: ${existingDoc?.title || title}`}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={`${portalHome}/quotations/catalogs`}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-750 transition-colors"
          >
            Cancel
          </Link>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-xl shadow-xs transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{mode === "create" ? "Save & Upload" : "Update Document"}</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* File Upload Dropzone */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Document File (PDF / Image)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload catalog PDF, high-res brochure images, or technical datasheets (Max: 50MB).
              </p>
            </div>
            {selectedFile && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setFilePreviewUrl(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="text-xs text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Remove selected file
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFileChange(e.target.files[0]);
              }
            }}
          />

          {selectedFile ? (
            /* Selected File Preview Box */
            <div className="flex items-center gap-4 p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20">
              {filePreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={filePreviewUrl}
                  alt="Preview"
                  className="w-16 h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-7 h-7" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatBytes(selectedFile.size)} • {selectedFile.type || "Document"}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1">
                  <Check className="w-3.5 h-3.5" />
                  Ready to upload
                </span>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors"
              >
                Change File
              </button>
            </div>
          ) : mode === "edit" && existingDoc ? (
            /* Existing file in edit mode */
            <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-3 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {existingDoc.original_name || existingDoc.filename}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatBytes(existingDoc.size)} • {existingDoc.mime_type}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-900 transition-colors"
              >
                Replace File
              </button>
            </div>
          ) : (
            /* Drag & drop upload area */
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed cursor-pointer transition-all duration-200 ${
                isDragging
                  ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20"
                  : "border-slate-300 dark:border-slate-700 hover:border-blue-400 hover:bg-slate-50 dark:hover:bg-slate-850"
              }`}
            >
              <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 mb-3">
                <UploadCloud className="w-8 h-8" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 text-center">
                Click to browse or drag and drop document here
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 text-center">
                Supported formats: PDF, PNG, JPG, JPEG, WebP (up to 50MB)
              </p>
            </div>
          )}
        </div>

        {/* Basic Information */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Document Metadata
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Document Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Master Surgical Instruments Catalogue 2026"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Reference Code / SKU
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. CAT-2026-MED"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Collateral Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CatalogCategory)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 capitalize"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Description / Summary
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of document contents, target audience, or edition details..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="e.g. orthopedic, instruments, hospital, 2026, export"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Add search keywords for sales executives to quickly locate this document.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom submit toolbar */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href={`${portalHome}/quotations/catalogs`}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 transition-colors"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-xl shadow-xs transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{mode === "create" ? "Upload & Save Document" : "Save Changes"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
