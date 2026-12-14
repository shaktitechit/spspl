"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  Reply,
  Trash2,
  FileText,
  Download,
  Eye,
  SmilePlus,
} from "lucide-react";
import { CHAT_SERVICE_URL, withAccessToken } from "@/lib/env";
import { readSessionFromStorage } from "@/utils/authStorage";
import {
  FilePreviewModal,
  formatBytes,
  getFileExtension,
  isPdfFile,
  type PreviewFileTarget,
} from "./FilePreviewModal";
import type { ChatMessage } from "@/types/chat";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🎉"];

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  currentUserId?: string;
  isRead?: boolean;
  canDelete?: boolean;
  senderName?: string;
  onReply?: (message: ChatMessage) => void;
  onDelete?: (message: ChatMessage) => void;
  onReact?: (message: ChatMessage, emoji: string) => void;
}

export function MessageBubble({
  message,
  isOwn,
  currentUserId = "",
  isRead = false,
  canDelete = false,
  senderName,
  onReply,
  onDelete,
  onReact,
}: MessageBubbleProps) {
  const [previewTarget, setPreviewTarget] = useState<PreviewFileTarget | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const token = typeof window !== "undefined" ? readSessionFromStorage()?.token : null;
  const baseChatUrl = CHAT_SERVICE_URL.replace(/\/+$/, "");

  const timeLabel = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (message.deletedAt) {
    return (
      <div className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
        <div className="max-w-[75%] rounded-2xl border border-border/60 bg-surface-muted/50 px-3.5 py-2 text-xs italic text-muted">
          This message was deleted
        </div>
      </div>
    );
  }

  if (message.type === "system") {
    return (
      <div className="flex justify-center py-1">
        <span className="rounded-full border border-border bg-surface-muted/70 px-3 py-1 text-[11px] font-medium text-muted">
          {message.body} • {timeLabel}
        </span>
      </div>
    );
  }

  const getViewUrl = (fileId: string) =>
    withAccessToken(`${baseChatUrl}/api/chat/files/${encodeURIComponent(fileId)}/view`, token);

  const getDownloadUrl = (fileId: string) =>
    withAccessToken(`${baseChatUrl}/api/chat/files/${encodeURIComponent(fileId)}/download`, token);

  return (
    <div className={`group flex flex-col ${isOwn ? "items-end" : "items-start"}`}>
      {!isOwn && senderName && (
        <span className="mb-1 px-1 text-[11px] font-semibold text-muted">{senderName}</span>
      )}

      <div className={`flex items-end gap-1.5 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
        <div
          className={`max-w-[78vw] sm:max-w-[460px] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
            isOwn
              ? "bg-primary text-white rounded-br-sm"
              : "bg-surface-muted text-foreground border border-border rounded-bl-sm"
          }`}
        >
          {message.attachments && message.attachments.length > 0 && (
            <div className="mb-1.5 space-y-2">
              {message.attachments.map((att) => {
                const mime = (att.mimeType || "").toLowerCase();
                const viewUrl = getViewUrl(att.fileId);
                const downloadUrl = getDownloadUrl(att.fileId);
                const openPreview = () =>
                  setPreviewTarget({
                    name: att.name,
                    mimeType: att.mimeType,
                    size: att.size,
                    viewUrl,
                    downloadUrl,
                  });

                if (mime.startsWith("image/")) {
                  return (
                    <button
                      key={att.fileId}
                      type="button"
                      onClick={openPreview}
                      className="block overflow-hidden rounded-xl border border-black/10"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={viewUrl}
                        alt={att.name}
                        className="max-h-64 w-auto object-cover transition hover:opacity-95"
                      />
                    </button>
                  );
                }

                if (mime.startsWith("video/")) {
                  return (
                    <video
                      key={att.fileId}
                      controls
                      preload="metadata"
                      src={viewUrl}
                      className="max-h-72 w-full rounded-xl bg-black"
                    />
                  );
                }

                if (mime.startsWith("audio/")) {
                  return (
                    <audio
                      key={att.fileId}
                      controls
                      preload="metadata"
                      src={viewUrl}
                      className="w-64 max-w-full"
                    />
                  );
                }

                if (isPdfFile(att.name, att.mimeType)) {
                  return (
                    <div
                      key={att.fileId}
                      className="overflow-hidden rounded-xl border border-border bg-card text-foreground"
                    >
                      <iframe
                        src={viewUrl}
                        title={att.name}
                        className="h-48 w-full bg-white"
                      />
                      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-500">
                            PDF
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{att.name}</p>
                            <p className="text-[10px] text-muted">{formatBytes(att.size)}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={openPreview}
                            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-primary"
                            title="Preview full screen"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground"
                            title="Download"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={att.fileId}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                      isOwn
                        ? "border-white/20 bg-white/10 text-white"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={openPreview}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-85"
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-lg ${
                          isOwn ? "bg-white/20 text-white" : "bg-primary/15 text-primary"
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span className="text-[7px] font-extrabold leading-none mt-0.5">
                          {getFileExtension(att.name).slice(0, 4)}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{att.name}</p>
                        <p className={`text-[10px] ${isOwn ? "text-white/75" : "text-muted"}`}>
                          {formatBytes(att.size)}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={openPreview}
                      className={`rounded-lg p-1.5 ${
                        isOwn ? "hover:bg-white/20" : "hover:bg-surface-muted"
                      }`}
                      title="Preview"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`rounded-lg p-1.5 ${
                        isOwn ? "hover:bg-white/20" : "hover:bg-surface-muted"
                      }`}
                      title="Download"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          )}

          {message.body && (
            <p className="whitespace-pre-wrap break-words leading-relaxed">{message.body}</p>
          )}

          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
              isOwn ? "text-white/75" : "text-muted"
            }`}
          >
            {message.editedAt && <span>(edited)</span>}
            <span>{timeLabel}</span>
            {isOwn && (
              <>
                {message._status === "sending" && <Clock className="h-3 w-3 animate-pulse" />}
                {message._status === "failed" && (
                  <AlertCircle className="h-3 w-3 text-rose-300" />
                )}
                {(!message._status || message._status === "sent") &&
                  (isRead ? (
                    <CheckCheck className="h-3.5 w-3.5 text-sky-300" aria-label="Read" />
                  ) : message.deliveredAt ? (
                    <CheckCheck className="h-3.5 w-3.5 text-white/80" aria-label="Received" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-white/75" aria-label="Sent" />
                  ))}
              </>
            )}
          </div>
        </div>

        {/* Quick hover actions */}
        <div className="relative flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          {onReact && !message._id.startsWith("optimistic-") && (
            <div className="relative">
              {pickerOpen && (
                <div
                  className={`absolute bottom-8 z-30 flex items-center gap-1 rounded-full border border-border bg-card px-2 py-1 shadow-xl ${
                    isOwn ? "right-0" : "left-0"
                  }`}
                >
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setPickerOpen(false);
                        onReact(message, emoji);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-base transition hover:scale-125 hover:bg-surface-muted"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setPickerOpen((prev) => !prev)}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground"
                title="React"
              >
                <SmilePlus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {onReply && (
            <button
              type="button"
              onClick={() => onReply(message)}
              className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground"
              title="Reply"
            >
              <Reply className="h-3.5 w-3.5" />
            </button>
          )}
          {isOwn && canDelete && onDelete && !message._id.startsWith("optimistic-") && (
            <button
              type="button"
              onClick={() => onDelete(message)}
              className="rounded-lg p-1 text-muted hover:bg-rose-500/10 hover:text-rose-500"
              title="Delete message"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {message.reactions && message.reactions.length > 0 && (
        <div className={`mt-1 flex flex-wrap gap-1 ${isOwn ? "justify-end" : "justify-start"}`}>
          {message.reactions.map((r) => {
            const reactedByMe = currentUserId ? r.userIds.includes(currentUserId) : false;
            return (
              <button
                key={r.emoji}
                type="button"
                onClick={() => onReact?.(message, r.emoji)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                  reactedByMe
                    ? "border-primary/50 bg-primary/15 text-primary font-semibold"
                    : "border-border bg-card text-foreground hover:bg-surface-muted"
                }`}
              >
                <span>{r.emoji}</span>
                <span className="text-[10px]">{r.userIds.length}</span>
              </button>
            );
          })}
        </div>
      )}

      <FilePreviewModal file={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}
