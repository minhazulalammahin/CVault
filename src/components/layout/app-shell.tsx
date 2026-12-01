"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BarChart3,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Loader2,
  Menu,
  Moon,
  ScanLine,
  Settings,
  Sun,
  Upload,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { useTheme } from "@/context/theme-context";
import { useScanQueue } from "@/context/scan-queue-context";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { jobs, isProcessing } = useScanQueue();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const pendingReviewsCount =
    useLiveQuery(
      () => db.candidates.where("reviewState").equals("Needs Review").count(),
      []
    ) ?? 0;

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const navItems: NavItem[] = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/scan", label: "Scan CV", icon: Camera },
    { href: "/upload", label: "Upload CV", icon: Upload },
    {
      href: "/review",
      label: "Review Queue",
      icon: ClipboardCheck,
      badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
    },
    { href: "/candidates", label: "Candidates", icon: Users },
    { href: "/history", label: "Scan History", icon: History },
    { href: "/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/export", label: "Excel Export", icon: FileSpreadsheet },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  const mobileBottomItems: NavItem[] = [
    { href: "/", label: "Home", icon: LayoutDashboard },
    { href: "/scan", label: "Scan", icon: Camera },
    { href: "/upload", label: "Upload", icon: Upload },
    { href: "/candidates", label: "Candidates", icon: Users },
    { href: "/export", label: "Export", icon: FileSpreadsheet },
  ];

  const activeJobsCount = jobs.filter(
    (j) => j.status === "queued" || j.status === "processing"
  ).length;
  const activeJob = jobs.find((j) => j.status === "processing");

  const isNavActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white shadow-xs">
            <ScanLine className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
              CV Scanner AI
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Offline Recruitment Suite
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active
                        ? "text-blue-700 dark:text-blue-300"
                        : "text-slate-400 dark:text-slate-500"
                    )}
                  />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <Badge variant="warning" className="px-2 py-0 text-[11px]">
                    {item.badge}
                  </Badge>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              {isOnline ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Local Storage Ready
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  Offline Mode Active
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle color theme"
              className="rounded-md p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Mobile/Tablet Bar + Background OCR Banner */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white">
              <ScanLine className="h-4 w-4" />
            </div>
            <span className="font-bold text-sm text-slate-900 dark:text-white">
              CV Scanner AI
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Local-First OCR &amp; IndexedDB</span>
            <span>•</span>
            <span>Zero Cloud Cost</span>
          </div>

          <div className="flex items-center gap-2">
            {isProcessing && activeJob && (
              <Link
                href="/history"
                className="flex items-center gap-2 rounded-full bg-blue-50 dark:bg-blue-950/70 px-3 py-1 text-xs font-medium text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="hidden sm:inline">
                  OCR: {activeJob.label} ({activeJob.progress}%)
                </span>
                <span className="sm:hidden">{activeJob.progress}%</span>
                {activeJobsCount > 1 && (
                  <span className="opacity-75">+{activeJobsCount - 1}</span>
                )}
              </Link>
            )}

            {pendingReviewsCount > 0 && (
              <Link
                href="/review"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/60 px-3 py-1 text-xs font-medium text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 hover:bg-amber-100"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                {pendingReviewsCount} Needs Review
              </Link>
            )}

            <button
              type="button"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle theme"
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </header>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 top-14 z-30 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 overflow-y-auto p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3.5 py-3 text-sm font-medium",
                    active
                      ? "bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <Badge variant="warning">{item.badge}</Badge>
                  )}
                </Link>
              );
            })}
          </div>
        )}

        {/* Page Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs grid grid-cols-5 h-16">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active
                  ? "text-blue-700 dark:text-blue-400"
                  : "text-slate-500 dark:text-slate-400"
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

