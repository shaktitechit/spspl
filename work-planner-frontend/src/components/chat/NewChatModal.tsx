"use client";

import React, { useMemo, useState } from "react";
import { X, Users, MessageSquare, Check } from "lucide-react";
import { useGetUsersQuery } from "@/store/api/authApiSlice";
import { useGetHelpDeskUsersQuery } from "@/store/api/helpDeskApiSlice";
import {
  useCreateDirectConversationMutation,
  useCreateGroupConversationMutation,
} from "@/store/api/chatApiSlice";
import { useChat } from "@/hooks/useChat";
import { toast } from "sonner";

interface NewChatModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (conversationId: string) => void;
}

export function NewChatModal({ open, onClose, onCreated }: NewChatModalProps) {
  const { currentUserId, joinRoom } = useChat();
  const { data: authUsers = [] } = useGetUsersQuery(undefined, { skip: !open });
  const { data: helpDeskUsers = [] } = useGetHelpDeskUsersQuery(undefined, { skip: !open });

  const users = useMemo(() => {
    const map = new Map<string, any>();
    [...helpDeskUsers, ...authUsers].forEach((u: any) => {
      const uid = String(u?._id || u?.id || "");
      if (uid && !map.has(uid)) map.set(uid, u);
    });
    return Array.from(map.values());
  }, [authUsers, helpDeskUsers]);

  const [mode, setMode] = useState<"direct" | "group">("direct");
  const [groupName, setGroupName] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");

  const [createDirect, { isLoading: creatingDirect }] = useCreateDirectConversationMutation();
  const [createGroup, { isLoading: creatingGroup }] = useCreateGroupConversationMutation();

  const availableUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const uid = String(u._id || u.id || "");
      if (!uid || uid === currentUserId) return false;
      if (!q) return true;
      return (
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.department || "").toLowerCase().includes(q)
      );
    });
  }, [users, currentUserId, search]);

  if (!open) return null;

  const toggleMember = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleStartDirect = async (targetUserId: string) => {
    try {
      const res = await createDirect({ targetUserId }).unwrap();
      joinRoom(res.conversation._id);
      onCreated(res.conversation._id);
      onClose();
    } catch {
      toast.error("Failed to start conversation");
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      toast.error("Please enter a group name");
      return;
    }
    if (selectedIds.length === 0) {
      toast.error("Select at least one participant");
      return;
    }
    try {
      const res = await createGroup({
        name: groupName.trim(),
        participantIds: selectedIds,
      }).unwrap();
      joinRoom(res.conversation._id);
      setGroupName("");
      setSelectedIds([]);
      onCreated(res.conversation._id);
      onClose();
    } catch {
      toast.error("Failed to create group");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-bold text-foreground">Start New Conversation</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-border p-3">
          <button
            type="button"
            onClick={() => setMode("direct")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              mode === "direct"
                ? "bg-primary text-white"
                : "bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Direct Message
          </button>
          <button
            type="button"
            onClick={() => setMode("group")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              mode === "group"
                ? "bg-primary text-white"
                : "bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Group Chat
          </button>
        </div>

        <div className="space-y-3 border-b border-border p-3">
          {mode === "group" && (
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Field Ops Team)"
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
            />
          )}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teammates by name, email, or department…"
            className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-border/50">
          {availableUsers.map((u) => {
            const uid = String(u._id || u.id);
            const selected = selectedIds.includes(uid);
            return (
              <button
                key={uid}
                type="button"
                disabled={creatingDirect}
                onClick={() =>
                  mode === "direct" ? void handleStartDirect(uid) : toggleMember(uid)
                }
                className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-surface-muted"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-foreground">{u.name}</p>
                  <p className="truncate text-[11px] text-muted">
                    {u.department || u.email}
                  </p>
                </div>
                {mode === "group" && (
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                      selected
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-card"
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" />}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {mode === "group" && (
          <div className="border-t border-border p-3">
            <button
              type="button"
              disabled={creatingGroup || !groupName.trim() || selectedIds.length === 0}
              onClick={() => void handleCreateGroup()}
              className="w-full rounded-xl bg-primary py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-40"
            >
              {creatingGroup
                ? "Creating…"
                : `Create Group (${selectedIds.length} selected)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
