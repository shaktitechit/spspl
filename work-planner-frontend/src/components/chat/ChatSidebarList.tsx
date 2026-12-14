"use client";

import React, { useMemo, useState } from "react";
import { Plus, Search, Users, MessageSquare, Briefcase } from "lucide-react";
import type { ChatConversation, ConversationType, UserPresence } from "@/types/chat";

interface ChatSidebarListProps {
  conversations: ChatConversation[];
  selectedId: string | null;
  currentUserId: string;
  userNamesById: Record<string, string>;
  presenceByUser: Record<string, UserPresence>;
  typingByConv?: Record<string, string[]>;
  onSelect: (conversationId: string) => void;
  onNewChat: () => void;
}

const TABS: Array<{ key: "all" | ConversationType; label: string }> = [
  { key: "all", label: "All" },
  { key: "direct", label: "Direct" },
  { key: "group", label: "Groups" },
  { key: "context", label: "Work Items" },
];

export function resolveConversationTitle(
  conv: ChatConversation,
  currentUserId: string,
  userNamesById: Record<string, string>
): string {
  if (conv.type === "direct" && conv.directKey) {
    const parts = conv.directKey.split(":");
    const otherId = parts.find((id) => id !== currentUserId) || parts[0];
    return userNamesById[otherId] || "Direct Message";
  }
  return conv.name || "Untitled Conversation";
}

export function getDirectOtherUserId(conv: ChatConversation, currentUserId: string): string | null {
  if (conv.type !== "direct" || !conv.directKey) return null;
  const parts = conv.directKey.split(":");
  return parts.find((id) => id !== currentUserId) || null;
}

export function ChatSidebarList({
  conversations,
  selectedId,
  currentUserId,
  userNamesById,
  presenceByUser,
  typingByConv = {},
  onSelect,
  onNewChat,
}: ChatSidebarListProps) {
  const [activeTab, setActiveTab] = useState<"all" | ConversationType>("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (activeTab !== "all" && conv.type !== activeTab) return false;
      if (!q) return true;
      const title = resolveConversationTitle(conv, currentUserId, userNamesById).toLowerCase();
      const preview = (conv.lastMessage?.preview || "").toLowerCase();
      return title.includes(q) || preview.includes(q);
    });
  }, [conversations, activeTab, search, currentUserId, userNamesById]);

  return (
    <div className="flex h-full w-full flex-col border-r border-border bg-card md:w-80 md:min-w-[320px]">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-bold text-foreground">Messages</h2>
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </button>
      </div>

      <div className="border-b border-border p-3 space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations…"
            className="w-full rounded-xl border border-border bg-surface-muted py-2 pl-8 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                activeTab === tab.key
                  ? "bg-primary/15 text-primary"
                  : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-border/50">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted">No conversations found.</div>
        ) : (
          filtered.map((conv) => {
            const title = resolveConversationTitle(conv, currentUserId, userNamesById);
            const otherUserId = getDirectOtherUserId(conv, currentUserId);
            const isOnline = otherUserId
              ? presenceByUser[otherUserId]?.status === "online"
              : false;
            const unread = conv.membership?.unreadCount || 0;
            const isSelected = conv._id === selectedId;

            return (
              <button
                key={conv._id}
                type="button"
                onClick={() => onSelect(conv._id)}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                  isSelected ? "bg-primary/10" : "hover:bg-surface-muted/70"
                }`}
              >
                <div className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                  {conv.type === "group" ? (
                    <Users className="h-4 w-4" />
                  ) : conv.type === "context" ? (
                    <Briefcase className="h-4 w-4" />
                  ) : (
                    <MessageSquare className="h-4 w-4" />
                  )}
                  {isOnline && (
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-foreground">{title}</span>
                    {conv.lastMessage?.sentAt && (
                      <span className="shrink-0 text-[10px] text-muted">
                        {new Date(conv.lastMessage.sentAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    {(typingByConv[conv._id] || []).length > 0 ? (
                      <span className="truncate text-xs font-semibold text-primary animate-pulse">
                        {conv.type === "direct"
                          ? "typing…"
                          : `${userNamesById[typingByConv[conv._id][0]] || "Someone"} is typing…`}
                      </span>
                    ) : (
                      <span className="truncate text-xs text-muted">
                        {conv.lastMessage?.preview || "No messages yet"}
                      </span>
                    )}
                    {unread > 0 && (
                      <span className="flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
