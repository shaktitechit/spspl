"use client";

import { useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  Laptop,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  useAddEmployeeAssetMutation,
  useDeleteEmployeeAssetMutation,
  useGetEmployeeAssetsQuery,
  useUpdateEmployeeAssetMutation,
  useUpdateEmployeeMutation,
} from "@/store/api/employeeApiSlice";
import { publicHrmsApiOrigin } from "@/lib/env";
import { getIstTodayIso } from "@/lib/date";
import type { Employee, EmployeeAsset } from "@/types/hrms";

function resolveHrmsFileUrl(url?: string) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${publicHrmsApiOrigin()}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function EmployeeAssetsTab({
  workspaceId,
  employeeId,
  employee,
}: {
  workspaceId: string;
  employeeId: string;
  employee: Employee;
}) {
  const { data, isLoading } = useGetEmployeeAssetsQuery({ workspaceId, employeeId });
  const [addAsset, { isLoading: adding }] = useAddEmployeeAssetMutation();
  const [updateAsset] = useUpdateEmployeeAssetMutation();
  const [deleteAsset] = useDeleteEmployeeAssetMutation();
  const [updateEmployee, { isLoading: savingEquipment }] = useUpdateEmployeeMutation();
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  const [equipmentForm, setEquipmentForm] = useState({
    officialPhone: employee.officialPhone || "",
    hasOfficialPhone: Boolean(employee.hasOfficialPhone),
    hasLaptop: Boolean(employee.hasLaptop),
    isKitEngineer: Boolean(employee.isKitEngineer),
    liveTrackingEnabled: Boolean(employee.liveTrackingEnabled),
  });

  useEffect(() => {
    setEquipmentForm({
      officialPhone: employee.officialPhone || "",
      hasOfficialPhone: Boolean(employee.hasOfficialPhone),
      hasLaptop: Boolean(employee.hasLaptop),
      isKitEngineer: Boolean(employee.isKitEngineer),
      liveTrackingEnabled: Boolean(employee.liveTrackingEnabled),
    });
  }, [employee]);

  const handleSaveEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateEmployee({
        workspaceId,
        employeeId,
        body: {
          officialPhone: equipmentForm.officialPhone.trim(),
          hasOfficialPhone: equipmentForm.hasOfficialPhone,
          hasLaptop: equipmentForm.hasLaptop,
          isKitEngineer: equipmentForm.isKitEngineer,
          liveTrackingEnabled: equipmentForm.liveTrackingEnabled,
        },
      }).unwrap();
      toast.success("Equipment & official contact updated");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to update equipment & official contact";
      toast.error(msg);
    }
  };

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [form, setForm] = useState({
    assetName: "",
    assetCode: "",
    category: "laptop" as EmployeeAsset["category"],
    serialNumber: "",
    assignedDate: getIstTodayIso(),
    condition: "good" as EmployeeAsset["condition"],
  });

  const assets = data?.data ?? [];

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.assetName.trim() || !form.assetCode.trim()) return;
    try {
      if (selectedFiles.length > 0) {
        const fd = new FormData();
        fd.append("assetName", form.assetName.trim());
        fd.append("assetCode", form.assetCode.trim().toUpperCase());
        fd.append("category", form.category);
        fd.append("serialNumber", form.serialNumber);
        fd.append("assignedDate", form.assignedDate);
        fd.append("condition", form.condition);
        for (const f of selectedFiles) {
          fd.append("files", f);
        }
        await addAsset({ workspaceId, employeeId, body: fd }).unwrap();
      } else {
        await addAsset({ workspaceId, employeeId, body: form }).unwrap();
      }
      toast.success("Asset assigned");
      setForm({
        assetName: "",
        assetCode: "",
        category: "laptop",
        serialNumber: "",
        assignedDate: getIstTodayIso(),
        condition: "good",
      });
      setSelectedFiles([]);
      if (filesInputRef.current) filesInputRef.current.value = "";
    } catch {
      toast.error("Failed to assign asset");
    }
  };

  return (
    <div className="space-y-6">
      {/* Equipment & Official Contact */}
      <form
        onSubmit={handleSaveEquipment}
        className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Equipment & Official Contact
              </h3>
              <p className="text-[11px] text-muted">
                Manage official phone, laptop, engineer kit, and live location tracking flags.
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingEquipment}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savingEquipment ? "Saving..." : "Save Equipment"}</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold mb-1">
              Official Phone Num
            </label>
            <input
              type="text"
              placeholder="e.g. +91 98765 43210"
              value={equipmentForm.officialPhone}
              onChange={(e) =>
                setEquipmentForm((f) => ({ ...f, officialPhone: e.target.value }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={equipmentForm.hasOfficialPhone}
              onChange={(e) =>
                setEquipmentForm((f) => ({ ...f, hasOfficialPhone: e.target.checked }))
              }
              className="rounded border-border"
            />
            <span>Official Phone Num (Yes/No)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={equipmentForm.hasLaptop}
              onChange={(e) =>
                setEquipmentForm((f) => ({ ...f, hasLaptop: e.target.checked }))
              }
              className="rounded border-border"
            />
            <span>Laptop (Yes/No)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={equipmentForm.isKitEngineer}
              onChange={(e) =>
                setEquipmentForm((f) => ({ ...f, isKitEngineer: e.target.checked }))
              }
              className="rounded border-border"
            />
            <span>Kit Engineer (Yes/No)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={equipmentForm.liveTrackingEnabled}
              onChange={(e) =>
                setEquipmentForm((f) => ({
                  ...f,
                  liveTrackingEnabled: e.target.checked,
                }))
              }
              className="rounded border-border"
            />
            <span>Live Location Tracking</span>
          </label>
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-3">
      <form
        onSubmit={handleAssign}
        className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-1 self-start"
      >
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Plus className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">Assign Asset</h3>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Asset Name *</label>
            <input
              type="text"
              required
              placeholder="MacBook Pro 14"
              value={form.assetName}
              onChange={(e) => setForm((f) => ({ ...f, assetName: e.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Asset Code *</label>
            <input
              type="text"
              required
              placeholder="AST-104"
              value={form.assetCode}
              onChange={(e) =>
                setForm((f) => ({ ...f, assetCode: e.target.value.toUpperCase() }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) =>
                setForm((f) => ({ ...f, category: e.target.value as EmployeeAsset["category"] }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            >
              <option value="laptop">Laptop</option>
              <option value="mobile">Mobile</option>
              <option value="access_card">Access Card</option>
              <option value="vehicle">Vehicle</option>
              <option value="kit">Kit</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Condition</label>
            <select
              value={form.condition}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  condition: e.target.value as EmployeeAsset["condition"],
                }))
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            >
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="damaged">Damaged</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Serial Number</label>
          <input
            type="text"
            value={form.serialNumber}
            onChange={(e) => setForm((f) => ({ ...f, serialNumber: e.target.value }))}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Handover Receipt / Photos (Optional)
          </label>
          <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-surface-muted/30 px-3 py-3.5 text-center cursor-pointer hover:border-primary/50 transition">
            <Upload className="h-4 w-4 text-primary" />
            <span className="text-[11px] font-medium text-foreground">
              {selectedFiles.length > 0
                ? `${selectedFiles.length} file(s) selected`
                : "Attach handover form, invoice, or photo"}
            </span>
            <input
              ref={filesInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
              onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
              className="hidden"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={adding}
          className="w-full rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
        >
          {adding ? "Assigning..." : "Assign Asset"}
        </button>
      </form>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 lg:col-span-2">
        <div className="flex items-center gap-2">
          <Laptop className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">Assigned Assets ({assets.length})</h3>
        </div>
        {isLoading ? (
          <div className="text-xs text-muted">Loading assets...</div>
        ) : assets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted">
            No company assets assigned yet.
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border">
            {assets.map((a) => (
              <div
                key={a._id}
                className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="font-bold text-foreground">
                    {a.assetName}{" "}
                    <span className="text-[10px] text-primary">({a.assetCode})</span>
                  </div>
                  <div className="text-[11px] text-muted">
                    {a.category} • S/N: {a.serialNumber || "—"} • {a.condition}
                  </div>
                  {(a.attachments?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {a.attachments!.map((att, idx) => (
                        <a
                          key={att._id || idx}
                          href={resolveHrmsFileUrl(att.fileUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted/40 px-2 py-0.5 text-[10px] font-medium text-primary hover:underline"
                        >
                          <Paperclip className="h-2.5 w-2.5" />
                          <span>{att.fileName}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      a.status === "assigned"
                        ? "bg-emerald-500/15 text-emerald-500"
                        : "bg-surface-muted text-muted"
                    }`}
                  >
                    {a.status}
                  </span>
                  {a.status === "assigned" && (
                    <button
                      type="button"
                      onClick={() =>
                        updateAsset({
                          workspaceId,
                          employeeId,
                          assetId: a._id,
                          body: {
                            status: "returned",
                            returnDate: getIstTodayIso(),
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold hover:bg-surface-muted cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Return</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAsset({ workspaceId, employeeId, assetId: a._id }).unwrap();
                      toast.success("Asset removed");
                    }}
                    className="text-muted hover:text-rose-500 cursor-pointer"
                    title="Delete asset"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  </div>
  );
}
