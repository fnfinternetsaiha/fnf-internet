"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  RefreshCw,
  AlertTriangle,
  MapPin,
  BookOpen,
  UserCog,
  Wifi,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { getLoggedInStaff, StaffAccount } from "@/lib/services/staff-auth";

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const [user, setUser] = React.useState<StaffAccount | null>(null);

  React.useEffect(() => {
    setUser(getLoggedInStaff());
  }, []);

  const isSuperAdmin = user?.role === "super_admin";
  const perms = user?.permissions;

  const navItems = [
    { label: "Overview", href: "/admin", icon: LayoutDashboard, visible: true },
    {
      label: "Customers & Bookings",
      href: "/customers",
      icon: Users,
      visible: isSuperAdmin || Boolean(perms?.can_manage_customers),
    },
    {
      label: "Payments",
      href: "/payments",
      icon: CreditCard,
      visible: isSuperAdmin || Boolean(perms?.can_approve_payments),
    },
    {
      label: "Recharge Queue",
      href: "/recharge-queue",
      icon: RefreshCw,
      visible: isSuperAdmin || Boolean(perms?.can_manage_recharge),
    },
    {
      label: "Complaints / LOS",
      href: "/complaints",
      icon: AlertTriangle,
      visible: isSuperAdmin || Boolean(perms?.can_track_complaints),
    },
    {
      label: "Network Map",
      href: "/network-map",
      icon: MapPin,
      visible:
        isSuperAdmin ||
        Boolean(perms?.can_track_complaints) ||
        Boolean(perms?.can_manage_customers),
    },
    {
      label: "Cashbook",
      href: "/cashbook",
      icon: BookOpen,
      visible: isSuperAdmin || Boolean(perms?.can_view_finance),
    },
    {
      label: "Staff & Roles",
      href: "/staff",
      icon: UserCog,
      visible: isSuperAdmin || Boolean(perms?.can_manage_staff),
    },
  ];

  const navContent = (
    <div className="flex flex-col justify-between h-full">
      <div>
        <div className="h-16 flex items-center justify-between px-6 border-b border-gray-200 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shadow-md shadow-blue-500/20">
              <Wifi className="h-4 w-4" />
            </div>
            <div>
              <span className="font-extrabold text-sm text-gray-900 dark:text-white block leading-tight">
                FNF SAIHA
              </span>
              <span className="text-[10px] text-gray-400 uppercase tracking-widest block font-bold">
                Network NOC
              </span>
            </div>
          </div>

          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-zinc-800"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="p-3 space-y-1">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onCloseMobile}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all",
                    isActive
                      ? "bg-blue-600 text-white shadow-md shadow-blue-500/25"
                      : "text-gray-600 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-900 hover:text-gray-900 dark:hover:text-white"
                  )}
                >
                  <Icon className="h-4 w-4 flex-shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
        </nav>
      </div>

      <div className="p-4 border-t border-gray-100 dark:border-zinc-800 text-[11px] text-gray-400">
        Saiha Headquarters &bull; Fiber ISP System v2.0
      </div>
    </div>
  );

  return (
    <>
      <aside className="w-64 border-r border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hidden md:flex flex-col flex-shrink-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onCloseMobile} />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white dark:bg-zinc-950 border-r border-gray-200 dark:border-zinc-800 h-full">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}