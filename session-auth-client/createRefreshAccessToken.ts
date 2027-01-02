import { isJwtExpired } from "./jwt";
import { isRefreshExpired } from "./refreshExpiry";
import {
  broadcastAuthRefreshed,
  isSessionTerminated,
  markSessionTerminated,
  resetSessionTerminated,
} from "./sessionTerminator";

export type RefreshedSessionPayload = {
  token: string;
  refreshToken: string;
  refreshExpiresAt: number;
  user: unknown;
};

export type RefreshAccessTokenResult = "ok" | "invalid" | "transient";

export type CreateRefreshAccessTokenDeps = {
  authRefreshUrl: string;
  getRefreshExpiresAt: () => number | null;
  readFallbackUser: () => unknown | null;
  saveRefreshedSession: (payload: RefreshedSessionPayload) => void;
  invalidateSession: () => void;
  /** When true, refresh uses HttpOnly cookie via credentials (no body token). */
  cookieCredentials?: boolean;
  getRefreshToken?: () => string | null;
  /** Optional reader for current access token, enabling proactive refresh and cross-tab skip. */
  getAccessToken?: () => string | null;
};

export type RefreshAccessTokenController = {
  refreshAccessToken: () => Promise<boolean>;
  refreshAccessTokenDetailed: () => Promise<RefreshAccessTokenResult>;
  ensureFreshAccessToken: (leewaySeconds?: number) => Promise<boolean>;
};

const REFRESH_LOCK_NAME = "shakti_auth_refresh_lock";
const GLOBAL_INFLIGHT_KEY = "__opms_auth_refresh_inflight__";

function getGlobalInFlightMap(): Map<string, Promise<RefreshAccessTokenResult>> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[GLOBAL_INFLIGHT_KEY] instanceof Map)) {
    g[GLOBAL_INFLIGHT_KEY] = new Map<string, Promise<RefreshAccessTokenResult>>();
  }
  return g[GLOBAL_INFLIGHT_KEY] as Map<string, Promise<RefreshAccessTokenResult>>;
}

function parseRefreshResponse(
  data: unknown,
  fallbackRefresh: string,
  fallbackUser: unknown | null,
): RefreshedSessionPayload | null {
  const root = data as {
    token?: string;
    refreshToken?: string;
    refreshExpiresIn?: number;
    user?: unknown;
    data?: {
      token?: string;
      refreshToken?: string;
      refreshExpiresIn?: number;
      user?: unknown;
    };
  };
  const token = root.token || root.data?.token;
  const refreshToken = root.refreshToken || root.data?.refreshToken || fallbackRefresh;
  const refreshExpiresIn = root.refreshExpiresIn || root.data?.refreshExpiresIn;
  const user = root.user ?? root.data?.user ?? fallbackUser;
  if (!token || !user) return null;
  const refreshExpiresAt = refreshExpiresIn
    ? Date.now() + refreshExpiresIn * 1000
    : Date.now() + 8 * 60 * 60 * 1000;
  return { token, refreshToken, refreshExpiresAt, user };
}

async function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
  ) {
    return navigator.locks.request(REFRESH_LOCK_NAME, fn);
  }
  return fn();
}

export function createRefreshAccessTokenController(
  deps: CreateRefreshAccessTokenDeps,
): RefreshAccessTokenController {
  let refreshInFlight: Promise<RefreshAccessTokenResult> | null = null;
  const useCookies = deps.cookieCredentials !== false;

  async function executeRefresh(): Promise<RefreshAccessTokenResult> {
    if (isSessionTerminated()) return "invalid";

    const refreshExpiresAt = deps.getRefreshExpiresAt();
    if (isRefreshExpired(refreshExpiresAt)) {
      markSessionTerminated();
      deps.invalidateSession();
      return "invalid";
    }

    const refreshToken = deps.getRefreshToken?.() ?? null;
    if (!useCookies && !refreshToken) {
      markSessionTerminated();
      deps.invalidateSession();
      return "invalid";
    }

    return withCrossTabLock(async () => {
      if (isSessionTerminated()) return "invalid";

      // Another tab may have refreshed while we waited on the cross-tab lock.
      const latestAccess = deps.getAccessToken?.() ?? null;
      if (latestAccess && !isJwtExpired(latestAccess, 15_000)) {
        return "ok";
      }

      try {
        const res = await fetch(deps.authRefreshUrl, {
          method: "POST",
          credentials: useCookies ? "include" : "same-origin",
          headers: { "Content-Type": "application/json" },
          body: useCookies ? "{}" : JSON.stringify({ refreshToken }),
        });

        if (res.status === 401 || res.status === 403) {
          markSessionTerminated();
          deps.invalidateSession();
          return "invalid";
        }

        if (!res.ok) {
          // 5xx / proxy errors are transient; do not force-logout the user.
          return "transient";
        }

        const data = await res.json();
        const payload = parseRefreshResponse(
          data,
          refreshToken || "",
          deps.readFallbackUser(),
        );
        if (!payload) {
          markSessionTerminated();
          deps.invalidateSession();
          return "invalid";
        }

        deps.saveRefreshedSession(payload);
        if (!isSessionTerminated()) {
          resetSessionTerminated();
        }
        broadcastAuthRefreshed(payload.token);
        return "ok";
      } catch {
        // Network blip / offline: keep session intact so next retry can recover.
        return "transient";
      }
    });
  }

  async function refreshAccessTokenDetailed(): Promise<RefreshAccessTokenResult> {
    if (isSessionTerminated()) return "invalid";
    if (refreshInFlight) return refreshInFlight;

    const globalMap = getGlobalInFlightMap();
    const existingGlobal = globalMap.get(deps.authRefreshUrl);
    if (existingGlobal) {
      refreshInFlight = existingGlobal;
      return existingGlobal;
    }

    const promise = executeRefresh().finally(() => {
      refreshInFlight = null;
      if (globalMap.get(deps.authRefreshUrl) === promise) {
        globalMap.delete(deps.authRefreshUrl);
      }
    });
    refreshInFlight = promise;
    globalMap.set(deps.authRefreshUrl, promise);

    return promise;
  }

  async function refreshAccessToken(): Promise<boolean> {
    return (await refreshAccessTokenDetailed()) === "ok";
  }

  async function ensureFreshAccessToken(leewaySeconds = 60): Promise<boolean> {
    const token = deps.getAccessToken?.() ?? null;
    if (!token) return false;
    if (!isJwtExpired(token, leewaySeconds * 1000)) {
      return true;
    }
    return refreshAccessToken();
  }

  return {
    refreshAccessToken,
    refreshAccessTokenDetailed,
    ensureFreshAccessToken,
  };
}

export function createRefreshAccessToken(
  deps: CreateRefreshAccessTokenDeps,
): () => Promise<boolean> {
  return createRefreshAccessTokenController(deps).refreshAccessToken;
}
