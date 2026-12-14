"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, MessageSquare, Trash2, X } from "lucide-react";
import { useGetMessagesQuery } from "@/store/api/chatApiSlice";
import { useChat } from "@/hooks/useChat";
import { MessageBubble } from "./MessageBubble";
import { ChatComposer } from "./ChatComposer";
import type { ChatMessage, ParticipantReadInfo } from "@/types/chat";

const DELETE_WINDOW_MS = 60 * 60 * 1000;

interface ChatThreadViewProps {
  conversationId: string;
  userNamesById?: Record<string, string>;
  participantsRead?: ParticipantReadInfo[];
}

export function ChatThreadView({
  conversationId,
  userNamesById = {},
  participantsRead = [],
}: ChatThreadViewProps) {
  const {
    currentUserId,
    typingByConv,
    setActiveConversationId,
    sendMessage,
    deleteMessage,
    reactMessage,
    markRead,
    emitTypingStart,
    emitTypingStop,
  } = useChat();

  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pendingDeleteMsg, setPendingDeleteMsg] = useState<ChatMessage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { data, isLoading } = useGetMessagesQuery(
    { conversationId },
    { skip: !conversationId }
  );

  const messages = data?.items || [];
  const typingUserIds = typingByConv[conversationId] || [];

  useEffect(() => {
    setActiveConversationId(conversationId);
    return () => {
      setActiveConversationId(null);
    };
  }, [conversationId, setActiveConversationId]);

  useEffect(() => {
    if (messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg && !lastMsg._id.startsWith("optimistic-")) {
        markRead(conversationId, lastMsg._id);
      }
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversationId, messages.length, markRead]);

  return (
    <div
      className="relative flex h-full min-h-0 flex-1 flex-col bg-background"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length > 0) setDroppedFiles(files);
      }}
    >
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center border-2 border-dashed border-primary bg-primary/10 backdrop-blur-xs">
          <p className="rounded-xl bg-card px-4 py-2 text-sm font-bold text-primary shadow-md">
            Drop files, images, video, or audio to attach
          </p>
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-muted">
            <MessageSquare className="mb-2 h-8 w-8 opacity-40" />
            <p className="text-sm font-medium">No messages yet</p>
            <p className="text-xs">Send a message below to start the conversation.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = String(msg.senderId) === currentUserId;
            const msgCreatedMs = new Date(msg.createdAt).getTime();
            const isRead =
              isOwn &&
              participantsRead.some(
                (p) => p.lastReadAt && new Date(p.lastReadAt).getTime() >= msgCreatedMs
              );
            const canDelete = isOwn && Date.now() - msgCreatedMs <= DELETE_WINDOW_MS;

            return (
              <MessageBubble
                key={msg.clientMessageId || msg._id}
                message={msg}
                isOwn={isOwn}
                currentUserId={currentUserId}
                isRead={isRead}
                canDelete={canDelete}
                senderName={!isOwn ? userNamesById[msg.senderId] || "Teammate" : undefined}
                onReply={setReplyTo}
                onDelete={(m) => setPendingDeleteMsg(m)}
                onReact={(m, emoji) => void reactMessage(conversationId, m._id, emoji)}
              />
            );
          })
        )}

        {typingUserIds.length > 0 && (
          <div className="flex items-center gap-2 px-1">
            <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-border bg-surface-muted px-3.5 py-2 text-xs text-muted">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce" />
              </span>
              <span className="font-medium">
                {typingUserIds.map((id) => userNamesById[id] || "Someone").join(", ")}{" "}
                {typingUserIds.length === 1 ? "is" : "are"} typing…
              </span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <ChatComposer
        conversationId={conversationId}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        droppedFiles={droppedFiles}
        onClearDroppedFiles={() => setDroppedFiles([])}
        onTypingStart={() => emitTypingStart(conversationId)}
        onTypingStop={() => emitTypingStop(conversationId)}
        onSend={async (body, replyToMessageId, attachments, type) => {
          await sendMessage({ conversationId, body, replyToMessageId, attachments, type });
        }}
      />

      {pendingDeleteMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground">Delete message?</h4>
                  <p className="mt-0.5 text-xs text-muted">
                    This message will be deleted for everyone. This cannot be undone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteMsg(null)}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDeleteMsg(null)}
                className="rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-foreground hover:opacity-90"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  try {
                    await deleteMessage(conversationId, pendingDeleteMsg._id);
                    setPendingDeleteMsg(null);
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
              >
                {isDeleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
