"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  Info,
  MessageSquare,
  Phone,
  User,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useGetConversationsQuery } from "@/store/api/chatApiSlice";
import { useGetUsersQuery } from "@/store/api/authApiSlice";
import { useGetHelpDeskUsersQuery } from "@/store/api/helpDeskApiSlice";
import { useChat } from "@/hooks/useChat";
import { useCall } from "@/components/chat/CallProvider";
import {
  ChatSidebarList,
  getDirectOtherUserId,
  resolveConversationTitle,
} from "@/components/chat/ChatSidebarList";
import { ChatThreadView } from "@/components/chat/ChatThreadView";
import { NewChatModal } from "@/components/chat/NewChatModal";
import { ConversationProfileDrawer } from "@/components/chat/ConversationProfileDrawer";

function formatLastSeen(lastSeenAt?: string | null): string {
  if (!lastSeenAt) return "Offline";
  const date = new Date(lastSeenAt);
  if (Number.isNaN(date.getTime())) return "Offline";

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (isToday) return `Last seen today at ${time}`;
  if (isYesterday) return `Last seen yesterday at ${time}`;
  return `Last seen ${date.toLocaleDateString()} at ${time}`;
}

export default function ChatHubPage() {
  const searchParams = useSearchParams();
  const {
    isConnected,
    currentUserId,
    presenceByUser,
    typingByConv,
    queryPresence,
    soundEnabled,
    toggleSound,
  } = useChat();
  const { inCall, audioAvailable, videoAvailable, startCall } = useCall();
  const { data: convData } = useGetConversationsQuery();
  const { data: authUsers = [] } = useGetUsersQuery();
  const { data: helpDeskUsers = [] } = useGetHelpDeskUsersQuery();

  const users = useMemo(() => {
    const map = new Map<string, any>();
    [...helpDeskUsers, ...authUsers].forEach((u: any) => {
      const uid = String(u?._id || u?.id || "");
      if (uid && !map.has(uid)) map.set(uid, u);
    });
    return Array.from(map.values());
  }, [authUsers, helpDeskUsers]);

  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get("conv"));
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    const convParam = searchParams.get("conv");
    if (convParam) {
      setSelectedId(convParam);
    }
  }, [searchParams]);

  const conversations = useMemo(() => convData?.items || [], [convData?.items]);

  const userNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    users.forEach((u) => {
      const uid = String(u._id || u.id || "");
      if (uid) map[uid] = u.name || u.email || "Teammate";
    });
    return map;
  }, [users]);

  // Query presence for 1:1 DM peers
  useEffect(() => {
    const peerIds = conversations
      .map((c) => getDirectOtherUserId(c, currentUserId))
      .filter((id): id is string => Boolean(id));
    if (peerIds.length > 0 && isConnected) {
      queryPresence(peerIds);
    }
  }, [conversations, currentUserId, isConnected, queryPresence]);

  const selectedConv = useMemo(
    () => conversations.find((c) => c._id === selectedId) || null,
    [conversations, selectedId]
  );

  const selectedTitle = selectedConv
    ? resolveConversationTitle(selectedConv, currentUserId, userNamesById)
    : "";
  const selectedPeerId = selectedConv
    ? getDirectOtherUserId(selectedConv, currentUserId)
    : null;
  const selectedPeerStatus = selectedPeerId ? presenceByUser[selectedPeerId] : undefined;
  const selectedTypingIds = selectedConv ? typingByConv[selectedConv._id] || [] : [];
  const selectedTypingLabel =
    selectedTypingIds.length === 0
      ? null
      : selectedConv?.type === "direct"
        ? "typing…"
        : selectedTypingIds.length === 1
          ? `${userNamesById[selectedTypingIds[0]] || "Someone"} is typing…`
          : `${selectedTypingIds.length} people typing…`;

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[520px] overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <div className={`${selectedId ? "hidden md:flex" : "flex"} h-full w-full md:w-auto`}>
        <ChatSidebarList
          conversations={conversations}
          selectedId={selectedId}
          currentUserId={currentUserId}
          userNamesById={userNamesById}
          presenceByUser={presenceByUser}
          typingByConv={typingByConv}
          onSelect={setSelectedId}
          onNewChat={() => setNewChatOpen(true)}
        />
      </div>

      <div className={`${selectedId ? "flex" : "hidden md:flex"} flex-1 flex-col min-w-0`}>
        {selectedConv ? (
          <>
            <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-lg p-1 text-muted hover:bg-surface-muted md:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="flex items-center gap-3 min-w-0 text-left hover:opacity-85"
                  title="View profile & members"
                >
                  <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    {selectedConv.type === "group" ? (
                      <Users className="h-4 w-4" />
                    ) : selectedConv.type === "context" ? (
                      <Briefcase className="h-4 w-4" />
                    ) : (
                      <User className="h-4 w-4" />
                    )}
                    {selectedConv.type === "direct" &&
                      selectedPeerStatus?.status === "online" && (
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
                      )}
                  </div>

                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-foreground">
                      {selectedTitle}
                    </h3>
                    {selectedTypingLabel ? (
                      <p className="text-[11px] font-semibold text-primary animate-pulse">
                        {selectedTypingLabel}
                      </p>
                    ) : (
                      selectedPeerStatus && (
                        <p className="flex items-center gap-1.5 text-[11px] text-muted">
                          {selectedPeerStatus.status === "online" ? (
                            <>
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              <span className="font-medium text-emerald-500">Online</span>
                            </>
                          ) : (
                            <span>{formatLastSeen(selectedPeerStatus.lastSeenAt)}</span>
                          )}
                        </p>
                      )
                    )}
                    {selectedConv.type === "context" && selectedConv.contextRef && (
                      <p className="text-[11px] uppercase tracking-wide text-primary">
                        {selectedConv.contextRef.entityType} #{selectedConv.contextRef.entityId}
                      </p>
                    )}
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                {audioAvailable && (
                  <button
                    type="button"
                    disabled={inCall}
                    onClick={() =>
                      void startCall(
                        selectedConv._id,
                        "audio",
                        selectedTitle,
                        selectedConv.type === "direct" ? "direct" : "group"
                      )
                    }
                    className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-emerald-500 disabled:opacity-40"
                    title="Start audio call"
                  >
                    <Phone className="h-3.5 w-3.5" />
                  </button>
                )}
                {videoAvailable && (
                  <button
                    type="button"
                    disabled={inCall}
                    onClick={() =>
                      void startCall(
                        selectedConv._id,
                        "video",
                        selectedTitle,
                        selectedConv.type === "direct" ? "direct" : "group"
                      )
                    }
                    className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-primary disabled:opacity-40"
                    title="Start video call"
                  >
                    <Video className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground"
                  title="View profile & members"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleSound}
                  className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground"
                  title={soundEnabled ? "Mute message sounds" : "Enable message sounds"}
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                </button>
                {isConnected ? (
                  <>
                    <Wifi className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="hidden sm:inline">Live</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-rose-500" />
                    <span className="hidden sm:inline">Reconnecting…</span>
                  </>
                )}
              </div>
            </div>

            <ChatThreadView
              conversationId={selectedConv._id}
              userNamesById={userNamesById}
              participantsRead={selectedConv.participantsRead}
            />
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-muted">
            <MessageSquare className="mb-3 h-10 w-10 opacity-30" />
            <p className="text-sm font-semibold text-foreground">
              Select a conversation
            </p>
            <p className="mt-1 max-w-xs text-xs">
              Choose an existing thread on the left or click New to message a teammate or group.
            </p>
          </div>
        )}
      </div>

      <NewChatModal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onCreated={(id) => setSelectedId(id)}
      />

      <ConversationProfileDrawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        conversation={selectedConv}
        title={selectedTitle}
        formatLastSeen={formatLastSeen}
      />
    </div>
  );
}
