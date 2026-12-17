"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { ThemeColor, UserSession } from "@/types/hrms";
import {
  getHrmsAuthDenialReason,
  logoutAndRedirect,
  readSessionFromStorage,
} from "@/utils/authStorage";
import { useTheme } from "@/hooks/useTheme";
import { Sidebar } from "@/components/shell/Sidebar";
import { Topbar } from "@/components/shell/Topbar";
import { MobileBottomNav } from "@/components/shell/MobileBottomNav";
import { resolvePublicAssetUrl } from "@/lib/env";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<UserSession | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [companyInfo, setCompanyInfo] = useState<Record<string, unknown> | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const { isDark, toggleIsDark, themeColor, setThemeColor, setCustomPrimary } = useTheme();

  const token = session?.token;

  const applyCompanyInfoTheme = useCallback(
    (info: Record<string, unknown>) => {
      if (!info) return;
      setCompanyInfo(info);

      const validColors: ThemeColor[] = ["violet", "indigo", "blue", "emerald", "rose", "amber"];
      const palette = String(info.theme_palette || "");
      if (validColors.includes(palette as ThemeColor)) {
        setThemeColor(palette as ThemeColor);
      }
      if (typeof info.primary_color === "string" && info.primary_color) {
        setCustomPrimary(info.primary_color);
      } else {
        setCustomPrimary(null);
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
    },
    [setThemeColor, setCustomPrimary],
  );

  const fetchCompanyInfo = useCallback(async () => {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const res = await fetch("/api/company-info", { headers });
      if (res.ok) {
        const data = await res.json();
        if (data?.data) {
          applyCompanyInfoTheme(data.data);
        }
      }
    } catch (e) {
      console.warn("Could not fetch company info:", e);
    }
  }, [token, applyCompanyInfoTheme]);

  useEffect(() => {
    const s = readSessionFromStorage();
    if (!s?.token) {
      router.push("/");
    } else {
      const denial = getHrmsAuthDenialReason(s.user);
      if (denial === "NO_HRMS_PORTAL") {
        void logoutAndRedirect("/?error=no_portal");
      } else if (denial === "ADMIN_ROLE_REQUIRED") {
        void logoutAndRedirect("/?error=role_not_admin");
      } else {
        setSession(s);
      }
    }
    setIsInitializing(false);
  }, [router]);

  useEffect(() => {
    if (session) {
      fetchCompanyInfo();
    }
  }, [session, fetchCompanyInfo]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const companyName = String(
      companyInfo?.trade_name ||
        companyInfo?.legal_name ||
        process.env.NEXT_PUBLIC_COMPANY_NAME ||
        ""
    ).trim();
    document.title = companyName ? `HRMS - ${companyName}` : "HRMS Portal";
  }, [pathname, companyInfo]);

  const handleLogout = () => {
    void logoutAndRedirect("/");
  };

  if (isInitializing) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-xs font-semibold text-muted">Loading HRMS Shell…</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <Sidebar
        mobileNavOpen={mobileNavOpen}
        setMobileNavOpen={setMobileNavOpen}
        desktopCollapsed={desktopCollapsed}
        setDesktopCollapsed={setDesktopCollapsed}
        companyInfo={companyInfo}
        session={session}
      />
      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          companyInfo={companyInfo}
          session={session}
          isDark={isDark}
          onToggleDark={toggleIsDark}
          themeColor={themeColor}
          onSelectThemeColor={setThemeColor}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onLogout={handleLogout}
        />
        <main className="flex-1 overflow-y-auto px-3.5 py-4 pb-28 sm:p-6 lg:p-8 space-y-6">
          {children}
        </main>
        <MobileBottomNav onOpenMobileDrawer={() => setMobileNavOpen(true)} />
      </div>
    </div>
  );
}
