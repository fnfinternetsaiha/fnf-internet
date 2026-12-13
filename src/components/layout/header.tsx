"use client";

import * as React from "react";
import { LogOut, Menu } from "lucide-react";
import { StaffAccount } from "@/lib/services/staff-auth";
import { isSupabaseConfigured } from "@/lib/supabase/client";

interface HeaderProps {
  user?: StaffAccount | null;
  onLogout?: () => void;
  onOpenMobileMenu?: () => void;
}

export function Header({ user, onLogout, onOpenMobileMenu }: HeaderProps) {
  const cloudActive = isSupabaseConfigured();

  return (
    <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-gray-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 px-4 md:px-8 backdrop-blur">
      <div className="flex items-center gap-3">
        {onOpenMobileMenu && (
          <button
            onClick={onOpenMobileMenu}
            className="md:hidden p-2 rounded-lg text-gray-500 hover:text-white hover:bg-zinc-800"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <span className="font-extrabold text-sm md:text-base text-gray-900 dark:text-white">
          Saiha ISP Portal
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
            cloudActive
              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
              : "bg-amber-500/10 text-amber-400 border-amber-500/20"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full animate-pulse ${
              cloudActive ? "bg-emerald-500" : "bg-amber-400"
            }`}
          />
          {cloudActive ? "Supabase Live" : "Local Mode"}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5 pl-3 pr-2 py-1 rounded-xl bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800">
          <div className="h-7 w-7 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold">
            {user?.name?.[0] || "A"}
          </div>
          <div className="text-left hidden sm:block">
            <span className="block text-xs font-bold text-gray-900 dark:text-white leading-tight">
              {user?.name || "Admin"}
            </span>
            <span className="block text-[10px] uppercase font-semibold text-blue-500">
              {user?.role?.replace("_", " ") || "Staff"}
            </span>
          </div>

          {onLogout && (
            <button
              onClick={onLogout}
              title="Sign Out of NOC"
              className="ml-2 p-1.5 text-gray-400 hover:text-red-500 transition rounded-lg hover:bg-gray-200 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}