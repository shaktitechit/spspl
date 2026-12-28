"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  CheckSquare,
  LayoutGrid,
  LifeBuoy,
  Menu,
  MessageSquare,
} from "lucide-react";
import { useGetAttendanceEligibilityQuery } from "@/store/api/attendanceApiSlice";
import { useGetConversationsQuery } from "@/store/api/chatApiSlice";
import { useGetHelpDeskStatsQuery } from "@/store/api/helpDeskApiSlice";

export function MobileBottomNav({
  onOpenMobileDrawer,
}: {
  onOpenMobileDrawer: () => void;
}) {
  const pathname = usePathname();
  const { data: attendanceEligibility } = useGetAttendanceEligibilityQuery();
  const hasAttendanceWorkspace = Boolean(attendanceEligibility?.data?.hasWorkspace);

  const { data: chatConversationsData } = useGetConversationsQuery();
  const totalUnreadChatCount = (chatConversationsData?.items || []).reduce(
    (sum, c) => sum + (c.membership?.unreadCount || 0),
    0
  );

  const { data: helpDeskStats } = useGetHelpDeskStatsQuery(undefined, {
    pollingInterval: 45000,
  });
  const pendingHelpDeskCount =
    (helpDeskStats?.tagged_to_me_open || 0) +
    (helpDeskStats?.solution_proposed_waiting_me || 0);

  const isHomeActive = pathname === "/dashboard";
  const isPlansActive =
    (pathname.startsWith("/dashboard/plans") &&
      !pathname.startsWith("/dashboard/plans/calendar")) ||
    pathname.startsWith("/dashboard/team-plans");
  const isAttendanceActive = pathname.startsWith("/dashboard/attendance");
  const isChatActive = pathname.startsWith("/dashboard/chat");
  const isHelpDeskActive = pathname.startsWith("/dashboard/help-desk");

  const navItems: Array<{
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    badge?: number;
  }> = [
    {
      name: "Overview",
      href: "/dashboard",
      icon: LayoutGrid,
      active: isHomeActive,
    },
    {
      name: "Plans",
      href: "/dashboard/plans",
      icon: CheckSquare,
      active: isPlansActive,
    },
    ...(hasAttendanceWorkspace
      ? [
          {
            name: "Attendance",
            href: "/dashboard/attendance",
            icon: CalendarClock,
            active: isAttendanceActive,
          },
        ]
      : []),
    {
      name: "Chat",
      href: "/dashboard/chat",
      icon: MessageSquare,
      active: isChatActive,
      badge: totalUnreadChatCount > 0 ? totalUnreadChatCount : undefined,
    },
    {
      name: "Help Desk",
      href: "/dashboard/help-desk",
      icon: LifeBuoy,
      active: isHelpDeskActive,
      badge: pendingHelpDeskCount > 0 ? pendingHelpDeskCount : undefined,
    },
  ];

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-border/80 bg-card/90 px-1 py-1.5 backdrop-blur-lg shadow-2xl transition-all duration-200 lg:hidden pb-[calc(env(safe-area-inset-bottom,0px)+0.35rem)]"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
            href={item.href}
            className={`group relative flex flex-1 flex-col items-center justify-center rounded-xl py-1 text-[10px] font-semibold transition-all duration-150 ${
              item.active
                ? "text-primary"
                : "text-muted hover:text-foreground active:scale-95"
            }`}
          >
            {/* Active Indicator Top Pill */}
            {item.active && (
              <span className="absolute -top-1.5 h-1 w-6 rounded-full bg-primary animate-in fade-in zoom-in-75 duration-200" />
            )}

            <div className="relative flex items-center justify-center">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
                  item.active
                    ? "bg-primary/15 text-primary shadow-xs"
                    : "text-muted group-hover:bg-surface-muted/60"
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
              </div>

              {/* Notification / Badge Counter */}
              {item.badge !== undefined && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow-xs animate-pulse">
                  {item.badge > 9 ? "9+" : item.badge}
                </span>
              )}
            </div>

            <span className="mt-0.5 truncate tracking-tight text-[10px] font-medium leading-tight">
              {item.name}
            </span>
          </Link>
        );
      })}

      {/* Menu Drawer Trigger */}
      <button
        type="button"
        onClick={onOpenMobileDrawer}
        className="group relative flex flex-1 flex-col items-center justify-center rounded-xl py-1 text-[10px] font-semibold text-muted hover:text-foreground active:scale-95 transition-all duration-150 cursor-pointer"
        aria-label="Open Menu"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-xl text-muted group-hover:bg-surface-muted/60">
          <Menu className="h-4.5 w-4.5" />
        </div>
        <span className="mt-0.5 truncate tracking-tight text-[10px] font-medium leading-tight">
          Menu
        </span>
      </button>
    </nav>
  );
}
