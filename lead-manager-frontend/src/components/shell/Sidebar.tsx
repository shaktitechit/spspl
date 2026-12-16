"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  LayoutList,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  FolderArchive,
  KeyRound,
  LayoutGrid,
  Network,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
  Sparkles,
  ShoppingBag,
  Receipt,
  Building2,
  Package,
  MapPin,
  Layers,
  Tag,
  Ruler,
} from "lucide-react";

interface NavSubItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  show: boolean;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  badge?: string;
  show: boolean;
  children?: NavSubItem[];
}

interface NavCategory {
  title: string;
  items: NavItem[];
}

export function Sidebar({
  mobileNavOpen,
  setMobileNavOpen,
  desktopCollapsed,
  setDesktopCollapsed,
  companyInfo,
}: {
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  desktopCollapsed: boolean;
  setDesktopCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  companyInfo?: any;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeView = searchParams?.get("view") || "";
  const { isAdmin, isManager, isCoordinator, isExecutive, roleLabel } = useLeadManagerRole();

  const companyLogoUrl = companyInfo?.logo_url || process.env.NEXT_PUBLIC_COMPANY_LOGO_URL || "";
  const companyTitle = companyInfo?.trade_name || companyInfo?.legal_name || process.env.NEXT_PUBLIC_COMPANY_NAME || "SPSPL";

  // Active route helpers
  const isDashboardActive = pathname === "/dashboard";
  const isIndiaMartActive =
    pathname === "/dashboard/leads/indiamart" ||
    pathname.startsWith("/dashboard/leads/indiamart");
  const isLeadsActive =
    (pathname === "/dashboard/leads" ||
      (pathname.startsWith("/dashboard/leads") &&
        !pathname.includes("indiamart") &&
        !pathname.includes("follow-ups") &&
        !pathname.includes("reports")));
  const isFollowUpsActive =
    pathname.startsWith("/dashboard/leads/follow-ups") &&
    !pathname.includes("follow-ups-management");
  const isFollowUpsManagementActive =
    pathname.startsWith("/dashboard/leads/follow-ups-management") ||
    pathname.startsWith("/dashboard/follow-ups-management");
  const isReportsActive = pathname.startsWith("/dashboard/leads/reports");
  const isQuotationExpiryManageActive =
    pathname.startsWith("/dashboard/quotations/quotation-management/expiry") ||
    pathname.startsWith("/dashboard/quotation-management/expiry");
  const isQuotationApprovalsManageActive =
    pathname.startsWith("/dashboard/quotations/quotation-management/approvals") ||
    pathname.startsWith("/dashboard/quotation-management/approvals");
  const isQuotationManagementActive =
    isQuotationExpiryManageActive ||
    isQuotationApprovalsManageActive ||
    pathname === "/dashboard/quotations/quotation-management" ||
    pathname === "/dashboard/quotation-management";
  const isQuotationsActive =
    pathname.startsWith("/dashboard/quotations") &&
    !pathname.includes("terms") &&
    !pathname.includes("catalogs") &&
    !pathname.includes("reports") &&
    !pathname.includes("quotation-management");
  const isQuotationReportsActive = pathname.startsWith("/dashboard/quotations/reports");
  const isTermsActive = pathname.startsWith("/dashboard/quotations/terms");
  const isCatalogsActive = pathname.startsWith("/dashboard/quotations/catalogs");
  const isSalesActive =
    pathname === "/dashboard/sales" ||
    (pathname.startsWith("/dashboard/sales") &&
      !pathname.includes("/pending") &&
      !pathname.includes("/reports"));
  const isSalesPendingActive = pathname.startsWith("/dashboard/sales/pending");
  const isSalesReportsActive = pathname.startsWith("/dashboard/sales/reports");
  const isTeamManagerActive = pathname.startsWith("/dashboard/team-manager");
  const isApiKeysActive = pathname.startsWith("/dashboard/api-keys");
  const isPartiesActive = pathname.startsWith("/dashboard/parties");
  const isProductsActive = pathname.startsWith("/dashboard/products");
  const partySub = pathname.startsWith("/dashboard/parties/")
    ? pathname.slice("/dashboard/parties/".length).split("/")[0]
    : "";
  const partyView =
    activeView ||
    (["zones", "categories", "countries", "states", "districts", "cities"].includes(partySub)
      ? partySub
      : "");
  const productSub = pathname.startsWith("/dashboard/products/")
    ? pathname.slice("/dashboard/products/".length).split("/")[0]
    : "";
  const productView =
    activeView ||
    (["groups", "categories", "brands", "manufacturers", "units"].includes(productSub) ? productSub : "");

  const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>({
    "Quotation Management": isQuotationManagementActive,
    "Party Master": isPartiesActive,
    "Product Master": isProductsActive,
  });

  useEffect(() => {
    if (isQuotationManagementActive) {
      setOpenDropdowns((prev) =>
        prev["Quotation Management"] ? prev : { ...prev, "Quotation Management": true }
      );
    }
  }, [isQuotationManagementActive]);

  useEffect(() => {
    if (isPartiesActive) {
      setOpenDropdowns((prev) =>
        prev["Party Master"] ? prev : { ...prev, "Party Master": true }
      );
    }
  }, [isPartiesActive]);

  useEffect(() => {
    if (isProductsActive) {
      setOpenDropdowns((prev) =>
        prev["Product Master"] ? prev : { ...prev, "Product Master": true }
      );
    }
  }, [isProductsActive]);

  const toggleDropdown = (label: string) => {
    setOpenDropdowns((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const showLeadReports = isAdmin || isManager || isCoordinator || isExecutive;
  const leadReportsLabel = isAdmin
    ? "Organization Report"
    : isManager || isCoordinator
    ? "Team Reports"
    : "My Reports";
  const canAccessQuotes = isAdmin || isManager || isCoordinator || isExecutive;
  const canAccessCommercialMasters = isAdmin || isManager || isCoordinator;
  const canAccessMasters = isAdmin || isManager;

  // Grouped Navigation Structure
  const categories: NavCategory[] = [
    {
      title: "Workspace",
      items: [
        {
          label: "Dashboard",
          href: "/dashboard",
          icon: LayoutGrid,
          isActive: isDashboardActive,
          show: true,
        },
      ],
    },
    {
      title: "Pipeline",
      items: [
        {
          label: "Leads",
          href: "/dashboard/leads",
          icon: Users,
          isActive: isLeadsActive,
          show: true,
        },
        {
          label: "IndiaMART",
          href: "/dashboard/leads/indiamart",
          icon: ShoppingBag,
          isActive: isIndiaMartActive,
          show: true,
        },
        {
          label: "Follow-Ups",
          href: "/dashboard/leads/follow-ups",
          icon: CalendarDays,
          isActive: isFollowUpsActive,
          show: true,
        },
        {
          label: "Follow-Up Management",
          href: "/dashboard/leads/follow-ups-management",
          icon: LayoutList,
          isActive: isFollowUpsManagementActive,
          show: true,
        },
        {
          label: leadReportsLabel,
          href: "/dashboard/leads/reports",
          icon: BarChart3,
          isActive: isReportsActive,
          show: showLeadReports,
        },
      ],
    },
    {
      title: "Commercial",
      items: [
        {
          label: "Quotations",
          href: "/dashboard/quotations",
          icon: FileText,
          isActive: isQuotationsActive,
          show: canAccessQuotes,
        },
        {
          label: "Quotation Management",
          href: "/dashboard/quotations/quotation-management/expiry",
          icon: ClipboardList,
          isActive: isQuotationManagementActive,
          show: canAccessQuotes,
          children: [
            {
              label: "Expiry Management",
              href: "/dashboard/quotations/quotation-management/expiry",
              icon: Clock,
              isActive: isQuotationExpiryManageActive,
              show: canAccessQuotes,
            },
            {
              label: "Approvals Management",
              href: "/dashboard/quotations/quotation-management/approvals",
              icon: ShieldCheck,
              isActive: isQuotationApprovalsManageActive,
              show: canAccessQuotes,
            },
          ],
        },
        {
          label: "Quote Reports",
          href: "/dashboard/quotations/reports",
          icon: TrendingUp,
          isActive: isQuotationReportsActive,
          show: canAccessQuotes,
        },
        {
          label: "Terms & Conditions",
          href: "/dashboard/quotations/terms",
          icon: BookOpen,
          isActive: isTermsActive,
          show: canAccessCommercialMasters,
        },
        {
          label: "Catalogues",
          href: "/dashboard/quotations/catalogs",
          icon: FolderArchive,
          isActive: isCatalogsActive,
          show: canAccessCommercialMasters || canAccessQuotes,
        },
      ],
    },
    {
      title: "Sales",
      items: [
        {
          label: "Sales Orders",
          href: "/dashboard/sales",
          icon: Receipt,
          isActive: isSalesActive,
          show: canAccessQuotes,
        },
        {
          label: "Ready for Sales",
          href: "/dashboard/sales/pending",
          icon: CheckSquare,
          isActive: isSalesPendingActive,
          show: canAccessQuotes,
        },
        {
          label: "Sales Reports",
          href: "/dashboard/sales/reports",
          icon: TrendingUp,
          isActive: isSalesReportsActive,
          show: canAccessQuotes,
        },
      ],
    },
    {
      title: "Masters",
      items: [
        {
          label: "Party Master",
          href: "/dashboard/parties",
          icon: Building2,
          isActive: isPartiesActive,
          show: canAccessMasters,
          children: [
            {
              label: "All Parties",
              href: "/dashboard/parties",
              icon: Building2,
              isActive: isPartiesActive && !partyView,
              show: canAccessMasters,
            },
            {
              label: "Zones",
              href: "/dashboard/parties?view=zones",
              icon: MapPin,
              isActive: isPartiesActive && partyView === "zones",
              show: canAccessMasters,
            },
            {
              label: "Categories",
              href: "/dashboard/parties?view=categories",
              icon: Tag,
              isActive: isPartiesActive && partyView === "categories",
              show: canAccessMasters,
            },
            {
              label: "Countries",
              href: "/dashboard/parties?view=countries",
              icon: MapPin,
              isActive: isPartiesActive && partyView === "countries",
              show: canAccessMasters,
            },
            {
              label: "States",
              href: "/dashboard/parties?view=states",
              icon: MapPin,
              isActive: isPartiesActive && partyView === "states",
              show: canAccessMasters,
            },
            {
              label: "Districts",
              href: "/dashboard/parties?view=districts",
              icon: MapPin,
              isActive: isPartiesActive && partyView === "districts",
              show: canAccessMasters,
            },
            {
              label: "Cities",
              href: "/dashboard/parties?view=cities",
              icon: MapPin,
              isActive: isPartiesActive && partyView === "cities",
              show: canAccessMasters,
            },
          ],
        },
        {
          label: "Product Master",
          href: "/dashboard/products",
          icon: Package,
          isActive: isProductsActive,
          show: canAccessMasters,
          children: [
            {
              label: "All Products",
              href: "/dashboard/products",
              icon: Package,
              isActive: isProductsActive && !productView,
              show: canAccessMasters,
            },
            {
              label: "Groups",
              href: "/dashboard/products?view=groups",
              icon: Layers,
              isActive: isProductsActive && productView === "groups",
              show: canAccessMasters,
            },
            {
              label: "Categories",
              href: "/dashboard/products?view=categories",
              icon: Tag,
              isActive: isProductsActive && productView === "categories",
              show: canAccessMasters,
            },
            {
              label: "Brands",
              href: "/dashboard/products?view=brands",
              icon: Tag,
              isActive: isProductsActive && productView === "brands",
              show: canAccessMasters,
            },
            {
              label: "Manufacturers",
              href: "/dashboard/products?view=manufacturers",
              icon: Building2,
              isActive: isProductsActive && productView === "manufacturers",
              show: canAccessMasters,
            },
            {
              label: "Units",
              href: "/dashboard/products?view=units",
              icon: Ruler,
              isActive: isProductsActive && productView === "units",
              show: canAccessMasters,
            },
          ],
        },
      ],
    },
    {
      title: "Organization",
      items: [
        {
          label: "Team Manager",
          href: "/dashboard/team-manager",
          icon: Network,
          isActive: isTeamManagerActive,
          show: canAccessCommercialMasters,
        },
        {
          label: "API Key Management",
          href: "/dashboard/api-keys",
          icon: KeyRound,
          isActive: isApiKeysActive,
          show: isAdmin,
        },
      ],
    },
  ];

  const lgWidth = desktopCollapsed ? "lg:w-[68px] lg:min-w-[68px]" : "lg:w-60 lg:min-w-60";

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      <div
        aria-hidden={!mobileNavOpen}
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          mobileNavOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setMobileNavOpen(false)}
      />

      {/* Main Sidebar Shell */}
      <aside
        id="app-sidebar"
        className={`fixed left-0 top-0 z-40 flex h-screen max-h-screen min-h-0 w-[min(16rem,85vw)] flex-col ${
          desktopCollapsed ? "overflow-hidden lg:overflow-visible" : "overflow-hidden"
        } border-r border-border bg-card shadow-2xl transition-[width,min-width,transform] duration-300 ease-in-out lg:relative lg:z-0 lg:h-full lg:min-h-0 lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:shadow-none ${lgWidth} ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Company Header */}
        <div className="relative flex h-14 shrink-0 items-center justify-between border-b border-border/80 px-3.5">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 min-w-0"
            onClick={() => setMobileNavOpen(false)}
          >
            {companyLogoUrl ? (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-muted p-0.5 shadow-2xs">
                <img
                  src={companyLogoUrl}
                  alt={companyTitle}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-primary-hover text-white shadow-2xs">
                <CheckSquare className="h-5 w-5" />
              </div>
            )}

            {!desktopCollapsed && (
              <div className="flex flex-col min-w-0 leading-tight">
                <span className="text-xs font-black tracking-tight text-foreground uppercase truncate">
                  {companyTitle}
                </span>
                <span className="text-[10px] font-bold text-primary tracking-wider uppercase truncate mt-0.5">
                  Lead Manager
                </span>
              </div>
            )}
          </Link>

          {/* Mobile Close Button */}
          <button
            type="button"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted lg:hidden transition cursor-pointer"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Categories & Items */}
        <div
          className={`flex-1 px-2.5 py-3 space-y-4 scrollbar-none ${
            desktopCollapsed ? "overflow-y-auto lg:overflow-visible" : "overflow-y-auto"
          }`}
        >
          {categories.map((cat, catIdx) => {
            const visibleItems = cat.items.filter((item) => item.show);
            if (visibleItems.length === 0) return null;

            return (
              <div key={cat.title} className="space-y-1">
                {/* Category Header (hidden when collapsed on desktop) */}
                {!desktopCollapsed && (
                  <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-muted/70">
                    <span>{cat.title}</span>
                    {catIdx === 0 && (
                      <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold text-primary uppercase">
                        {roleLabel}
                      </span>
                    )}
                  </div>
                )}

                {/* Nav Links */}
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const visibleChildren = (item.children || []).filter((c) => c.show);
                    const hasChildren = visibleChildren.length > 0;
                    const isOpen = Boolean(openDropdowns[item.label]);

                    if (hasChildren) {
                      return (
                        <div key={item.label} className="relative group">
                          <button
                            type="button"
                            onClick={() => toggleDropdown(item.label)}
                            aria-expanded={isOpen}
                            className={`relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                              desktopCollapsed ? "justify-center" : "justify-start"
                            } ${
                              item.isActive
                                ? "bg-primary/10 text-primary font-bold shadow-2xs border border-primary/20"
                                : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
                            }`}
                          >
                            <Icon
                              className={`h-4 w-4 shrink-0 transition-transform group-hover:scale-105 ${
                                item.isActive ? "text-primary" : "text-muted"
                              }`}
                            />

                            {!desktopCollapsed && (
                              <>
                                <span className="truncate flex-1 text-left">{item.label}</span>
                                <ChevronDown
                                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                                    isOpen ? "rotate-180" : ""
                                  } ${item.isActive ? "text-primary" : "text-muted"}`}
                                />
                              </>
                            )}
                          </button>

                          {/* Expanded Sub-Items */}
                          {!desktopCollapsed && isOpen && (
                            <div className="mt-1 ml-3.5 space-y-0.5 border-l border-border/80 pl-2.5">
                              {visibleChildren.map((child) => {
                                const ChildIcon = child.icon;
                                return (
                                  <Link
                                    key={child.href}
                                    href={child.href}
                                    onClick={() => setMobileNavOpen(false)}
                                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                                      child.isActive
                                        ? "bg-primary/10 text-primary font-bold border border-primary/20"
                                        : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
                                    }`}
                                  >
                                    <ChildIcon
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        child.isActive ? "text-primary" : "text-muted"
                                      }`}
                                    />
                                    <span className="truncate">{child.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}

                          {/* Collapsed Interactive Flyout on Desktop */}
                          {desktopCollapsed && (
                            <div className="invisible absolute left-full top-0 z-50 ml-1 hidden min-w-[200px] rounded-xl border border-border bg-card p-1.5 shadow-xl opacity-0 transition-all group-hover:visible group-hover:opacity-100 lg:block">
                              <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-muted/80">
                                {item.label}
                              </div>
                              <div className="space-y-0.5">
                                {visibleChildren.map((child) => {
                                  const ChildIcon = child.icon;
                                  return (
                                    <Link
                                      key={child.href}
                                      href={child.href}
                                      onClick={() => setMobileNavOpen(false)}
                                      className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                                        child.isActive
                                          ? "bg-primary/10 text-primary font-bold"
                                          : "text-muted hover:bg-surface-muted hover:text-foreground"
                                      }`}
                                    >
                                      <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                                      <span className="truncate">{child.label}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={item.href} className="relative group">
                        <Link
                          href={item.href}
                          onClick={() => setMobileNavOpen(false)}
                          className={`relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-xs font-semibold transition-all ${
                            desktopCollapsed ? "justify-center" : "justify-start"
                          } ${
                            item.isActive
                              ? "bg-primary/10 text-primary font-bold shadow-2xs border border-primary/20"
                              : "text-muted hover:bg-surface-muted hover:text-foreground border border-transparent"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 transition-transform group-hover:scale-105 ${
                              item.isActive ? "text-primary" : "text-muted"
                            }`}
                          />

                          {!desktopCollapsed && (
                            <span className="truncate">{item.label}</span>
                          )}

                          {item.badge && !desktopCollapsed && (
                            <span className="ml-auto rounded-full bg-primary/20 px-1.5 py-0.2 text-[9px] font-bold text-primary">
                              {item.badge}
                            </span>
                          )}
                        </Link>

                        {/* Collapsed Tooltip on Desktop */}
                        {desktopCollapsed && (
                          <div className="pointer-events-none fixed left-[72px] z-50 hidden rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground shadow-xl opacity-0 transition-opacity group-hover:opacity-100 lg:block">
                            <span>{item.label}</span>
                            <span className="ml-2 text-[10px] text-muted">
                              ({cat.title})
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Collapse Toggle (Desktop only) */}
        <div className="mt-auto hidden border-t border-border/80 p-2 lg:flex">
          <button
            type="button"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
            onClick={() => setDesktopCollapsed((c) => !c)}
            title={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {desktopCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span className="text-xs font-semibold">Collapse Navigation</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
