import type { AuthUser, UserSession } from "@/types/hrms";
import { createRefreshAccessTokenController } from "@session-auth/createRefreshAccessToken";
import { AUTH_API } from "@session-auth/authApiPaths";
import { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_EXPIRES_COOKIE } from "@session-auth/constants";
import { isJwtExpired, jwtMaxAgeSeconds } from "@session-auth/jwt";
import { isRefreshExpired } from "@session-auth/refreshExpiry";
import { performLogout } from "@session-auth/performLogout";
import { purgeLegacyAuthStorage } from "@session-auth/purgeLegacyStorage";
import {
  isSessionTerminated,
  markSessionTerminated,
  resetSessionTerminated,
  subscribeAuthLogout,
} from "@session-auth/sessionTerminator";

const LEGACY_COOKIES = [
  "shakti_session",
  "medica_session",
  "shakti_department",
  "shakti_roles",
  "medica_opms_roles",
  "medica_department_hint",
];
const ALL_COOKIES = [ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_EXPIRES_COOKIE, ...LEGACY_COOKIES];

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? decodeURIComponent(match[2]) : null;
}

function setCookieMaxAge(name: string, value: string, maxAgeSeconds: number) {
  if (typeof document === "undefined") return;
  const maxAge = Math.max(1, Math.floor(maxAgeSeconds));
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; path=/; SameSite=Lax`;
}

function deleteCookie(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
  document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax`;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  document.cookie = `${name}=; max-age=0; path=/`;
}

function parseJwtUser(token: string): AuthUser | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const decoded = JSON.parse(jsonPayload);
    return {
      _id: decoded._id || decoded.sub || decoded.id || "user",
      name: decoded.name || decoded.email || "User",
      email: decoded.email || "",
      department: decoded.department || "",
      roles: decoded.roles || [],
      role_codes: decoded.role_codes || [],
      portals: decoded.portals || [],
    };
  } catch {
    return null;
  }
}

export const HRMS_PORTAL_CODE = "hrms";
export const HRMS_ROLES = ["admin"] as const;
export type HrmsRole = (typeof HRMS_ROLES)[number];

function normalizeRole(r: unknown): string {
  return String(r || "")
    .trim()
    .toLowerCase();
}

function findHrmsPortalEntry(
  user: AuthUser | Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!user) return null;
  const uAny = user as Record<string, unknown>;
  if (uAny.is_active === false || uAny.active === false) return null;

  const portals = Array.isArray(uAny.portals)
    ? uAny.portals
    : Array.isArray(uAny.portal_access)
    ? uAny.portal_access
    : [];

  const entry =
    (portals.find((p: unknown) => {
      if (!p || typeof p !== "object") return false;
      const pObj = p as Record<string, unknown>;
      const portalField = pObj.portal;
      const code =
        pObj.portal_code ||
        pObj.code ||
        (typeof portalField === "object" && portalField !== null
          ? (portalField as Record<string, unknown>).code ||
            (portalField as Record<string, unknown>).portal_code
          : portalField);
      return normalizeRole(code) === HRMS_PORTAL_CODE;
    }) as Record<string, unknown> | undefined) || null;
  if (!entry) return null;
  const rawDevices = entry.allowed_devices;
  if (
    Array.isArray(rawDevices) &&
    rawDevices.length > 0 &&
    !rawDevices.some((d: unknown) => String(d || "").trim().toLowerCase() === "web")
  ) {
    return null;
  }
  return entry;
}

/** Check 1: User has `hrms` portal access. */
export function hasHrmsPortal(
  user: AuthUser | Record<string, unknown> | null | undefined,
): boolean {
  return findHrmsPortalEntry(user) !== null;
}

export function getHrmsAccessRoles(
  user: AuthUser | Record<string, unknown> | null | undefined,
): string[] {
  const hrmsPortal = findHrmsPortalEntry(user);
  if (!hrmsPortal) return [];

  const roles = Array.isArray(hrmsPortal.access_roles)
    ? hrmsPortal.access_roles
    : hrmsPortal.access_role
    ? [hrmsPortal.access_role]
    : Array.isArray(hrmsPortal.roles)
    ? hrmsPortal.roles
    : [];

  return roles.map((r) => normalizeRole(r)).filter(Boolean);
}

/** Check 2: User's access role on `hrms` portal includes `admin`. */
export function isHrmsAdmin(
  user: AuthUser | Record<string, unknown> | null | undefined,
): boolean {
  if (!hasHrmsPortal(user)) return false;
  return getHrmsAccessRoles(user).includes("admin");
}

export type HrmsAuthDenialReason = "NO_HRMS_PORTAL" | "ADMIN_ROLE_REQUIRED";

export function getHrmsAuthDenialReason(
  user: AuthUser | Record<string, unknown> | null | undefined,
): HrmsAuthDenialReason | null {
  if (!hasHrmsPortal(user)) return "NO_HRMS_PORTAL";
  if (!isHrmsAdmin(user)) return "ADMIN_ROLE_REQUIRED";
  return null;
}

export function getHrmsAuthDenialMessage(
  user: AuthUser | Record<string, unknown> | null | undefined,
): string | null {
  const reason = getHrmsAuthDenialReason(user);
  if (reason === "NO_HRMS_PORTAL") {
    return "Access denied: user does not have HRMS portal access.";
  }
  if (reason === "ADMIN_ROLE_REQUIRED") {
    return "Access denied: only admin access role is allowed on HRMS portal.";
  }
  return null;
}

export function hasHrmsPortalAccess(
  user: AuthUser | Record<string, unknown> | null | undefined,
): boolean {
  return getHrmsAuthDenialReason(user) === null;
}

export function hrmsRoleLabel(
  user: AuthUser | Record<string, unknown> | null | undefined,
): string {
  if (isHrmsAdmin(user)) return "Admin";
  return "Unauthorized";
}

export function getRefreshExpiresAt(): number | null {
  if (typeof window === "undefined") return null;
  const raw = getCookie(REFRESH_EXPIRES_COOKIE);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function applySessionAfterAuth(): void {
  purgeLegacyAuthStorage();
  resetSessionTerminated();
}

export function invalidateLocalSession(redirectTo = "/"): void {
  void logoutAndRedirect(redirectTo);
}

export function logoutAndRedirect(redirectTo = "/"): Promise<void> {
  return performLogout({
    redirectTo,
    clearLocal: () => clearSessionFromStorage(),
  });
}

export { isSessionTerminated };

export function readSessionFromStorage(): UserSession | null {
  if (typeof window === "undefined") return null;
  try {
    if (isSessionTerminated()) return null;
    if (isRefreshExpired(getRefreshExpiresAt())) {
      clearSessionFromStorage();
      markSessionTerminated();
      return null;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const urlToken = urlParams.get("token");
    if (urlToken) {
      const userFromJwt = parseJwtUser(urlToken);
      if (userFromJwt && hasHrmsPortalAccess(userFromJwt)) {
        const session: UserSession = {
          token: urlToken,
          user: userFromJwt,
        };
        saveSessionToStorage(session);
        window.history.replaceState({}, document.title, window.location.pathname);
        return session;
      }
    }

    purgeLegacyAuthStorage();

    let accessToken = getCookie(ACCESS_COOKIE);
    if (accessToken && isJwtExpired(accessToken)) accessToken = null;
    const refreshExpiresAt = getRefreshExpiresAt() ?? undefined;

    if (accessToken) {
      const userFromJwt = parseJwtUser(accessToken);
      if (userFromJwt && hasHrmsPortalAccess(userFromJwt)) {
        return {
          token: accessToken,
          refreshExpiresAt,
          user: userFromJwt,
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function saveSessionToStorage(session: UserSession | null): void {
  if (typeof window === "undefined") return;
  purgeLegacyAuthStorage();
  if (!session) {
    for (const cookieName of ALL_COOKIES) {
      deleteCookie(cookieName);
    }
    return;
  }
  resetSessionTerminated();
  if (session.token) {
    const accessMax = jwtMaxAgeSeconds(session.token);
    if (accessMax > 0) {
      setCookieMaxAge(ACCESS_COOKIE, session.token, accessMax);
    }
  }
  for (const name of LEGACY_COOKIES) deleteCookie(name);
}

export function clearSessionFromStorage(): void {
  saveSessionToStorage(null);
}

export const {
  refreshAccessToken,
  refreshAccessTokenDetailed,
  ensureFreshAccessToken,
} = createRefreshAccessTokenController({
  authRefreshUrl: AUTH_API.refresh,
  cookieCredentials: true,
  getAccessToken: () => readSessionFromStorage()?.token ?? null,
  getRefreshExpiresAt: () => getRefreshExpiresAt(),
  readFallbackUser: () => readSessionFromStorage()?.user ?? null,
  saveRefreshedSession: () => {
    if (isSessionTerminated()) return;
    purgeLegacyAuthStorage();
    resetSessionTerminated();
  },
  invalidateSession: () => invalidateLocalSession("/"),
});

if (typeof window !== "undefined") {
  subscribeAuthLogout(() => {
    if (isSessionTerminated()) return;
    markSessionTerminated();
    clearSessionFromStorage();
    if (window.location.pathname !== "/") window.location.assign("/");
  });
}
