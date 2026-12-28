"use client";

import { useRef, useState } from "react";
import { ExternalLink, FileText, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  useAddEmployeeDocumentMutation,
  useDeleteEmployeeDocumentMutation,
  useGetEmployeeDocumentsQuery,
  useUpdateEmployeeDocumentMutation,
} from "@/store/api/employeeApiSlice";
import { publicHrmsApiOrigin } from "@/lib/env";
import type { EmployeeDocument } from "@/types/hrms";

function resolveHrmsFileUrl(url?: string) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${publicHrmsApiOrigin()}${url.startsWith("/") ? "" : "/"}${url}`;
}

function formatBytes(bytes?: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function EmployeeDocumentsTab({
  workspaceId,
  employeeId,
}: {
  workspaceId: string;
  employeeId: string;
}) {
  const { data, isLoading } = useGetEmployeeDocumentsQuery({ workspaceId, employeeId });
  const [addDoc, { isLoading: adding }] = useAddEmployeeDocumentMutation();
  const [updateDoc] = useUpdateEmployeeDocumentMutation();
  const [deleteDoc] = useDeleteEmployeeDocumentMutation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    title: "",
    category: "id_proof" as EmployeeDocument["category"],
    fileUrl: "",
    expiryDate: "",
    verified: false,
  });

  const docs = data?.data ?? [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      if (selectedFile) {
        const fd = new FormData();
        fd.append("title", form.title.trim());
        fd.append("category", form.category);
        if (form.expiryDate) fd.append("expiryDate", form.expiryDate);
        fd.append("verified", String(form.verified));
        fd.append("file", selectedFile);
        await addDoc({ workspaceId, employeeId, body: fd }).unwrap();
      } else {
        await addDoc({ workspaceId, employeeId, body: form }).unwrap();
      }
      toast.success("Document uploaded");
      setForm({ title: "", category: "id_proof", fileUrl: "", expiryDate: "", verified: false });
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch {
      toast.error("Failed to upload document");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-1 self-start"
      >
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Plus className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">Upload Document</h3>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Title *</label>
          <input
            type="text"
            required
            placeholder="e.g. Offer Letter / PAN Card"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Category</label>
          <select
            value={form.category}
            onChange={(e) =>
              setForm((f) => ({ ...f, category: e.target.value as EmployeeDocument["category"] }))
            }
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
          >
            <option value="id_proof">ID Proof</option>
            <option value="offer_letter">Offer Letter</option>
            <option value="contract">Contract</option>
            <option value="tax">Tax Document</option>
            <option value="education">Education</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Upload File (PDF, Image, Doc)</label>
          <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-surface-muted/30 px-3 py-4 text-center cursor-pointer hover:border-primary/50 transition">
            <Upload className="h-4 w-4 text-primary" />
            <span className="text-[11px] font-medium text-foreground">
              {selectedFile ? selectedFile.name : "Click to choose file (max 15MB)"}
            </span>
            {selectedFile && (
              <span className="text-[10px] text-muted">{formatBytes(selectedFile.size)}</span>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setSelectedFile(file);
                if (file && !form.title.trim()) {
                  setForm((f) => ({ ...f, title: file.name.replace(/\.[^.]+$/, "") }));
                }
              }}
              className="hidden"
            />
          </label>
        </div>

        {!selectedFile && (
          <div>
            <label className="block text-xs font-semibold mb-1">Or External URL</label>
            <input
              type="text"
              placeholder="https://..."
              value={form.fileUrl}
              onChange={(e) => setForm((f) => ({ ...f, fileUrl: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold mb-1">Expiry Date (Optional)</label>
          <input
            type="date"
            value={form.expiryDate}
            onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
          />
        </div>

        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={form.verified}
            onChange={(e) => setForm((f) => ({ ...f, verified: e.target.checked }))}
          />
          <span>Mark as verified</span>
        </label>

        <button
          type="submit"
          disabled={adding}
          className="w-full rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
        >
          {adding ? "Uploading..." : "Upload Document"}
        </button>
      </form>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">
            Employee Documents ({docs.length})
          </h3>
        </div>
        {isLoading ? (
          <div className="text-xs text-muted">Loading documents...</div>
        ) : docs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
            No documents uploaded yet.
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border">
            {docs.map((d) => {
              const href = resolveHrmsFileUrl(d.fileUrl);
              return (
                <div
                  key={d._id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-foreground">{d.title}</div>
                    <div className="text-[11px] text-muted capitalize">
                      {d.category.replace("_", " ")}
                      {d.fileName ? ` • ${d.fileName}` : ""}
                      {d.fileSize ? ` (${formatBytes(d.fileSize)})` : ""}
                      {d.expiryDate ? ` • Exp: ${d.expiryDate}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateDoc({
                          workspaceId,
                          employeeId,
                          docId: d._id,
                          body: { verified: !d.verified },
                        })
                      }
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                        d.verified
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-surface-muted text-muted hover:text-foreground"
                      }`}
                    >
                      {d.verified ? "Verified" : "Pending"}
                    </button>
                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc({ workspaceId, employeeId, docId: d._id }).unwrap();
                        toast.success("Document removed");
                      }}
                      className="text-muted hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
