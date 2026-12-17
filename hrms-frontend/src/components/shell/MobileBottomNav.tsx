"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, LayoutGrid, Menu, Users, Wallet } from "lucide-react";

export function MobileBottomNav({
  onOpenMobileDrawer,
}: {
  onOpenMobileDrawer: () => void;
}) {
  const pathname = usePathname();

  const navItems = [
    {
      name: "Overview",
      href: "/dashboard",
      icon: LayoutGrid,
      active: pathname === "/dashboard",
    },
    {
      name: "Employees",
      href: "/dashboard/employees",
      icon: Users,
      active: pathname.startsWith("/dashboard/employees"),
    },
    {
      name: "Attendance",
      href: "/dashboard/attendance",
      icon: CalendarClock,
      active: pathname.startsWith("/dashboard/attendance"),
    },
    {
      name: "Payroll",
      href: "/dashboard/payroll",
      icon: Wallet,
      active: pathname.startsWith("/dashboard/payroll"),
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
            </div>

            <span className="mt-0.5 truncate tracking-tight text-[10px] font-medium leading-tight">
              {item.name}
            </span>
          </Link>
        );
      })}

      <button
        type="button"
        onClick={onOpenMobileDrawer}
        className="group relative flex flex-1 flex-col items-center justify-center rounded-xl py-1 text-[10px] font-semibold text-muted hover:text-foreground active:scale-95 transition-all duration-150"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-xl text-muted group-hover:bg-surface-muted/60 transition-all">
          <Menu className="h-4.5 w-4.5" />
        </div>
        <span className="mt-0.5 truncate tracking-tight text-[10px] font-medium leading-tight">
          More
        </span>
      </button>
    </nav>
  );
}
