"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Paperclip,
  Mic,
  Square,
  Send,
  X,
  Loader2,
  FileText,
  Eye,
  Film,
  Music,
  Image as ImageIcon,
  Smile,
} from "lucide-react";

const EMOJI_CATEGORIES: Array<{ label: string; emojis: string[] }> = [
  {
    label: "Smileys",
    emojis: ["😀", "😄", "😊", "😂", "🤣", "😉", "😍", "🤔", "😅", "😎", "🥳", "😢", "🙏"],
  },
  {
    label: "Gestures & Work",
    emojis: ["👍", "👎", "👏", "🙌", "🤝", "💪", "✅", "❌", "🔥", "⚡", "📌", "📎", "📝"],
  },
  {
    label: "Celebration",
    emojis: ["🎉", "🚀", "💯", "⭐", "🏆", "❤️", "💙", "✨"],
  },
];
import { toast } from "sonner";
import { CHAT_SERVICE_URL, withAccessToken } from "@/lib/env";
import { readSessionFromStorage } from "@/utils/authStorage";
import { compressBeforeUpload } from "@/lib/mediaCompressor";
import {
  FilePreviewModal,
  formatBytes,
  getFileExtension,
  type PreviewFileTarget,
} from "./FilePreviewModal";
import type { ChatAttachment, ChatMessage } from "@/types/chat";

interface UploadedItem {
  attachment: ChatAttachment;
  messageType: "image" | "video" | "audio" | "file";
  localPreviewUrl?: string;
}

interface ChatComposerProps {
  conversationId: string;
  onSend: (
    body: string,
    replyToMessageId?: string | null,
    attachments?: ChatAttachment[],
    type?: "text" | "image" | "video" | "audio" | "file"
  ) => Promise<void>;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  replyTo?: ChatMessage | null;
  onCancelReply?: () => void;
  droppedFiles?: File[];
  onClearDroppedFiles?: () => void;
  disabled?: boolean;
  placeholder?: string;
}

export function ChatComposer({
  conversationId,
  onSend,
  onTypingStart,
  onTypingStop,
  replyTo,
  onCancelReply,
  droppedFiles = [],
  onClearDroppedFiles,
  disabled = false,
  placeholder = "Type a message… (Enter to send, Shift+Enter for new line)",
}: ChatComposerProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [pendingAttachments, setPendingAttachments] = useState<UploadedItem[]>([]);
  const [previewTarget, setPreviewTarget] = useState<PreviewFileTarget | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const emojiMenuRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const uploadFiles = async (files: File[]) => {
    if (!files.length || !conversationId) return;
    const token = readSessionFromStorage()?.token;
    const baseChatUrl = CHAT_SERVICE_URL.replace(/\/+$/, "");

    setUploadingCount((c) => c + files.length);
    try {
      for (const rawFile of files) {
        try {
          const { file } = await compressBeforeUpload(rawFile);
          const form = new FormData();
          form.append("conversationId", conversationId);
          form.append("file", file);

          const res = await fetch(`${baseChatUrl}/api/chat/files/upload`, {
            method: "POST",
            credentials: "include",
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            body: form,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || "Upload failed");
          }
          const data: UploadedItem = await res.json();
          const localPreviewUrl = URL.createObjectURL(file);
          setPendingAttachments((prev) => [...prev, { ...data, localPreviewUrl }]);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : `Failed to upload ${rawFile.name}`);
        }
      }
    } finally {
      setUploadingCount((c) => Math.max(0, c - files.length));
    }
  };

  useEffect(() => {
    if (droppedFiles.length > 0) {
      void uploadFiles(droppedFiles);
      onClearDroppedFiles?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [droppedFiles]);

  useEffect(() => {
    if (!attachMenuOpen && !emojiMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
      if (emojiMenuRef.current && !emojiMenuRef.current.contains(e.target as Node)) {
        setEmojiMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [attachMenuOpen, emojiMenuOpen]);

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const openDevicePicker = (accept: string) => {
    setAttachMenuOpen(false);
    if (!fileInputRef.current) return;
    fileInputRef.current.accept = accept;
    fileInputRef.current.click();
  };

  const stopTyping = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      lastTypingEmitRef.current = 0;
      onTypingStop?.();
    }
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        lastTypingEmitRef.current = 0;
        onTypingStop?.();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);

    if (!val.trim()) {
      stopTyping();
      return;
    }

    const now = Date.now();
    if (!isTypingRef.current || now - lastTypingEmitRef.current > 3000) {
      isTypingRef.current = true;
      lastTypingEmitRef.current = now;
      onTypingStart?.();
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(stopTyping, 2500);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedFiles = items
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (pastedFiles.length > 0) {
      void uploadFiles(pastedFiles);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      recordChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: mimeType });
        const ext = mimeType.includes("mp4") ? "m4a" : "webm";
        const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: mimeType });
        void uploadFiles([file]);
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      toast.error("Microphone permission denied or unavailable");
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleSubmit = async () => {
    const trimmed = text.trim();
    if ((!trimmed && pendingAttachments.length === 0) || sending || disabled || uploadingCount > 0) {
      return;
    }

    setSending(true);
    stopTyping();
    const attachmentsToSend = pendingAttachments.map((p) => p.attachment);
    const primaryType =
      pendingAttachments.length > 0 ? pendingAttachments[0].messageType : "text";

    setText("");
    pendingAttachments.forEach((p) => {
      if (p.localPreviewUrl) URL.revokeObjectURL(p.localPreviewUrl);
    });
    setPendingAttachments([]);
    try {
      await onSend(trimmed, replyTo?._id || null, attachmentsToSend, primaryType);
      onCancelReply?.();
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="border-t border-border bg-card p-3">
      {replyTo && (
        <div className="mb-2 flex items-center justify-between rounded-xl border border-border bg-surface-muted px-3 py-1.5 text-xs">
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-primary">Replying to: </span>
            <span className="truncate text-muted">{replyTo.body || "Attachment"}</span>
          </div>
          {onCancelReply && (
            <button
              type="button"
              onClick={onCancelReply}
              className="ml-2 rounded p-0.5 text-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {(pendingAttachments.length > 0 || uploadingCount > 0) && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {pendingAttachments.map((item) => {
            const token = readSessionFromStorage()?.token;
            const baseChatUrl = CHAT_SERVICE_URL.replace(/\/+$/, "");
            const viewUrl =
              item.localPreviewUrl ||
              withAccessToken(
                `${baseChatUrl}/api/chat/files/${encodeURIComponent(item.attachment.fileId)}/view`,
                token
              );
            const mime = (item.attachment.mimeType || "").toLowerCase();
            const isImg = mime.startsWith("image/");
            const isVid = mime.startsWith("video/");
            const isAud = mime.startsWith("audio/");

            return (
              <div
                key={item.attachment.fileId}
                className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted p-1.5 pr-2 text-xs text-foreground"
              >
                <button
                  type="button"
                  onClick={() =>
                    setPreviewTarget({
                      name: item.attachment.name,
                      mimeType: item.attachment.mimeType,
                      size: item.attachment.size,
                      viewUrl,
                    })
                  }
                  className="flex items-center gap-2 text-left hover:opacity-85"
                  title="Preview before sending"
                >
                  {isImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={viewUrl}
                      alt={item.attachment.name}
                      className="h-10 w-10 rounded-lg object-cover border border-border"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-primary/15 text-primary">
                      {isVid ? (
                        <Film className="h-4 w-4" />
                      ) : isAud ? (
                        <Music className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                      <span className="text-[8px] font-extrabold leading-none mt-0.5">
                        {getFileExtension(item.attachment.name).slice(0, 4)}
                      </span>
                    </div>
                  )}

                  <div className="min-w-0 max-w-[150px]">
                    <p className="truncate font-semibold">{item.attachment.name}</p>
                    <p className="text-[10px] text-muted">
                      {formatBytes(item.attachment.size)} • Preview
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPreviewTarget({
                      name: item.attachment.name,
                      mimeType: item.attachment.mimeType,
                      size: item.attachment.size,
                      viewUrl,
                    })
                  }
                  className="rounded-md p-1 text-muted hover:bg-card hover:text-primary"
                  title="Preview"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (item.localPreviewUrl) URL.revokeObjectURL(item.localPreviewUrl);
                    setPendingAttachments((prev) =>
                      prev.filter((p) => p.attachment.fileId !== item.attachment.fileId)
                    );
                  }}
                  className="rounded-md p-1 text-muted hover:bg-rose-500/10 hover:text-rose-500"
                  title="Remove"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
          {uploadingCount > 0 && (
            <div className="flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted px-2.5 py-2 text-xs text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span>Compressing &amp; uploading ({uploadingCount})…</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-end gap-2">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length > 0) void uploadFiles(files);
            e.target.value = "";
          }}
        />

        <div ref={attachMenuRef} className="relative shrink-0">
          {attachMenuOpen && (
            <div className="absolute bottom-12 left-0 z-30 w-52 overflow-hidden rounded-2xl border border-border bg-card p-1.5 shadow-xl">
              <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                Choose attachment
              </p>
              <button
                type="button"
                onClick={() => openDevicePicker("image/*")}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
                  <ImageIcon className="h-3.5 w-3.5" />
                </span>
                <span>Photos &amp; Images</span>
              </button>
              <button
                type="button"
                onClick={() => openDevicePicker("video/*")}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/15 text-violet-500">
                  <Film className="h-3.5 w-3.5" />
                </span>
                <span>Videos</span>
              </button>
              <button
                type="button"
                onClick={() => openDevicePicker("audio/*")}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
                  <Music className="h-3.5 w-3.5" />
                </span>
                <span>Audio</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openDevicePicker(
                    ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.json,.zip,application/pdf"
                  )
                }
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-500">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                <span>Documents &amp; Files</span>
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={disabled}
            onClick={() => setAttachMenuOpen((prev) => !prev)}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition disabled:opacity-40 ${
              attachMenuOpen
                ? "border-primary bg-primary/15 text-primary"
                : "border-border bg-surface-muted text-muted hover:text-foreground"
            }`}
            title="Attach files, images, video, audio, or docs"
          >
            <Paperclip className="h-4 w-4" />
          </button>
        </div>

        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-rose-500 px-3 text-xs font-bold text-white animate-pulse"
            title="Stop recording"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>{recordSeconds}s</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void startRecording()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-muted text-muted transition hover:text-foreground disabled:opacity-40"
            title="Record voice note"
          >
            <Mic className="h-4 w-4" />
          </button>
        )}

        <div ref={emojiMenuRef} className="relative shrink-0">
          {emojiMenuOpen && (
            <div className="absolute bottom-12 left-0 z-30 w-72 rounded-2xl border border-border bg-card p-3 shadow-xl space-y-2.5">
              {EMOJI_CATEGORIES.map((cat) => (
                <div key={cat.label}>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                    {cat.label}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {cat.emojis.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => insertEmoji(em)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-surface-muted transition"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={disabled}
            onClick={() => setEmojiMenuOpen((prev) => !prev)}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition disabled:opacity-40 ${
              emojiMenuOpen
                ? "border-primary bg-primary/15 text-primary"
                : "border-border bg-surface-muted text-muted hover:text-foreground"
            }`}
            title="Insert emoji"
          >
            <Smile className="h-4 w-4" />
          </button>
        </div>

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={disabled}
          placeholder={placeholder}
          className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
        />

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={
            (!text.trim() && pendingAttachments.length === 0) ||
            sending ||
            disabled ||
            uploadingCount > 0
          }
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-xs transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          title="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>

      <FilePreviewModal file={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}
