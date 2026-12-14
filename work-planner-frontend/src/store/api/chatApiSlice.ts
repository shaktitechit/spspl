import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { createServiceBaseQueryWithAuthProxy } from "@session-auth/createServiceBaseQueryWithAuthProxy";
import {
  invalidateLocalSession,
  readSessionFromStorage,
  refreshAccessToken,
} from "@/utils/authStorage";
import { CHAT_SERVICE_URL } from "@/lib/env";
import type {
  ChatConversation,
  ChatMessage,
  ChatParticipant,
  ConversationType,
} from "@/types/chat";

// @ts-expect-error — shared helper accepts RTK fetchBaseQuery without importing RTK in session-auth-client
const rawChatBaseQuery = createServiceBaseQueryWithAuthProxy(fetchBaseQuery, {
  baseUrl: `${CHAT_SERVICE_URL.replace(/\/+$/, "")}/api/chat`,
  credentials: "include",
  prepareHeaders(headers) {
    const session = readSessionFromStorage();
    if (session?.token) {
      headers.set("Authorization", `Bearer ${session.token}`);
    }
    return headers;
  },
}) as BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError>;

const chatBaseQueryWithAuth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  let result = await rawChatBaseQuery(args, api, extraOptions);
  if (result.error?.status === 401) {
    const ok = await refreshAccessToken();
    if (ok) {
      result = await rawChatBaseQuery(args, api, extraOptions);
    } else {
      invalidateLocalSession("/");
    }
  }
  return result;
};

export const chatApiSlice = createApi({
  reducerPath: "chatApi",
  baseQuery: chatBaseQueryWithAuth,
  tagTypes: ["ChatConversations", "ChatMessages", "ChatParticipants"],
  endpoints: (builder) => ({
    getConversations: builder.query<
      { items: ChatConversation[]; nextCursor: string | null },
      { type?: ConversationType; archived?: boolean; limit?: number; cursor?: string } | void
    >({
      query: (params) => {
        const search = new URLSearchParams();
        if (params?.type) search.set("type", params.type);
        if (params?.archived !== undefined) search.set("archived", String(params.archived));
        if (params?.limit) search.set("limit", String(params.limit));
        if (params?.cursor) search.set("cursor", params.cursor);
        const qs = search.toString();
        return `/conversations${qs ? `?${qs}` : ""}`;
      },
      providesTags: ["ChatConversations"],
    }),

    createDirectConversation: builder.mutation<
      { conversation: ChatConversation; created: boolean },
      { targetUserId: string }
    >({
      query: (body) => ({
        url: "/conversations/direct",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ChatConversations"],
    }),

    createGroupConversation: builder.mutation<
      { conversation: ChatConversation },
      { name: string; participantIds: string[] }
    >({
      query: (body) => ({
        url: "/conversations/group",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ChatConversations"],
    }),

    createContextConversation: builder.mutation<
      { conversation: ChatConversation; created: boolean },
      {
        service?: string;
        entityType: string;
        entityId: string;
        title?: string;
        participantIds?: string[];
      }
    >({
      query: ({ service = "work-planner", ...rest }) => ({
        url: "/conversations/context",
        method: "POST",
        body: { service, ...rest },
      }),
      invalidatesTags: ["ChatConversations"],
    }),

    getConversationParticipants: builder.query<
      { createdBy: string; participants: ChatParticipant[] },
      string
    >({
      query: (conversationId) =>
        `/conversations/${encodeURIComponent(conversationId)}/participants`,
      providesTags: (_result, _err, conversationId) => [
        { type: "ChatParticipants", id: conversationId },
      ],
    }),

    updateGroupParticipants: builder.mutation<
      { createdBy: string; participants: ChatParticipant[] },
      { conversationId: string; add?: string[]; remove?: string[] }
    >({
      query: ({ conversationId, add, remove }) => ({
        url: `/conversations/${encodeURIComponent(conversationId)}/participants`,
        method: "PATCH",
        body: { add, remove },
      }),
      invalidatesTags: (_result, _err, arg) => [
        "ChatConversations",
        { type: "ChatParticipants", id: arg.conversationId },
      ],
    }),

    getMessages: builder.query<
      { items: ChatMessage[]; hasMore: boolean },
      { conversationId: string; before?: string; after?: string; limit?: number }
    >({
      query: ({ conversationId, before, after, limit = 50 }) => {
        const search = new URLSearchParams();
        if (before) search.set("before", before);
        if (after) search.set("after", after);
        if (limit) search.set("limit", String(limit));
        return `/conversations/${encodeURIComponent(conversationId)}/messages?${search.toString()}`;
      },
      providesTags: (_result, _err, arg) => [
        { type: "ChatMessages", id: arg.conversationId },
      ],
    }),

    markConversationRead: builder.mutation<
      { conversationId: string; unreadCount: number; lastReadAt: string },
      { conversationId: string; lastReadMessageId?: string }
    >({
      query: ({ conversationId, lastReadMessageId }) => ({
        url: `/conversations/${encodeURIComponent(conversationId)}/read`,
        method: "POST",
        body: { lastReadMessageId },
      }),
    }),
  }),
});

export const {
  useGetConversationsQuery,
  useCreateDirectConversationMutation,
  useCreateGroupConversationMutation,
  useCreateContextConversationMutation,
  useGetConversationParticipantsQuery,
  useUpdateGroupParticipantsMutation,
  useGetMessagesQuery,
  useMarkConversationReadMutation,
} = chatApiSlice;
