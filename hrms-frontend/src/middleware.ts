import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  applyAuthSessionCookies,
  clearAuthCookies,
  effectiveAccessToken,
  fetchAuthRefreshFromCookies,
  isRefreshCookieExpired,
} from "@session-auth/middlewareAuth";

type IssuedSession = {
  token: string;
  refreshToken?: string;
  refreshExpiresIn?: number;
};

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function checkHrmsAdminClaim(
  token: string,
): { ok: true } | { ok: false; errorCode: "no_portal" | "role_not_admin" } {
  const payload = decodeJwtPayload(token);
  if (!payload || payload.is_active === false || payload.active === false) {
    return { ok: false, errorCode: "no_portal" };
  }

  const portals = Array.isArray(payload.portals)
    ? payload.portals
    : Array.isArray(payload.portal_access)
    ? payload.portal_access
    : [];

  const hrmsPortal = portals.find((p: unknown) => {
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
    return String(code || "").trim().toLowerCase() === "hrms";
  }) as Record<string, unknown> | undefined;

  if (!hrmsPortal) {
    return { ok: false, errorCode: "no_portal" };
  }

  const rawDevices = hrmsPortal.allowed_devices;
  if (
    Array.isArray(rawDevices) &&
    rawDevices.length > 0 &&
    !rawDevices.some((d) => String(d || "").trim().toLowerCase() === "web")
  ) {
    return { ok: false, errorCode: "no_portal" };
  }

  const roles = Array.isArray(hrmsPortal.access_roles)
    ? hrmsPortal.access_roles
    : hrmsPortal.access_role
    ? [hrmsPortal.access_role]
    : Array.isArray(hrmsPortal.roles)
    ? hrmsPortal.roles
    : [];

  const isAdmin = roles.some((r) => String(r || "").trim().toLowerCase() === "admin");
  if (!isAdmin) {
    return { ok: false, errorCode: "role_not_admin" };
  }

  return { ok: true };
}

function authServiceBase(): string {
  return (
    process.env.AUTH_SERVICE_URL ||
    process.env.NEXT_PUBLIC_AUTH_SERVICE_URL ||
    "http://localhost:7003"
  ).replace(/\/+$/, "");
}

async function exchangeHandoff(code: string): Promise<IssuedSession | null> {
  try {
    const res = await fetch(`${authServiceBase()}/api/auth/handoff/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, portal_code: "hrms", device_type: "web" }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      token?: string;
      refreshToken?: string;
      refreshExpiresIn?: number;
      data?: { token?: string; refreshToken?: string; refreshExpiresIn?: number };
    };
    const token = data.token || data.data?.token;
    if (!token) return null;
    return {
      token,
      refreshToken: data.refreshToken || data.data?.refreshToken,
      refreshExpiresIn: data.refreshExpiresIn || data.data?.refreshExpiresIn,
    };
  } catch {
    return null;
  }
}

async function refreshSession(request: NextRequest): Promise<IssuedSession | null> {
  return fetchAuthRefreshFromCookies(authServiceBase(), request.headers.get("cookie"));
}

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (isRefreshCookieExpired(request)) {
    const response = NextResponse.redirect(new URL("/", request.url));
    clearAuthCookies(response);
    return response;
  }

  let cookieToken = effectiveAccessToken(request);
  const urlToken = searchParams.get("token")?.trim() || "";
  const handoffCode = searchParams.get("handoff")?.trim() || "";

  let exchanged: IssuedSession | null = null;
  if (handoffCode) {
    exchanged = await exchangeHandoff(handoffCode);
  }
  const exchangedToken = exchanged?.token || null;

  let refreshedSession: IssuedSession | null = null;
  if (!cookieToken && !exchangedToken && !urlToken && !isRefreshCookieExpired(request)) {
    refreshedSession = await refreshSession(request);
    if (refreshedSession) {
      cookieToken = refreshedSession.token;
    } else {
      const isProtectedRoute = pathname.startsWith("/dashboard");
      const response = isProtectedRoute
        ? NextResponse.redirect(new URL("/", request.url))
        : NextResponse.next();
      clearAuthCookies(response);
      return response;
    }
  }

  const effectiveToken = cookieToken || exchangedToken || urlToken;
  const isAuthRoute = pathname === "/" || pathname === "/login";
  const isProtectedRoute = pathname.startsWith("/dashboard");

  if (exchangedToken) {
    const claimCheck = checkHrmsAdminClaim(exchangedToken);
    if (!claimCheck.ok) {
      const response = NextResponse.redirect(new URL(`/?error=${claimCheck.errorCode}`, request.url));
      clearAuthCookies(response);
      return response;
    }
    const cleanUrl = request.nextUrl.clone();
    cleanUrl.searchParams.delete("handoff");
    cleanUrl.searchParams.delete("token");
    const response = isAuthRoute
      ? NextResponse.redirect(
          (() => {
            const u = request.nextUrl.clone();
            u.pathname = "/dashboard";
            u.search = "";
            return u;
          })(),
        )
      : NextResponse.redirect(cleanUrl);
    applyAuthSessionCookies(response, exchanged || exchangedToken);
    return response;
  }

  if (refreshedSession) {
    const claimCheck = checkHrmsAdminClaim(refreshedSession.token);
    if (!claimCheck.ok) {
      const response = NextResponse.redirect(new URL(`/?error=${claimCheck.errorCode}`, request.url));
      clearAuthCookies(response);
      return response;
    }
    const response = isAuthRoute
      ? NextResponse.redirect(
          (() => {
            const u = request.nextUrl.clone();
            u.pathname = "/dashboard";
            u.search = "";
            return u;
          })(),
        )
      : NextResponse.next();
    applyAuthSessionCookies(response, refreshedSession);
    return response;
  }

  if (isProtectedRoute && !effectiveToken) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (isProtectedRoute && effectiveToken) {
    const claimCheck = checkHrmsAdminClaim(effectiveToken);
    if (!claimCheck.ok) {
      const response = NextResponse.redirect(new URL(`/?error=${claimCheck.errorCode}`, request.url));
      clearAuthCookies(response);
      return response;
    }
  }

  if (isAuthRoute && effectiveToken && checkHrmsAdminClaim(effectiveToken).ok) {
    const u = request.nextUrl.clone();
    u.pathname = "/dashboard";
    u.search = "";
    return NextResponse.redirect(u);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/dashboard/:path*"],
};
