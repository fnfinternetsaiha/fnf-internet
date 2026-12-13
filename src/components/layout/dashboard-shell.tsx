"use client";

import * as React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import {
  getLoggedInStaff,
  logoutStaff,
  StaffAccount,
  StaffPermissions,
} from "@/lib/services/staff-auth";

interface DashboardShellProps {
  children: React.ReactNode;
  requiredPermission?: keyof StaffPermissions;
}

export function DashboardShell({ children, requiredPermission }: DashboardShellProps) {
  const [currentUser, setCurrentUser] = React.useState<StaffAccount | null>(null);
  const [isAuthenticated, setIsAuthenticated] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleLogout = () => {
    logoutStaff();
    window.location.href = "/staff/login";
  };

  React.useEffect(() => {
    const user = getLoggedInStaff();
    if (!user) {
      window.location.href = "/staff/login";
      return;
    }
    setCurrentUser(user);
    setIsAuthenticated(true);
  }, []);

  if (!isAuthenticated || !currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white text-xs gap-3">
        <div className="h-7 w-7 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <span className="font-semibold text-slate-300">Checking NOC session...</span>
      </div>
    );
  }

  const hasPermission =
    !requiredPermission ||
    currentUser.role === "super_admin" ||
    Boolean(currentUser.permissions?.[requiredPermission]);

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-slate-950 font-sans">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="flex flex-1 flex-col overflow-y-auto">
        <Header
          user={currentUser}
          onLogout={handleLogout}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {hasPermission ? (
            children
          ) : (
            <div className="max-w-md mx-auto mt-16 p-6 rounded-2xl bg-slate-900 border border-red-900/50 text-center space-y-3">
              <ShieldAlert className="h-10 w-10 text-red-500 mx-auto" />
              <h2 className="text-lg font-bold text-white">Access Denied</h2>
              <p className="text-xs text-slate-400">
                He page en tur hian permission i nei lo. Super Admin hnenah permission dil rawh.
              </p>
              <Link
                href="/admin"
                className="inline-block px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-500"
              >
                &larr; Back to Dashboard
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}