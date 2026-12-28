"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import { SOCKET_SERVICE_PATH, SOCKET_SERVICE_URL } from "@/lib/env";
import { readSessionFromStorage } from "@/utils/authStorage";
import {
  isChatSoundEnabled,
  playMessageReceivedSound,
  setChatSoundEnabled,
} from "@/lib/chatSound";
import { useAppDispatch } from "@/store/hooks";
import { chatApiSlice } from "@/store/api/chatApiSlice";
import type { ChatAttachment, ChatMessage, ChatReaction, UserPresence } from "@/types/chat";

interface SendMessageInput {
  conversationId: string;
  body: string;
  type?: "text" | "image" | "video" | "audio" | "file";
  attachments?: ChatAttachment[];
  mentions?: string[];
  replyToMessageId?: string | null;
}

interface ChatContextValue {
  socket: Socket | null;
  isConnected: boolean;
  currentUserId: string;
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  presenceByUser: Record<string, UserPresence>;
  typingByConv: Record<string, string[]>;
  soundEnabled: boolean;
  toggleSound: () => void;
  sendMessage: (input: SendMessageInput) => Promise<void>;
  editMessage: (conversationId: string, messageId: string, body: string) => Promise<void>;
  deleteMessage: (conversationId: string, messageId: string) => Promise<void>;
  reactMessage: (conversationId: string, messageId: string, emoji: string) => Promise<void>;
  markRead: (conversationId: string, lastReadMessageId?: string) => void;
  emitTypingStart: (conversationId: string) => void;
  emitTypingStop: (conversationId: string) => void;
  joinRoom: (conversationId: string) => void;
  queryPresence: (userIds: string[]) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatSocketProvider({
  token,
  userId,
  children,
}: {
  token?: string | null;
  userId?: string | null;
  children: React.ReactNode;
}) {
  const dispatch = useAppDispatch();
  const socketRef = useRef<Socket | null>(null);
  const activeConvRef = useRef<string | null>(null);
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const [isConnected, setIsConnected] = useState(false);
  const [activeConversationId, setActiveConversationIdState] = useState<string | null>(null);
  const [presenceByUser, setPresenceByUser] = useState<Record<string, UserPresence>>({});
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>({});
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isChatSoundEnabled());

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setChatSoundEnabled(next);
      return next;
    });
  }, []);

  const resolvedUserId = useMemo(() => {
    if (userId) return String(userId);
    const s = readSessionFromStorage();
    return s?.user?._id ? String(s.user._id) : "";
  }, [userId]);

  const setActiveConversationId = useCallback((id: string | null) => {
    activeConvRef.current = id;
    setActiveConversationIdState(id);
  }, []);

  useEffect(() => {
    const activeToken = token || readSessionFromStorage()?.token;
    if (!activeToken || !resolvedUserId) return;

    const socket = io(SOCKET_SERVICE_URL, {
      path: SOCKET_SERVICE_PATH,
      transports: ["websocket"],
      withCredentials: true,
      auth: { token: activeToken },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    socketRef.current = socket;

    const heartbeatInterval = setInterval(() => {
      if (socket.connected) {
        socket.emit("presence:heartbeat");
      }
    }, 25000);

    socket.on("connect", () => {
      setIsConnected(true);
      dispatch(chatApiSlice.util.invalidateTags(["ChatConversations"]));
    });

    socket.on("disconnect", () => {
      setIsConnected(false);
    });

    socket.on("message:new", ({ message }: { message: ChatMessage }) => {
      if (!message?.conversationId) return;

      // Update cached message list if loaded
      dispatch(
        chatApiSlice.util.updateQueryData(
          "getMessages",
          { conversationId: message.conversationId },
          (draft) => {
            const exists = draft.items.some(
              (m) =>
                m._id === message._id ||
                (m.clientMessageId && m.clientMessageId === message.clientMessageId)
            );
            if (exists) {
              draft.items = draft.items.map((m) =>
                m.clientMessageId === message.clientMessageId ? { ...message, _status: "sent" } : m
              );
            } else {
              draft.items.push({ ...message, _status: "sent" });
            }
          }
        )
      );

      // Update conversation list preview & unread count
      const isViewing = activeConvRef.current === message.conversationId;
      const isOwn = String(message.senderId) === resolvedUserId;
      let foundInCache = false;

      dispatch(
        chatApiSlice.util.updateQueryData("getConversations", undefined, (draft) => {
          const conv = draft.items.find((c) => c._id === message.conversationId);
          if (conv) {
            foundInCache = true;
            conv.lastMessage = {
              messageId: message._id,
              senderId: message.senderId,
              preview: message.body
                ? message.body.slice(0, 200)
                : message.attachments?.[0]?.name || "Sent an attachment",
              type: message.type,
              sentAt: message.createdAt,
            };
            conv.updatedAt = message.createdAt;
            if (!isViewing && !isOwn) {
              conv.membership.unreadCount = (conv.membership.unreadCount || 0) + 1;
            }
            draft.items.sort(
              (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
            );
          }
        })
      );

      if (!foundInCache) {
        dispatch(chatApiSlice.util.invalidateTags(["ChatConversations"]));
      }

      if (!isOwn) {
        // Clear sender's typing indicator immediately on message arrival
        const senderKey = `${message.conversationId}:${message.senderId}`;
        if (typingTimersRef.current[senderKey]) {
          clearTimeout(typingTimersRef.current[senderKey]);
          delete typingTimersRef.current[senderKey];
        }
        setTypingByConv((prev) => {
          const list = prev[message.conversationId];
          if (!list || !list.includes(String(message.senderId))) return prev;
          return {
            ...prev,
            [message.conversationId]: list.filter((id) => id !== String(message.senderId)),
          };
        });

        playMessageReceivedSound();
      }

      if (!isViewing && !isOwn) {
        toast.info("New chat message", {
          description: message.body ? message.body.slice(0, 80) : "Sent an attachment",
        });
      }
    });

    socket.on(
      "message:updated",
      ({
        messageId,
        conversationId,
        body,
        editedAt,
      }: {
        messageId: string;
        conversationId: string;
        body: string;
        editedAt: string;
      }) => {
        dispatch(
          chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
            const msg = draft.items.find((m) => m._id === messageId);
            if (msg) {
              msg.body = body;
              msg.editedAt = editedAt;
            }
          })
        );
      }
    );

    socket.on(
      "message:deleted",
      ({
        messageId,
        conversationId,
        deletedAt,
      }: {
        messageId: string;
        conversationId: string;
        deletedAt: string;
      }) => {
        dispatch(
          chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
            const msg = draft.items.find((m) => m._id === messageId);
            if (msg) {
              msg.body = "";
              msg.attachments = [];
              msg.deletedAt = deletedAt;
            }
          })
        );
      }
    );

    socket.on(
      "message:delivered",
      ({
        conversationId,
        deliveredAt,
      }: {
        conversationId: string;
        recipientId: string;
        deliveredAt: string;
      }) => {
        dispatch(
          chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
            for (const m of draft.items) {
              if (String(m.senderId) === resolvedUserId && !m.deliveredAt) {
                m.deliveredAt = deliveredAt;
              }
            }
          })
        );
      }
    );

    socket.on(
      "message:reacted",
      ({
        conversationId,
        messageId,
        reactions,
        reactorId,
        emoji,
        added,
        messageSenderId,
      }: {
        conversationId: string;
        messageId: string;
        reactions: ChatReaction[];
        reactorId?: string;
        emoji?: string;
        added?: boolean;
        messageSenderId?: string;
      }) => {
        dispatch(
          chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
            const msg = draft.items.find((m) => m._id === messageId);
            if (msg) {
              msg.reactions = reactions;
            }
          })
        );

        const isOwnReaction = reactorId && String(reactorId) === resolvedUserId;
        if (!isOwnReaction && added !== false) {
          playMessageReceivedSound();
          if (
            activeConvRef.current !== conversationId &&
            messageSenderId &&
            String(messageSenderId) === resolvedUserId
          ) {
            toast.info(`Reacted ${emoji || ""} to your message`.trim());
          }
        }
      }
    );

    socket.on(
      "read:update",
      ({
        conversationId,
        userId: readerId,
        lastReadMessageId,
        lastReadAt,
      }: {
        conversationId: string;
        userId: string;
        lastReadMessageId: string | null;
        lastReadAt: string;
      }) => {
        if (String(readerId) === resolvedUserId) return;
        dispatch(
          chatApiSlice.util.updateQueryData("getConversations", undefined, (draft) => {
            const conv = draft.items.find((c) => c._id === conversationId);
            if (!conv) return;
            if (!conv.participantsRead) conv.participantsRead = [];
            const existing = conv.participantsRead.find((p) => p.userId === readerId);
            if (existing) {
              existing.lastReadMessageId = lastReadMessageId;
              existing.lastReadAt = lastReadAt;
            } else {
              conv.participantsRead.push({
                userId: readerId,
                lastReadMessageId,
                lastReadAt,
              });
            }
          })
        );
      }
    );

    socket.on(
      "typing:update",
      ({
        conversationId,
        userId: typingUserId,
        isTyping,
      }: {
        conversationId: string;
        userId: string;
        isTyping: boolean;
      }) => {
        if (typingUserId === resolvedUserId) return;
        const timerKey = `${conversationId}:${typingUserId}`;
        if (typingTimersRef.current[timerKey]) {
          clearTimeout(typingTimersRef.current[timerKey]);
          delete typingTimersRef.current[timerKey];
        }

        setTypingByConv((prev) => {
          const current = new Set(prev[conversationId] || []);
          if (isTyping) current.add(typingUserId);
          else current.delete(typingUserId);
          return { ...prev, [conversationId]: Array.from(current) };
        });

        if (isTyping) {
          typingTimersRef.current[timerKey] = setTimeout(() => {
            setTypingByConv((prev) => ({
              ...prev,
              [conversationId]: (prev[conversationId] || []).filter((id) => id !== typingUserId),
            }));
          }, 5000);
        }
      }
    );

    socket.on(
      "presence:update",
      ({
        userId: targetId,
        status,
        lastSeenAt,
      }: {
        userId: string;
        status: "online" | "offline";
        lastSeenAt?: string | null;
      }) => {
        setPresenceByUser((prev) => ({
          ...prev,
          [targetId]: { status, lastSeenAt: lastSeenAt ?? prev[targetId]?.lastSeenAt ?? null },
        }));
      }
    );

    socket.on("conversation:created", ({ conversation }: { conversation: { _id: string } }) => {
      if (conversation?._id) {
        socket.emit("room:join", { conversationId: conversation._id });
      }
      dispatch(chatApiSlice.util.invalidateTags(["ChatConversations"]));
    });

    socket.on("conversation:removed", ({ conversationId }: { conversationId: string }) => {
      if (activeConvRef.current === conversationId) {
        setActiveConversationId(null);
      }
      dispatch(chatApiSlice.util.invalidateTags(["ChatConversations"]));
    });

    return () => {
      clearInterval(heartbeatInterval);
      Object.values(typingTimersRef.current).forEach(clearTimeout);
      typingTimersRef.current = {};
      socket.disconnect();
      socketRef.current = null;
      setIsConnected(false);
    };
  }, [token, resolvedUserId, dispatch]);

  const sendMessage = useCallback(
    async ({
      conversationId,
      body,
      type = "text",
      attachments = [],
      mentions = [],
      replyToMessageId = null,
    }: SendMessageInput) => {
      const socket = socketRef.current;
      const clientMessageId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const optimisticMsg: ChatMessage = {
        _id: `optimistic-${clientMessageId}`,
        conversationId,
        senderId: resolvedUserId,
        clientMessageId,
        type,
        body,
        attachments,
        mentions,
        replyToMessageId,
        deliveredAt: null,
        editedAt: null,
        deletedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        _status: "sending",
      };

      dispatch(
        chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
          draft.items.push(optimisticMsg);
        })
      );

      if (!socket || !socket.connected) {
        dispatch(
          chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
            const target = draft.items.find((m) => m.clientMessageId === clientMessageId);
            if (target) target._status = "failed";
          })
        );
        toast.error("Socket disconnected. Please check your connection.");
        return;
      }

      await new Promise<void>((resolve) => {
        socket.emit(
          "message:send",
          {
            conversationId,
            clientMessageId,
            type,
            body,
            attachments,
            mentions,
            replyToMessageId,
          },
          (ack: { ok: boolean; message?: ChatMessage; error?: string }) => {
            if (ack?.ok && ack.message) {
              dispatch(
                chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
                  draft.items = draft.items.map((m) =>
                    m.clientMessageId === clientMessageId
                      ? { ...ack.message!, _status: "sent" }
                      : m
                  );
                })
              );
            } else {
              dispatch(
                chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
                  const target = draft.items.find((m) => m.clientMessageId === clientMessageId);
                  if (target) target._status = "failed";
                })
              );
              toast.error(ack?.error || "Failed to send message");
            }
            resolve();
          }
        );
      });
    },
    [dispatch, resolvedUserId]
  );

  const editMessage = useCallback(
    async (conversationId: string, messageId: string, body: string) => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
      await new Promise<void>((resolve) => {
        socket.emit("message:edit", { conversationId, messageId, body }, () => resolve());
      });
    },
    []
  );

  const deleteMessage = useCallback(async (conversationId: string, messageId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      toast.error("Socket disconnected");
      return;
    }
    await new Promise<void>((resolve) => {
      socket.emit(
        "message:delete",
        { conversationId, messageId },
        (ack: { ok: boolean; error?: string }) => {
          if (ack && !ack.ok) {
            toast.error(ack.error || "Failed to delete message");
          }
          resolve();
        }
      );
    });
  }, []);

  const reactMessage = useCallback(
    async (conversationId: string, messageId: string, emoji: string) => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
      await new Promise<void>((resolve) => {
        socket.emit(
          "message:react",
          { conversationId, messageId, emoji },
          (ack: { ok: boolean; reactions?: ChatReaction[]; error?: string }) => {
            if (ack?.ok && ack.reactions) {
              dispatch(
                chatApiSlice.util.updateQueryData("getMessages", { conversationId }, (draft) => {
                  const msg = draft.items.find((m) => m._id === messageId);
                  if (msg) msg.reactions = ack.reactions;
                })
              );
            }
            resolve();
          }
        );
      });
    },
    [dispatch]
  );

  const markRead = useCallback(
    (conversationId: string, lastReadMessageId?: string) => {
      const socket = socketRef.current;
      if (socket?.connected) {
        socket.emit("message:read", { conversationId, lastReadMessageId });
      }
      dispatch(
        chatApiSlice.util.updateQueryData("getConversations", undefined, (draft) => {
          const conv = draft.items.find((c) => c._id === conversationId);
          if (conv) {
            conv.membership.unreadCount = 0;
          }
        })
      );
    },
    [dispatch]
  );

  const emitTypingStart = useCallback((conversationId: string) => {
    socketRef.current?.emit("typing:start", { conversationId });
  }, []);

  const emitTypingStop = useCallback((conversationId: string) => {
    socketRef.current?.emit("typing:stop", { conversationId });
  }, []);

  const joinRoom = useCallback((conversationId: string) => {
    socketRef.current?.emit("room:join", { conversationId });
  }, []);

  const queryPresence = useCallback((userIds: string[]) => {
    const socket = socketRef.current;
    if (!socket?.connected || userIds.length === 0) return;
    socket.emit(
      "presence:query",
      { userIds },
      (ack: { ok: boolean; statuses?: Record<string, UserPresence> }) => {
        if (ack?.ok && ack.statuses) {
          setPresenceByUser((prev) => ({ ...prev, ...ack.statuses }));
        }
      }
    );
  }, []);

  const value = useMemo<ChatContextValue>(
    () => ({
      socket: socketRef.current,
      isConnected,
      currentUserId: resolvedUserId,
      activeConversationId,
      setActiveConversationId,
      presenceByUser,
      typingByConv,
      soundEnabled,
      toggleSound,
      sendMessage,
      editMessage,
      deleteMessage,
      reactMessage,
      markRead,
      emitTypingStart,
      emitTypingStop,
      joinRoom,
      queryPresence,
    }),
    [
      isConnected,
      resolvedUserId,
      activeConversationId,
      setActiveConversationId,
      presenceByUser,
      typingByConv,
      soundEnabled,
      toggleSound,
      sendMessage,
      editMessage,
      deleteMessage,
      reactMessage,
      markRead,
      emitTypingStart,
      emitTypingStop,
      joinRoom,
      queryPresence,
    ]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChatContext() {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat must be used within a ChatSocketProvider");
  }
  return ctx;
}
