"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, Building2, Check, ExternalLink, MapPin, Plus, Shield, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateWorkspaceMutation,
  useGetWorkspaceMembersQuery,
  useGetWorkspacesQuery,
  useRemoveWorkspaceMemberMutation,
  useUpdateWorkspaceMutation,
  useUpsertWorkspaceMemberMutation,
} from "@/store/api/workspaceApiSlice";
import { useGetAuthUsersQuery } from "@/store/api/directoryApiSlice";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import type { Workspace, WorkspaceMember } from "@/types/hrms";

export default function WorkspacesPage() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const { data, isLoading } = useGetWorkspacesQuery({ includeArchived });
  const { workspaceId, selectWorkspace } = useActiveWorkspace();

  const [createWorkspace, { isLoading: creating }] = useCreateWorkspaceMutation();
  const [updateWorkspace] = useUpdateWorkspaceMutation();

  const [showCreate, setShowCreate] = useState(false);
  const [membersWorkspace, setMembersWorkspace] = useState<Workspace | null>(null);
  const [selectedAuthUserId, setSelectedAuthUserId] = useState("");
  const [memberRole, setMemberRole] = useState<WorkspaceMember["role"]>("admin");

  const { data: membersRes } = useGetWorkspaceMembersQuery(membersWorkspace?._id || "", {
    skip: !membersWorkspace,
  });
  const { data: authUsersRes } = useGetAuthUsersQuery(undefined, { skip: !membersWorkspace });
  const [upsertMember] = useUpsertWorkspaceMemberMutation();
  const [removeMember] = useRemoveWorkspaceMemberMutation();

  const [form, setForm] = useState({
    name: "",
    code: "",
    location: "",
    currency: "INR",
    timezone: "Asia/Kolkata",
    description: "",
  });

  const workspaces = data?.data ?? [];
  const authUsers = authUsersRes?.data ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Workspace name is required");
      return;
    }
    try {
      const res = await createWorkspace(form).unwrap();
      toast.success(`Workspace "${res.data.name}" created`);
      selectWorkspace(res.data._id);
      setForm({
        name: "",
        code: "",
        location: "",
        currency: "INR",
        timezone: "Asia/Kolkata",
        description: "",
      });
      setShowCreate(false);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to create workspace";
      toast.error(msg);
    }
  };

  const toggleArchive = async (ws: Workspace) => {
    const nextStatus = ws.status === "active" ? "archived" : "active";
    try {
      await updateWorkspace({ workspaceId: ws._id, body: { status: nextStatus } }).unwrap();
      toast.success(nextStatus === "archived" ? "Workspace archived" : "Workspace restored");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to update workspace";
      toast.error(msg);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!membersWorkspace || !selectedAuthUserId) return;
    const authUser = authUsers.find((u) => u._id === selectedAuthUserId);
    if (!authUser) return;
    try {
      await upsertMember({
        workspaceId: membersWorkspace._id,
        body: {
          userId: authUser._id,
          name: authUser.name,
          email: authUser.email,
          role: memberRole,
        },
      }).unwrap();
      toast.success(`Added ${authUser.name} as ${memberRole}`);
      setSelectedAuthUserId("");
    } catch {
      toast.error("Failed to add workspace member");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-foreground">HRMS Workspaces</h1>
          <p className="text-xs text-muted">
            Each workspace maintains its own employees, shifts, attendance, leaves, and payroll.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-border"
            />
            Show archived
          </label>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Workspace</span>
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">Create New Workspace</h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Workspace Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Mumbai HQ"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Code (auto if blank)
              </label>
              <input
                type="text"
                placeholder="e.g. MUM-HQ"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Location</label>
              <input
                type="text"
                placeholder="City / Branch"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Currency</label>
              <input
                type="text"
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Timezone</label>
              <input
                type="text"
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Description
              </label>
              <input
                type="text"
                placeholder="Optional notes"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
            >
              {creating ? "Creating..." : "Create Workspace"}
            </button>
          </div>
        </form>
      )}

      {membersWorkspace && (
        <div className="rounded-2xl border border-primary/30 bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Workspace Members — {membersWorkspace.name}
              </h2>
              <p className="text-[11px] text-muted">
                Assign Auth Service users who can manage or view this workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMembersWorkspace(null)}
              className="text-xs text-muted hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>

          <form onSubmit={handleAddMember} className="flex flex-wrap items-center gap-2">
            <select
              required
              value={selectedAuthUserId}
              onChange={(e) => setSelectedAuthUserId(e.target.value)}
              className="flex-1 min-w-[220px] rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            >
              <option value="">Select Auth Service user...</option>
              {authUsers.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.email}) — {u.department}
                </option>
              ))}
            </select>
            <select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value as WorkspaceMember["role"])}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            >
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="hr_manager">HR Manager</option>
              <option value="viewer">Viewer</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover cursor-pointer"
            >
              Add Member
            </button>
          </form>

          <div className="divide-y divide-border rounded-xl border border-border">
            {(membersRes?.data ?? []).length === 0 ? (
              <div className="p-4 text-center text-xs text-muted">No members assigned yet.</div>
            ) : (
              (membersRes?.data ?? []).map((m) => (
                <div key={m._id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-foreground">{m.name || m.userId}</div>
                    <div className="text-[11px] text-muted">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                      {m.role}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        removeMember({ workspaceId: membersWorkspace._id, memberId: m._id })
                      }
                      className="text-muted hover:text-rose-500 cursor-pointer"
                      title="Remove member"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : workspaces.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <Building2 className="mx-auto h-8 w-8 text-muted" />
          <p className="mt-3 text-sm font-semibold text-foreground">No workspaces found</p>
          <p className="mt-1 text-xs text-muted">
            Click &ldquo;New Workspace&rdquo; above to create your first workspace.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => {
            const isActive = ws._id === workspaceId;
            return (
              <div
                key={ws._id}
                className={`flex flex-col justify-between rounded-2xl border p-5 shadow-sm transition ${
                  isActive
                    ? "border-primary bg-card ring-1 ring-primary/30"
                    : "border-border bg-card hover:border-primary/40"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/workspaces/${ws._id}`}
                          className="block truncate text-sm font-bold text-foreground hover:text-primary transition"
                        >
                          {ws.name}
                        </Link>
                        <span className="inline-block rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-muted">
                          {ws.code}
                        </span>
                      </div>
                    </div>
                    {ws.status === "archived" && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                        Archived
                      </span>
                    )}
                  </div>

                  {ws.location && (
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                      <MapPin className="h-3.5 w-3.5" />
                      <span className="truncate">{ws.location}</span>
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-surface-muted/60 p-3 text-xs">
                    <div>
                      <div className="text-[10px] text-muted">Employees</div>
                      <div className="mt-0.5 flex items-center gap-1 font-bold text-foreground">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        <span>{ws.stats?.activeEmployees ?? 0}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted">Present Today</div>
                      <div className="mt-0.5 font-bold text-foreground">
                        {ws.stats?.presentToday ?? 0}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 gap-1">
                  {ws.status === "active" ? (
                    <button
                      type="button"
                      onClick={() => {
                        selectWorkspace(ws._id);
                        toast.success(`Switched to ${ws.name}`);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        isActive
                          ? "bg-primary/15 text-primary"
                          : "bg-surface-muted text-foreground hover:bg-primary hover:text-primary-foreground"
                      }`}
                    >
                      {isActive && <Check className="h-3.5 w-3.5" />}
                      <span>{isActive ? "Active" : "Switch"}</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-muted">Read-only</span>
                  )}

                  <div className="flex items-center gap-1">
                    <Link
                      href={`/dashboard/workspaces/${ws._id}`}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground transition"
                      title="View workspace details"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Details</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setMembersWorkspace(ws)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
                      title="Manage workspace members"
                    >
                      <Shield className="h-3.5 w-3.5" />
                      <span>Members</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleArchive(ws)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
                      title={ws.status === "active" ? "Archive workspace" : "Restore workspace"}
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
