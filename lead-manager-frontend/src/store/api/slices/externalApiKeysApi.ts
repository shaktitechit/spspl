/**
 * @fileoverview RTK Query API slice for Admin-only External API Key Management & Ingestion Logs.
 * @module store/api/slices/externalApiKeysApi
 */
import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";

export type ApiKeyEnvironment = "live" | "test";
export type ApiKeyStatus = "active" | "revoked" | "expired";
export type ApiKeyScope = "leads:write" | "leads:batch_write" | "leads:read_status";
export type DedupeStrategy = "external_id" | "external_id_or_contact" | "contact_window" | "none";
export type ExternalLogStatus =
  | "CREATED"
  | "DUPLICATE"
  | "DRY_RUN"
  | "PARTIAL_BATCH"
  | "VALIDATION_FAILED"
  | "AUTH_FAILED"
  | "RATE_LIMITED"
  | "ERROR";

export interface ApiKeyRateLimitConfig {
  requests_per_minute: number;
  requests_per_hour: number;
  requests_per_day: number;
  max_batch_size: number;
}

export interface ApiKeyValidationConfig {
  strict_unknown_fields: boolean;
  require_external_id: boolean;
  dedupe_strategy: DedupeStrategy;
  dedupe_window_hours: number;
  field_mapping: Record<string, string>;
}

export interface ApiKeyUserRef {
  _id: string;
  name?: string;
  email?: string;
  department?: string;
}

export interface ApiClientKeyRecord {
  _id: string;
  name: string;
  description?: string;
  key_prefix: string;
  masked_key: string;
  environment: ApiKeyEnvironment;
  source_name: string;
  source_code: string;
  source_id?: { _id: string; name: string; code?: string } | string | null;
  company_id?: string | null;
  default_department?: string;
  default_departments?: string[];
  default_priority: "low" | "medium" | "high" | "urgent";
  default_assign_to?: ApiKeyUserRef | string | null;
  default_assign_users?: (ApiKeyUserRef | string)[];
  default_tags?: string[];
  scopes: ApiKeyScope[];
  rate_limit: ApiKeyRateLimitConfig;
  allowed_ips: string[];
  allowed_origins: string[];
  validation_config: ApiKeyValidationConfig;
  status: ApiKeyStatus;
  effective_status?: ApiKeyStatus;
  expires_at?: string | null;
  previous_key_expires_at?: string | null;
  has_active_rotation_grace?: boolean;
  last_used_at?: string | null;
  last_used_ip?: string;
  stats: {
    total_requests: number;
    total_leads_created: number;
    total_duplicates: number;
    total_errors: number;
  };
  created_by?: ApiKeyUserRef | string | null;
  updated_by?: ApiKeyUserRef | string | null;
  revoked_by?: ApiKeyUserRef | string | null;
  revoked_at?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateApiKeyPayload {
  name: string;
  description?: string;
  environment?: ApiKeyEnvironment;
  source_name: string;
  source_code?: string;
  default_department?: string;
  default_departments?: string[];
  default_priority?: "low" | "medium" | "high" | "urgent";
  default_assign_to?: string | null;
  default_assign_users?: string[];
  default_tags?: string[];
  scopes?: ApiKeyScope[];
  rate_limit?: Partial<ApiKeyRateLimitConfig>;
  allowed_ips?: string[];
  allowed_origins?: string[];
  validation_config?: Partial<ApiKeyValidationConfig>;
  expires_at?: string | null;
}

export type UpdateApiKeyPayload = Partial<Omit<CreateApiKeyPayload, "environment">> & {
  status?: ApiKeyStatus;
};

export interface CreateApiKeyResponse {
  key: ApiClientKeyRecord;
  raw_api_key: string;
}

export interface RotateApiKeyResponse {
  key: ApiClientKeyRecord;
  raw_api_key: string;
  grace_expires_at: string | null;
}

export interface ExternalLeadLogRecord {
  _id: string;
  request_id: string;
  api_key?: {
    _id: string;
    name?: string;
    source_name?: string;
    source_code?: string;
    key_prefix?: string;
    environment?: ApiKeyEnvironment;
  } | null;
  key_prefix?: string;
  source_code?: string;
  endpoint?: string;
  method?: string;
  external_id?: string;
  idempotency_key?: string;
  status: ExternalLogStatus;
  http_status: number;
  lead?: {
    _id: string;
    lead_no?: string;
    name?: string;
    company_name?: string;
    status?: string;
    department?: string;
  } | null;
  lead_no?: string;
  batch_summary?: {
    total: number;
    created: number;
    duplicate: number;
    failed: number;
  };
  validation_errors?: Array<{
    path: string;
    code: string;
    message: string;
  }>;
  ip_address?: string;
  user_agent?: string;
  sanitized_headers?: Record<string, string>;
  raw_payload?: unknown;
  duration_ms?: number;
  error_message?: string;
  createdAt: string;
}

export interface ExternalApiLogsResponse {
  logs: ExternalLeadLogRecord[];
  meta: {
    total: number;
    page: number;
    limit: number;
    total_pages: number;
  };
}

export interface ExternalApiStatsRecord {
  window_days: number;
  keys: {
    total: number;
    active: number;
    live: number;
    test: number;
    revoked: number;
  };
  lifetime: {
    total_requests: number;
    total_leads_created: number;
  };
  period: {
    total_requests: number;
    created: number;
    duplicates: number;
    dry_run: number;
    validation_failed: number;
    auth_failed: number;
    rate_limited: number;
    errors: number;
  };
  by_source: Array<{
    source_code: string;
    total: number;
    created: number;
    duplicates: number;
    failed: number;
  }>;
}

export const externalApiKeysApi = medicaApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (build) => ({
    listApiKeys: build.query<
      ApiClientKeyRecord[],
      { status?: string; environment?: string; search?: string } | void
    >({
      query: (params) => ({
        url: "/external-api/keys",
        params: params || undefined,
      }),
      transformResponse: (res: ApiEnvelope<ApiClientKeyRecord[]>) => unwrapEnvelope(res) || [],
      providesTags: (result) =>
        result
          ? [
              ...result.map((k) => ({ type: "ExternalApiKey" as const, id: k._id })),
              { type: "ExternalApiKey" as const, id: "LIST" },
            ]
          : [{ type: "ExternalApiKey" as const, id: "LIST" }],
    }),

    getApiKey: build.query<ApiClientKeyRecord, string>({
      query: (id) => `/external-api/keys/${id}`,
      transformResponse: (res: ApiEnvelope<ApiClientKeyRecord>) => unwrapEnvelope(res),
      providesTags: (_res, _err, id) => [{ type: "ExternalApiKey" as const, id }],
    }),

    createApiKey: build.mutation<CreateApiKeyResponse, CreateApiKeyPayload>({
      query: (body) => ({
        url: "/external-api/keys",
        method: "POST",
        body,
      }),
      transformResponse: (res: ApiEnvelope<CreateApiKeyResponse>) => unwrapEnvelope(res),
      invalidatesTags: [
        { type: "ExternalApiKey", id: "LIST" },
        { type: "ExternalApiKey", id: "STATS" },
        { type: "LeadMaster", id: "SOURCES" },
      ],
    }),

    updateApiKey: build.mutation<
      ApiClientKeyRecord,
      { id: string; body: UpdateApiKeyPayload }
    >({
      query: ({ id, body }) => ({
        url: `/external-api/keys/${id}`,
        method: "PATCH",
        body,
      }),
      transformResponse: (res: ApiEnvelope<ApiClientKeyRecord>) => unwrapEnvelope(res),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "ExternalApiKey", id },
        { type: "ExternalApiKey", id: "LIST" },
        { type: "ExternalApiKey", id: "STATS" },
      ],
    }),

    rotateApiKey: build.mutation<
      RotateApiKeyResponse,
      { id: string; grace_hours?: number }
    >({
      query: ({ id, grace_hours = 24 }) => ({
        url: `/external-api/keys/${id}/rotate`,
        method: "POST",
        body: { grace_hours },
      }),
      transformResponse: (res: ApiEnvelope<RotateApiKeyResponse>) => unwrapEnvelope(res),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "ExternalApiKey", id },
        { type: "ExternalApiKey", id: "LIST" },
        { type: "ExternalApiKey", id: "STATS" },
      ],
    }),

    revokeApiKey: build.mutation<ApiClientKeyRecord, string>({
      query: (id) => ({
        url: `/external-api/keys/${id}/revoke`,
        method: "POST",
      }),
      transformResponse: (res: ApiEnvelope<ApiClientKeyRecord>) => unwrapEnvelope(res),
      invalidatesTags: (_res, _err, id) => [
        { type: "ExternalApiKey", id },
        { type: "ExternalApiKey", id: "LIST" },
        { type: "ExternalApiKey", id: "STATS" },
      ],
    }),

    deleteApiKey: build.mutation<{ _id: string; deleted: boolean }, string>({
      query: (id) => ({
        url: `/external-api/keys/${id}`,
        method: "DELETE",
      }),
      transformResponse: (res: ApiEnvelope<{ _id: string; deleted: boolean }>) =>
        unwrapEnvelope(res),
      invalidatesTags: (_res, _err, id) => [
        { type: "ExternalApiKey", id },
        { type: "ExternalApiKey", id: "LIST" },
        { type: "ExternalApiKey", id: "STATS" },
      ],
    }),

    listExternalApiLogs: build.query<
      ExternalApiLogsResponse,
      {
        page?: number;
        limit?: number;
        api_key?: string;
        source_code?: string;
        status?: string;
        request_id?: string;
      } | void
    >({
      query: (params) => ({
        url: "/external-api/logs",
        params: params || undefined,
      }),
      transformResponse: (res: {
        success?: boolean;
        data?: ExternalLeadLogRecord[];
        meta?: ExternalApiLogsResponse["meta"];
      }) => ({
        logs: Array.isArray(res?.data) ? res.data : [],
        meta: res?.meta || { total: 0, page: 1, limit: 25, total_pages: 1 },
      }),
      providesTags: [{ type: "ExternalApiLog", id: "LIST" }],
    }),

    getExternalApiStats: build.query<ExternalApiStatsRecord, { days?: number } | void>({
      query: (params) => ({
        url: "/external-api/stats",
        params: params || undefined,
      }),
      transformResponse: (res: ApiEnvelope<ExternalApiStatsRecord>) => unwrapEnvelope(res),
      providesTags: [{ type: "ExternalApiKey", id: "STATS" }],
    }),
  }),
});

export const {
  useListApiKeysQuery,
  useGetApiKeyQuery,
  useCreateApiKeyMutation,
  useUpdateApiKeyMutation,
  useRotateApiKeyMutation,
  useRevokeApiKeyMutation,
  useDeleteApiKeyMutation,
  useListExternalApiLogsQuery,
  useGetExternalApiStatsQuery,
} = externalApiKeysApi;
