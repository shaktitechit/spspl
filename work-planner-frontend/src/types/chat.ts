export type ConversationType = "direct" | "group" | "context";

export interface ContextRef {
  service: string;
  entityType: string;
  entityId: string;
}

export interface ConversationLastMessage {
  messageId: string;
  senderId: string;
  preview: string;
  type: string;
  sentAt: string;
}

export interface ConversationMembership {
  role: "member" | "admin";
  unreadCount: number;
  lastReadMessageId: string | null;
  lastReadAt: string | null;
  mutedUntil: string | null;
  archived: boolean;
}

export interface ParticipantReadInfo {
  userId: string;
  lastReadMessageId: string | null;
  lastReadAt: string | null;
}

export interface UserPresence {
  status: "online" | "offline";
  lastSeenAt?: string | null;
}

export interface ChatConversation {
  _id: string;
  type: ConversationType;
  directKey?: string;
  name: string | null;
  avatarUrl: string | null;
  contextRef?: ContextRef;
  lastMessage?: ConversationLastMessage;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  membership: ConversationMembership;
  participantsRead?: ParticipantReadInfo[];
}

export interface ChatAttachment {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface ChatReaction {
  emoji: string;
  userIds: string[];
}

export type ChatMessageStatus = "sending" | "sent" | "failed";

export interface ChatMessage {
  _id: string;
  conversationId: string;
  senderId: string;
  clientMessageId: string;
  type: "text" | "image" | "video" | "audio" | "file" | "system";
  body: string;
  attachments: ChatAttachment[];
  mentions: string[];
  replyToMessageId: string | null;
  reactions?: ChatReaction[];
  deliveredAt: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Client-only optimistic status */
  _status?: ChatMessageStatus;
}

export interface ChatParticipant {
  _id: string;
  conversationId: string;
  userId: string;
  role: "member" | "admin";
  lastReadMessageId: string | null;
  lastReadAt: string | null;
  unreadCount: number;
}
