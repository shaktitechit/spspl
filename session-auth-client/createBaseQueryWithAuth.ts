import type { RefreshAccessTokenResult } from "./createRefreshAccessToken";

type BaseQueryResultLike = {
  error?: { status?: unknown };
};

type BaseQueryLike<Args = unknown, Result = BaseQueryResultLike> = (
  args: Args,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  api: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extraOptions: any,
) => Result | PromiseLike<Result>;

type AsyncBaseQueryLike<Args = unknown, Result = BaseQueryResultLike> = (
  args: Args,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  api: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extraOptions: any,
) => Promise<Result>;

export type CreateBaseQueryWithAuthOptions<Args = unknown, Result extends BaseQueryResultLike = BaseQueryResultLike> = {
  rawBaseQuery: BaseQueryLike<Args, Result>;
  refreshAccessTokenDetailed: () => Promise<RefreshAccessTokenResult>;
  ensureFreshAccessToken?: (leewaySeconds?: number) => Promise<boolean>;
  invalidateSession: (api: unknown) => void;
  getUrl?: (args: Args) => string;
  skipRefresh?: (url: string) => boolean;
  onBeforeRequest?: (args: Args, api: unknown) => void;
  leewaySeconds?: number;
};

function defaultGetUrl(args: unknown): string {
  if (typeof args === "string") return args;
  if (args && typeof args === "object" && "url" in args) {
    return String((args as { url: unknown }).url ?? "");
  }
  return "";
}

function defaultSkipRefresh(url: string): boolean {
  return url.includes("auth/login") || url.includes("auth/refresh");
}

export function createBaseQueryWithAuth<
  Args = unknown,
  Result extends BaseQueryResultLike = BaseQueryResultLike,
>(options: CreateBaseQueryWithAuthOptions<Args, Result>): AsyncBaseQueryLike<Args, Result> {
  const getUrl = options.getUrl ?? defaultGetUrl;
  const skipRefresh = options.skipRefresh ?? defaultSkipRefresh;
  const leewaySeconds = options.leewaySeconds ?? 60;

  return async (args, api, extraOptions) => {
    options.onBeforeRequest?.(args, api);
    const url = getUrl(args);

    if (!skipRefresh(url) && options.ensureFreshAccessToken) {
      await options.ensureFreshAccessToken(leewaySeconds);
    }

    let result = await options.rawBaseQuery(args, api, extraOptions);

    if (result.error?.status === 401 && !skipRefresh(url)) {
      const refreshResult = await options.refreshAccessTokenDetailed();
      if (refreshResult === "ok") {
        result = await options.rawBaseQuery(args, api, extraOptions);
      } else if (refreshResult === "invalid") {
        options.invalidateSession(api);
      }
      // On "transient", return the error without logging the user out.
    }

    return result;
  };
}
