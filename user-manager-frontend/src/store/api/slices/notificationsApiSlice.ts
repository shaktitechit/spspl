import { baseApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";

export const notificationsApiSlice = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listNotifications: build.query<
      unknown,
      Record<string, string | undefined> | void
    >({
      query: (params) => {
        const cleaned =
          params &&
          Object.fromEntries(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== ""),
          );
        return cleaned && Object.keys(cleaned).length > 0
          ? { url: "notifications", params: cleaned }
          : { url: "notifications" };
      },
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Notifications", id: "LIST" }],
    }),
    markNotificationRead: build.mutation<unknown, string>({
      query: (id) => ({
        url: `notifications/${id}/read`,
        method: "PATCH",
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: [{ type: "Notifications", id: "LIST" }],
    }),
  }),
});

export const {
  useListNotificationsQuery,
  useLazyListNotificationsQuery,
  useMarkNotificationReadMutation,
} = notificationsApiSlice;
