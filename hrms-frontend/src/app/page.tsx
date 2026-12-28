"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Users, Lock, Mail, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { useLoginMutation } from "@/store/api/authApiSlice";
import {
  applySessionAfterAuth,
  getHrmsAuthDenialMessage,
  hasHrmsPortalAccess,
  readSessionFromStorage,
} from "@/utils/authStorage";
import { useTheme } from "@/hooks/useTheme";
import { resolvePublicAssetUrl } from "@/lib/env";
import type { ThemeColor } from "@/types/hrms";

const THEME_PALETTE = ["violet", "indigo", "blue", "emerald", "rose", "amber"] as const;

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginMut, { isLoading: loading }] = useLoginMutation();
  const { setThemeColor, setCustomPrimary } = useTheme();
  const [companyInfo, setCompanyInfo] = useState<Record<string, unknown> | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const errCode = params.get("error");
      if (errCode === "no_portal") {
        setAuthError("Access denied: user does not have HRMS portal access.");
      } else if (errCode === "role_not_admin") {
        setAuthError("Access denied: only admin access role is allowed on HRMS portal.");
      } else if (errCode === "forbidden") {
        setAuthError("Access denied: HRMS portal access with admin role is required.");
      }
    }
    const existing = readSessionFromStorage();
    if (existing?.token && hasHrmsPortalAccess(existing.user)) {
      if (typeof window !== "undefined") {
        window.location.href = "/dashboard";
      } else {
        router.replace("/dashboard");
      }
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/company-info");
        if (!res.ok) return;
        const data = await res.json();
        const info = data?.data || data?.company;
        if (!info || cancelled) return;

        setCompanyInfo(info);

        if (info.theme_palette && THEME_PALETTE.includes(info.theme_palette)) {
          setThemeColor(info.theme_palette as ThemeColor);
        }
        if (info.primary_color) {
          setCustomPrimary(info.primary_color);
        }

        const faviconUrl = info.favicon_url || info.logo_url;
        if (faviconUrl && typeof document !== "undefined") {
          let link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");
          if (!link) {
            link = document.createElement("link");
            link.rel = "shortcut icon";
            document.getElementsByTagName("head")[0]?.appendChild(link);
          }
          link.href = resolvePublicAssetUrl(faviconUrl);
        }

        const companyName = String(
          info.trade_name ||
            info.legal_name ||
            process.env.NEXT_PUBLIC_COMPANY_NAME ||
            ""
        ).trim();
        if (typeof document !== "undefined") {
          document.title = companyName ? `HRMS - ${companyName}` : "HRMS Portal";
        }
      } catch {
        /* keep defaults */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setThemeColor, setCustomPrimary]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please enter email and password");
      return;
    }

    try {
      setAuthError(null);
      const res = await loginMut({
        email,
        password,
        portal_code: "hrms",
        device_type: "web",
      }).unwrap();
      if (!res?.token || !res?.user) {
        toast.error("Invalid login response");
        return;
      }

      const denialMsg = getHrmsAuthDenialMessage(res.user);
      if (denialMsg) {
        setAuthError(denialMsg);
        toast.error(denialMsg);
        return;
      }

      applySessionAfterAuth();
      toast.success(`Welcome back, ${res.user.name || res.user.email}`);
      window.location.href = "/dashboard";
    } catch (err: unknown) {
      const eObj = err as { data?: { message?: string }; message?: string };
      toast.error(eObj?.data?.message || eObj?.message || "Invalid credentials");
    }
  }

  const companyName = String(
    companyInfo?.trade_name ||
      companyInfo?.legal_name ||
      process.env.NEXT_PUBLIC_COMPANY_NAME ||
      "HRMS Portal"
  );
  const rawLogo =
    (typeof companyInfo?.logo_url === "string" && companyInfo.logo_url) ||
    process.env.NEXT_PUBLIC_COMPANY_LOGO_URL ||
    "";
  const logoUrl = rawLogo ? resolvePublicAssetUrl(rawLogo) : "";

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30">
            {logoUrl && !logoError ? (
              <img
                src={logoUrl}
                alt={companyName}
                className="h-full w-full object-contain p-1.5"
                onError={() => setLogoError(true)}
              />
            ) : (
              <Users className="h-7 w-7" />
            )}
          </div>
          <h1 className="text-xl font-bold text-foreground">{companyName}</h1>
          <p className="mt-1 text-xs text-muted">Sign in to access HRMS (Admin)</p>
        </div>

        {authError && (
          <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            {authError}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-lg border border-border bg-background py-2.5 pl-10 pr-3 text-sm text-foreground outline-none focus:border-primary"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted">Password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-border bg-background py-2.5 pl-10 pr-3 text-sm text-foreground outline-none focus:border-primary"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
