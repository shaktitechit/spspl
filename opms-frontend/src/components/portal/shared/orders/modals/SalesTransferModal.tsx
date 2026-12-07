"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Loader2, Search, Users, X } from "lucide-react";

import { resolveOrderCounterparty } from "@/components/portal/sales/partyDisplay";
import { pickOrders } from "@/components/portal/shared/lib/pickOrders";
import { pickUsersList } from "@/components/portal/shared/lib/userDisplay";
import {
  formatDateShort,
  formatMoney,
  orderKey,
  renderWorkflowStatusBadge,
  type OrderListRow,
} from "@/components/portal/shared/orders/list/orderListDisplay";
import type { OrderWorkflowTabCategory } from "@/components/portal/shared/orders/list/orderWorkflowTabs";
import { mutationRejectedMessage } from "@/lib/mutationMessages";
import { normalizeRole } from "@/lib/opmsAuth";
import { toast } from "@/lib/toast";
import {
  useBulkTransferSalesMutation,
  useListOrdersQuery,
  useListUsersQuery,
} from "@/store/api";

type SalesTransferModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onTransferred?: () => void;
  partyNameById: Map<string, string>;
};

type UserOption = {
  id: string;
  label: string;
  subLabel: string;
  rolesLabel: string;
  isActive: boolean;
};

function normalizeUserOptions(raw: unknown): UserOption[] {
  const list = pickUsersList(raw);
  const out: UserOption[] = [];
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const u = row as Record<string, unknown>;
    const id = u._id != null ? String(u._id) : u.id != null ? String(u.id) : "";
    if (!id) continue;
    const name = typeof u.name === "string" ? u.name.trim() : "";
    const username = typeof u.username === "string" ? u.username.trim() : "";
    const email = typeof u.email === "string" ? u.email.trim() : "";
    const isActive = u.is_active !== false;
    const label = name || username || email || id;
    const subLabel = email || username || "";
    const rawRoles = Array.isArray(u.roles) ? u.roles : [];
    const roleNames = rawRoles
      .map((r) => {
        if (typeof r === "string") return normalizeRole(r);
        if (r && typeof r === "object") {
          const rec = r as Record<string, unknown>;
          return normalizeRole(rec.name ?? rec.code ?? "");
        }
        return "";
      })
      .filter(Boolean);
    const dept = typeof u.department === "string" ? u.department.trim() : "";
    const rolesLabel = roleNames.length > 0 ? roleNames.join(", ") : dept;
    out.push({ id, label, subLabel, rolesLabel, isActive });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

export function SalesTransferModal({
  isOpen,
  onClose,
  onTransferred,
  partyNameById,
}: SalesTransferModalProps) {
  const [fromUserId, setFromUserId] = useState("");
  const [toUserId, setToUserId] = useState("");
  const [scope, setScope] = useState<"all" | "selected">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [includeClosedDelivered, setIncludeClosedDelivered] = useState(false);
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [includeOnHold, setIncludeOnHold] = useState(false);
  const [includeDrafts, setIncludeDrafts] = useState(true);
  const [transferCreatedBy, setTransferCreatedBy] = useState(true);
  const [transferUnbilled, setTransferUnbilled] = useState(true);
  const [previewSearch, setPreviewSearch] = useState("");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    if (!isOpen) {
      setFromUserId("");
      setToUserId("");
      setScope("all");
      setSelectedIds([]);
      setIncludeClosedDelivered(false);
      setIncludeCancelled(false);
      setIncludeOnHold(false);
      setIncludeDrafts(true);
      setTransferCreatedBy(true);
      setTransferUnbilled(true);
      setPreviewSearch("");
      setRemarks("");
    }
  }, [isOpen]);

  const usersQ = useListUsersQuery({}, { skip: !isOpen });

  const userOptions = useMemo(
    () => normalizeUserOptions(usersQ.data),
    [usersQ.data],
  );

  const targetUserOptions = useMemo(
    () => userOptions.filter((u) => u.isActive && u.id !== fromUserId),
    [userOptions, fromUserId],
  );

  const previewOrdersQ = useListOrdersQuery(
    {
      view: "list",
      paginate: "true",
      all: "true",
      page: "1",
      tab: "all",
      sales_tabs: "true",
      assigned_sales_user: fromUserId,
      include_created_by: transferCreatedBy ? "true" : "false",
    },
    {
      skip: !isOpen || !fromUserId,
      refetchOnMountOrArgChange: true,
    },
  );

  const rawOrders = useMemo(
    () => pickOrders(previewOrdersQ.data) as OrderListRow[],
    [previewOrdersQ.data],
  );

  const eligibleOrders = useMemo(() => {
    return rawOrders.filter((o) => {
      const st = String(o.status || "").toLowerCase();
      if (!includeClosedDelivered && (st === "closed" || st === "delivered")) {
        return false;
      }
      if (!includeCancelled && st === "cancelled") {
        return false;
      }
      if (!includeOnHold && st === "on_hold") {
        return false;
      }
      if (!includeDrafts && st === "draft") {
        return false;
      }
      return true;
    });
  }, [
    rawOrders,
    includeClosedDelivered,
    includeCancelled,
    includeOnHold,
    includeDrafts,
  ]);

  const filteredPreviewOrders = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return eligibleOrders;
    return eligibleOrders.filter((o) => {
      const id = orderKey(o);
      const orderNo = String(o.order_no ?? o.order_number ?? id).toLowerCase();
      const party = resolveOrderCounterparty(
        o as Record<string, unknown>,
        partyNameById,
      ).toLowerCase();
      return orderNo.includes(q) || party.includes(q);
    });
  }, [eligibleOrders, previewSearch, partyNameById]);

  // Prune selectedIds if filter changes remove previously selected orders
  useEffect(() => {
    const validSet = new Set(eligibleOrders.map((o) => orderKey(o)));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [eligibleOrders]);

  const [bulkTransferSales, { isLoading: isSubmitting }] =
    useBulkTransferSalesMutation();

  if (!isOpen) return null;

  const fromUser = userOptions.find((u) => u.id === fromUserId);
  const toUser = userOptions.find((u) => u.id === toUserId);

  const selectedSet = new Set(selectedIds);
  const allVisibleSelected =
    filteredPreviewOrders.length > 0 &&
    filteredPreviewOrders.every((o) => selectedSet.has(orderKey(o)));

  const transferCount =
    scope === "all" ? eligibleOrders.length : selectedIds.length;

  const canSubmit =
    Boolean(fromUserId) &&
    Boolean(toUserId) &&
    fromUserId !== toUserId &&
    transferCount > 0 &&
    !isSubmitting;

  const toggleOrder = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredPreviewOrders.map((o) => orderKey(o)).filter(Boolean);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      const res = await bulkTransferSales({
        from_user_id: fromUserId,
        to_user_id: toUserId,
        scope,
        order_ids: scope === "selected" ? selectedIds : undefined,
        include_closed_delivered: includeClosedDelivered,
        include_cancelled: includeCancelled,
        include_on_hold: includeOnHold,
        include_drafts: includeDrafts,
        transfer_created_by: transferCreatedBy,
        transfer_unbilled: transferCreatedBy && transferUnbilled,
        remarks: remarks.trim() || undefined,
      }).unwrap();

      const unbilledNote =
        res.unbilledModifiedCount > 0
          ? ` and ${res.unbilledModifiedCount} unbilled record(s)`
          : "";
      toast.success(
        `Transferred ${res.modifiedCount} order(s)${unbilledNote} to ${toUser?.label ?? "target rep"}`,
      );
      onTransferred?.();
      onClose();
    } catch (rejected) {
      toast.error(mutationRejectedMessage(rejected));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sales-transfer-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="sales-transfer-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Bulk Sales Transfer
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reassign orders from one sales representative to another
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-white/5 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Rep Selectors */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                From User
              </label>
              <select
                value={fromUserId}
                onChange={(e) => {
                  const next = e.target.value;
                  setFromUserId(next);
                  setSelectedIds([]);
                  if (next && next === toUserId) {
                    setToUserId("");
                  }
                }}
                disabled={usersQ.isLoading || isSubmitting}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Select source user…</option>
                {userOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                    {u.subLabel ? ` (${u.subLabel})` : ""}
                    {u.rolesLabel ? ` — ${u.rolesLabel}` : ""}
                    {!u.isActive ? " [Inactive]" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                To User
              </label>
              <select
                value={toUserId}
                onChange={(e) => setToUserId(e.target.value)}
                disabled={usersQ.isLoading || isSubmitting}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Select target user…</option>
                {targetUserOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                    {u.subLabel ? ` (${u.subLabel})` : ""}
                    {u.rolesLabel ? ` — ${u.rolesLabel}` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Options & Scope */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-white/10 dark:bg-slate-950/50">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeDrafts}
                  onChange={(e) => setIncludeDrafts(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                Include Drafts
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeClosedDelivered}
                  onChange={(e) => setIncludeClosedDelivered(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                Include Closed / Delivered
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeCancelled}
                  onChange={(e) => setIncludeCancelled(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                Include Cancelled
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeOnHold}
                  onChange={(e) => setIncludeOnHold(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                Include On Hold
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={transferCreatedBy}
                  onChange={(e) => setTransferCreatedBy(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                Also transfer creator (`created_by`)
              </label>
              {transferCreatedBy && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={transferUnbilled}
                    onChange={(e) => setTransferUnbilled(e.target.checked)}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  Update Unbilled Orders
                </label>
              )}
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-white/10 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setScope("all")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  scope === "all"
                    ? "bg-primary text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                All Matching ({eligibleOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setScope("selected")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  scope === "selected"
                    ? "bg-primary text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                Select Specific ({selectedIds.length})
              </button>
            </div>
          </div>

          {/* Preview Table */}
          {!fromUserId ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-white/10">
              <Users className="mb-2 h-6 w-6 text-slate-400" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Select a source sales representative to preview their orders.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-slate-950/60">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    placeholder="Filter preview by order no or party…"
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-primary focus:outline-none dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {previewOrdersQ.isFetching
                    ? "Loading orders…"
                    : `Showing ${filteredPreviewOrders.length} of ${eligibleOrders.length} eligible order(s)`}
                </span>
              </div>

              <div className="max-h-60 overflow-auto">
                {previewOrdersQ.isLoading ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading orders…
                  </div>
                ) : filteredPreviewOrders.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No eligible orders found for this sales rep with the current filters.
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900">
                      <tr className="border-b border-slate-200 dark:border-white/10">
                        {scope === "selected" && (
                          <th className="w-10 px-3 py-2">
                            <input
                              type="checkbox"
                              checked={allVisibleSelected}
                              onChange={toggleSelectAllVisible}
                              aria-label="Select all visible orders"
                              className="rounded border-slate-300 text-primary focus:ring-primary"
                            />
                          </th>
                        )}
                        <th className="px-3 py-2 font-semibold text-slate-500">Order No</th>
                        <th className="px-3 py-2 font-semibold text-slate-500">Party</th>
                        <th className="px-3 py-2 font-semibold text-slate-500">Order Date</th>
                        <th className="px-3 py-2 font-semibold text-slate-500">Grand Total</th>
                        <th className="px-3 py-2 font-semibold text-slate-500">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {filteredPreviewOrders.map((o) => {
                        const id = orderKey(o);
                        const orderNo =
                          typeof o.order_no === "string"
                            ? o.order_no
                            : typeof o.order_number === "string"
                              ? o.order_number
                              : id;
                        const partyLabel = resolveOrderCounterparty(
                          o as Record<string, unknown>,
                          partyNameById,
                        );
                        const total = Number(o.grand_total ?? o.total ?? 0);
                        const checked = selectedSet.has(id);
                        return (
                          <tr
                            key={id}
                            onClick={() => {
                              if (scope === "selected") toggleOrder(id);
                            }}
                            className={`${
                              scope === "selected"
                                ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5"
                                : ""
                            }`}
                          >
                            {scope === "selected" && (
                              <td
                                className="px-3 py-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleOrder(id)}
                                  aria-label={`Select order ${orderNo}`}
                                  className="rounded border-slate-300 text-primary focus:ring-primary"
                                />
                              </td>
                            )}
                            <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                              {orderNo}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                              {partyLabel}
                            </td>
                            <td className="px-3 py-2 text-slate-500">
                              {formatDateShort(o.order_date ?? o.createdAt)}
                            </td>
                            <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                              {formatMoney(total)}
                            </td>
                            <td className="px-3 py-2">
                              {renderWorkflowStatusBadge(
                                ((o as { workflow_tab?: string; process_stage?: string })
                                  .workflow_tab ??
                                  (o as { process_stage?: string }).process_stage ??
                                  o.status ??
                                  "draft") as OrderWorkflowTabCategory | "draft",
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* Remarks */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Remarks / Reason (optional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Territory handover / Rep exited"
              disabled={isSubmitting}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Summary Banner */}
          {fromUser && toUser && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/40 dark:bg-amber-950/30 dark:text-amber-200">
              You are about to transfer{" "}
              <span className="font-bold">{transferCount} order(s)</span> from{" "}
              <span className="font-semibold">{fromUser.label}</span> to{" "}
              <span className="font-semibold">{toUser.label}</span>.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-amber-500 dark:hover:bg-amber-400"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Transferring…
              </>
            ) : (
              <>
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Transfer {transferCount} Order{transferCount === 1 ? "" : "s"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
