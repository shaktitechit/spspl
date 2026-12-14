"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Loader2, MessageSquare, X } from "lucide-react";
import { useCreateContextConversationMutation } from "@/store/api/chatApiSlice";
import { useGetUsersQuery } from "@/store/api/authApiSlice";
import { useChat } from "@/hooks/useChat";
import { ChatThreadView } from "./ChatThreadView";

interface EntityChatDrawerProps {
  open: boolean;
  onClose: () => void;
  entityType: "plan" | "task" | "project";
  entityId: string;
  title: string;
  participantIds?: string[];
}

export function EntityChatDrawer({
  open,
  onClose,
  entityType,
  entityId,
  title,
  participantIds = [],
}: EntityChatDrawerProps) {
  const { joinRoom } = useChat();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [createContext, { isLoading }] = useCreateContextConversationMutation();
  const { data: users = [] } = useGetUsersQuery(undefined, { skip: !open });

  const userNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    users.forEach((u) => {
      const uid = String(u._id || u.id || "");
      if (uid) map[uid] = u.name || u.email || "Teammate";
    });
    return map;
  }, [users]);

  useEffect(() => {
    if (!open || !entityId) return;
    let active = true;
    createContext({
      service: "work-planner",
      entityType,
      entityId,
      title,
      participantIds,
    })
      .unwrap()
      .then((res) => {
        if (!active) return;
        setConversationId(res.conversation._id);
        joinRoom(res.conversation._id);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [open, entityType, entityId, title, createContext, joinRoom, participantIds]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">{title}</p>
              <p className="text-[11px] uppercase tracking-wide text-muted">
                {entityType} Discussion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0">
          {isLoading || !conversationId ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : (
            <ChatThreadView
              conversationId={conversationId}
              userNamesById={userNamesById}
            />
          )}
        </div>
      </div>
    </div>
  );
}
