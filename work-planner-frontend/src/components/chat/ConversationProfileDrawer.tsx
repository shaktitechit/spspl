"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  User,
  Users,
  Briefcase,
  Mail,
  Building2,
  Crown,
  Shield,
  UserPlus,
  UserMinus,
  Loader2,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  useGetConversationParticipantsQuery,
  useUpdateGroupParticipantsMutation,
} from "@/store/api/chatApiSlice";
import { useGetUsersQuery } from "@/store/api/authApiSlice";
import { useChat } from "@/hooks/useChat";
import type { ChatConversation } from "@/types/chat";
import { getDirectOtherUserId } from "./ChatSidebarList";

interface ConversationProfileDrawerProps {
  open: boolean;
  onClose: () => void;
  conversation: ChatConversation | null;
  title: string;
  formatLastSeen: (lastSeenAt?: string | null) => string;
}

export function ConversationProfileDrawer({
  open,
  onClose,
  conversation,
  title,
  formatLastSeen,
}: ConversationProfileDrawerProps) {
  const { currentUserId, presenceByUser } = useChat();
  const { data: users = [] } = useGetUsersQuery(undefined, { skip: !open });

  const convId = conversation?._id || "";
  const isDirect = conversation?.type === "direct";
  const isGroup = conversation?.type === "group";

  const { data: participantsData, isLoading: loadingParticipants } =
    useGetConversationParticipantsQuery(convId, {
      skip: !open || !convId || isDirect,
    });

  const [updateParticipants, { isLoading: updating }] =
    useUpdateGroupParticipantsMutation();

  const [addingMode, setAddingMode] = useState(false);
  const [search, setSearch] = useState("");

  const usersById = useMemo(() => {
    const map: Record<string, (typeof users)[number]> = {};
    users.forEach((u) => {
      const uid = String(u._id || u.id || "");
      if (uid) map[uid] = u;
    });
    return map;
  }, [users]);

  if (!open || !conversation) return null;

  const otherUserId = isDirect
    ? getDirectOtherUserId(conversation, currentUserId)
    : null;
  const otherUser = otherUserId ? usersById[otherUserId] : undefined;
  const otherPresence = otherUserId ? presenceByUser[otherUserId] : undefined;

  const participants = participantsData?.participants || [];
  const createdBy = String(participantsData?.createdBy || conversation.createdBy || "");
  const isOwnerOrAdmin =
    currentUserId === createdBy ||
    conversation.membership?.role === "admin" ||
    participants.some((p) => p.userId === currentUserId && p.role === "admin");

  const memberIdsSet = new Set(participants.map((p) => p.userId));
  const candidateUsers = users.filter((u) => {
    const uid = String(u._id || u.id || "");
    if (!uid || memberIdsSet.has(uid)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.department || "").toLowerCase().includes(q)
    );
  });

  const handleAddMember = async (uid: string) => {
    try {
      await updateParticipants({ conversationId: convId, add: [uid] }).unwrap();
      toast.success("Member added to group");
    } catch {
      toast.error("Failed to add member");
    }
  };

  const handleRemoveMember = async (uid: string) => {
    try {
      await updateParticipants({ conversationId: convId, remove: [uid] }).unwrap();
      toast.success("Member removed from group");
    } catch {
      toast.error("Failed to remove member");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-sm flex-col border-l border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-bold text-foreground">
            {isDirect ? "Contact Profile" : isGroup ? "Group Profile" : "Work Item Chat"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Header Profile Card */}
          <div className="flex flex-col items-center rounded-2xl border border-border bg-surface-muted/50 p-5 text-center">
            <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary">
              {isDirect ? (
                <User className="h-7 w-7" />
              ) : isGroup ? (
                <Users className="h-7 w-7" />
              ) : (
                <Briefcase className="h-7 w-7" />
              )}
              {isDirect && otherPresence?.status === "online" && (
                <span className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-card bg-emerald-500" />
              )}
            </div>
            <h4 className="text-base font-bold text-foreground">{title}</h4>

            {isDirect ? (
              <p className="mt-1 text-xs text-muted">
                {otherPresence?.status === "online" ? (
                  <span className="font-semibold text-emerald-500">Online</span>
                ) : (
                  formatLastSeen(otherPresence?.lastSeenAt)
                )}
              </p>
            ) : (
              <p className="mt-1 text-xs text-muted">
                {participants.length} {participants.length === 1 ? "member" : "members"}
              </p>
            )}
          </div>

          {/* Individual User Details */}
          {isDirect && otherUser && (
            <div className="space-y-2.5 rounded-2xl border border-border bg-surface-muted/40 p-4 text-xs">
              <div className="flex items-center gap-2.5 text-foreground">
                <Mail className="h-4 w-4 shrink-0 text-muted" />
                <span className="truncate">{otherUser.email || "No email"}</span>
              </div>
              {otherUser.department && (
                <div className="flex items-center gap-2.5 text-foreground">
                  <Building2 className="h-4 w-4 shrink-0 text-muted" />
                  <span>{otherUser.department}</span>
                </div>
              )}
            </div>
          )}

          {/* Group / Context Members List */}
          {!isDirect && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold uppercase tracking-wider text-muted">
                  Members ({participants.length})
                </h5>
                {isGroup && isOwnerOrAdmin && (
                  <button
                    type="button"
                    onClick={() => setAddingMode((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/25"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {addingMode ? "Done" : "Add Member"}
                  </button>
                )}
              </div>

              {isGroup && isOwnerOrAdmin && addingMode && (
                <div className="rounded-2xl border border-border bg-surface-muted/50 p-3 space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search teammates to add…"
                      className="w-full rounded-xl border border-border bg-card py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-border/50">
                    {candidateUsers.length === 0 ? (
                      <p className="py-2 text-center text-[11px] text-muted">
                        No teammates available to add
                      </p>
                    ) : (
                      candidateUsers.map((u) => {
                        const uid = String(u._id || u.id);
                        return (
                          <button
                            key={uid}
                            type="button"
                            disabled={updating}
                            onClick={() => void handleAddMember(uid)}
                            className="flex w-full items-center justify-between py-2 text-left text-xs hover:opacity-80"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">{u.name}</p>
                              <p className="truncate text-[10px] text-muted">
                                {u.department || u.email}
                              </p>
                            </div>
                            <span className="rounded-md bg-primary px-2 py-0.5 text-[10px] font-bold text-white">
                              Add
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {loadingParticipants ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : (
                <div className="divide-y divide-border/60 rounded-2xl border border-border bg-surface-muted/30">
                  {participants.map((p) => {
                    const user = usersById[p.userId];
                    const isCreator = p.userId === createdBy;
                    const isAdmin = p.role === "admin";
                    const isOnline = presenceByUser[p.userId]?.status === "online";
                    const canRemove =
                      isGroup &&
                      isOwnerOrAdmin &&
                      !isCreator &&
                      p.userId !== currentUserId;

                    return (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                            <User className="h-4 w-4" />
                            {isOnline && (
                              <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full border border-card bg-emerald-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {user?.name || p.userId}
                              {p.userId === currentUserId && (
                                <span className="ml-1 text-[10px] text-muted">(You)</span>
                              )}
                            </p>
                            <p className="truncate text-[10px] text-muted">
                              {user?.department || user?.email || ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isCreator ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                              <Crown className="h-3 w-3" />
                              Owner
                            </span>
                          ) : isAdmin ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                              <Shield className="h-3 w-3" />
                              Admin
                            </span>
                          ) : null}

                          {canRemove && (
                            <button
                              type="button"
                              disabled={updating}
                              onClick={() => void handleRemoveMember(p.userId)}
                              className="rounded-lg p-1 text-muted hover:bg-rose-500/10 hover:text-rose-500"
                              title="Remove member"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
