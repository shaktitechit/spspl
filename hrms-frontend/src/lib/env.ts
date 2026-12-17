export const AUTH_SERVICE_URL =
  process.env.NEXT_PUBLIC_AUTH_SERVICE_URL || "";

export const HRMS_SERVICE_URL =
  process.env.NEXT_PUBLIC_HRMS_SERVICE_URL || "http://localhost:7021";

export function publicHrmsApiOrigin(): string {
  const envUrl = (process.env.NEXT_PUBLIC_HRMS_SERVICE_URL || "").trim();
  if (envUrl) return envUrl.replace(/\/+$/, "");
  return "http://localhost:7021";
}

export function publicAuthServiceOrigin(): string {
  const authEnv = (process.env.NEXT_PUBLIC_AUTH_SERVICE_URL || "").trim();
  if (authEnv) return authEnv.replace(/\/+$/, "");
  return "http://localhost:7003";
}

export function publicNotificationServiceOrigin(): string {
  return publicHrmsApiOrigin();
}

export function resolvePublicAssetUrl(path: unknown): string {
  if (!path || typeof path !== "string") return "";
  const value = path.trim();
  if (!value || value === "#" || value.toLowerCase() === "[object object]") return "";

  if (/^data:image\//i.test(value) || /^blob:/i.test(value)) return value;

  const authBase = publicAuthServiceOrigin();

  if (/^https?:\/\//i.test(value)) {
    try {
      const u = new URL(value);
      const host = u.hostname.toLowerCase();
      const isInternalHost =
        host === "auth-service" ||
        host.endsWith("-auth-service") ||
        host === "0.0.0.0";
      const inBrowser = typeof window !== "undefined";
      const browserIsRemote =
        inBrowser &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1";
      const isLocalHost = host === "localhost" || host === "127.0.0.1";

      if (isInternalHost || (browserIsRemote && isLocalHost)) {
        return `${authBase}${u.pathname}${u.search}${u.hash}`;
      }
      return value;
    } catch {
      return value;
    }
  }

  const cleanPath = value.startsWith("/") ? value : `/${value}`;
  if (cleanPath.startsWith("/uploads") || cleanPath.startsWith("/api/uploads")) {
    return `${authBase}${cleanPath}`;
  }

  if (typeof window !== "undefined") {
    return new URL(cleanPath, window.location.origin).href;
  }
  return `${authBase}${cleanPath}`;
}
