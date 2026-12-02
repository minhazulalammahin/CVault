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

interface NavGroup {
  title: string;
  items: NavItem[];
}

function CVoraLogoMark() {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-700 text-white shadow-[0_2px_8px_rgba(29,78,216,0.35)]">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path
          d="M7 3.5h6.5L18 8v12.5a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 20.5V5A1.5 1.5 0 0 1 7 3.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M13.5 3.5V8H18"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M4 12.5h16"
          stroke="#93C5FD"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

const ROUTE_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/scan": "Scan CV",
  "/upload": "Upload CV",
  "/review": "Review Queue",
  "/candidates": "Candidates",
  "/history": "Scan History",
  "/analytics": "Analytics",
  "/export": "Excel Export",
  "/settings": "Settings",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { jobs, isProcessing } = useScanQueue();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const pendingReviewsCount =
    useLiveQuery(
      () => db.candidates.where("reviewState").equals("Needs Review").count(),
      [],
      0
    );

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

  const navGroups: NavGroup[] = [
    {
      title: "Capture & Intake",
      items: [
        { href: "/", label: "Dashboard", icon: LayoutDashboard },
        { href: "/scan", label: "Scan CV", icon: Camera },
        { href: "/upload", label: "Upload CV", icon: Upload },
        {
          href: "/review",
          label: "Review Queue",
          icon: ClipboardCheck,
          badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
        },
      ],
    },
    {
      title: "Talent Pipeline",
      items: [
        { href: "/candidates", label: "Candidates", icon: Users },
        { href: "/history", label: "Scan History", icon: History },
        { href: "/analytics", label: "Analytics", icon: BarChart3 },
      ],
    },
    {
      title: "Export & System",
      items: [
        { href: "/export", label: "Excel Export", icon: FileSpreadsheet },
        { href: "/settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  const mobileBottomItems: NavItem[] = [
    { href: "/", label: "Home", icon: LayoutDashboard },
    { href: "/scan", label: "Scan", icon: Camera },
    { href: "/upload", label: "Upload", icon: Upload },
    { href: "/candidates", label: "Talent", icon: Users },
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

  const currentPageTitle =
    ROUTE_TITLES[pathname] ||
    (pathname.startsWith("/candidates/") ? "Candidate Profile" : "CVora");

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--background)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md z-30">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-slate-100 dark:border-slate-800/80">
          <Link href="/" className="flex items-center gap-3 min-w-0 group">
            <CVoraLogoMark />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
                  CVora
                </span>
                <span className="rounded-md bg-blue-50 dark:bg-blue-950 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/70">
                  AI
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Recruitment &amp; CV Vault
              </p>
            </div>
          </Link>
        </div>

        <nav
          aria-label="Primary Sidebar Navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "group relative flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                        active
                          ? "bg-blue-50/90 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200 shadow-[inset_0_0_0_1px_rgba(37,99,235,0.12)]"
                          : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                      )}
                    >
                      {active && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-blue-600 dark:bg-blue-400" />
                      )}
                      <span className="flex items-center gap-3">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0 transition-colors",
                            active
                              ? "text-blue-700 dark:text-blue-300"
                              : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"
                          )}
                        />
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <Badge
                          variant="warning"
                          className="px-2 py-0 text-[11px] font-semibold tabular-nums"
                        >
                          {item.badge}
                        </Badge>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Status Card */}
        <div className="p-3.5 border-t border-slate-100 dark:border-slate-800/80">
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                {isOnline ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="truncate">Local-First Ready</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span className="truncate">Offline Mode</span>
                  </>
                )}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Zero-API Browser OCR
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label="Toggle color theme"
              className="rounded-lg p-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white shadow-2xs transition-colors cursor-pointer"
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
      <div className="flex-1 min-w-0 w-full lg:pl-64 flex flex-col min-h-screen">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-slate-200/75 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md px-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden min-w-0">
            <Link href="/" className="flex items-center gap-2 min-w-0">
              <CVoraLogoMark />
              <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white truncate">
                CVora
              </span>
            </Link>
          </div>

          <div className="hidden lg:flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
              CVora Workspace
            </span>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
              {currentPageTitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            {isProcessing && activeJob && (
              <Link
                href="/history"
                className="flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/70 px-2.5 py-1.5 text-xs font-medium text-blue-800 dark:text-blue-200 border border-blue-200/80 dark:border-blue-800 transition-colors hover:bg-blue-100 max-w-[140px] sm:max-w-[260px]"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span className="hidden sm:inline truncate tabular-nums">
                  {activeJob.label} ({activeJob.progress}%)
                </span>
                <span className="sm:hidden tabular-nums">
                  {activeJob.progress}%
                </span>
                {activeJobsCount > 1 && (
                  <span className="opacity-75 shrink-0">+{activeJobsCount - 1}</span>
                )}
              </Link>
            )}

            {pendingReviewsCount > 0 && (
              <Link
                href="/review"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/60 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800 hover:bg-amber-100 transition-colors"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                {pendingReviewsCount} Pending Review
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
          <div className="lg:hidden fixed inset-0 top-16 z-30 bg-white/98 dark:bg-slate-900/98 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 overflow-y-auto p-4 pb-24 space-y-5 animate-fade-in">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-medium transition-colors",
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
            ))}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between px-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {isOnline ? "Local Storage Active" : "Offline Mode Active"}
              </span>
              <span>CVora v1.0</span>
            </div>
          </div>
        )}

        {/* Page Container */}
        <main className="flex-1 min-w-0 px-3.5 py-4 sm:px-6 sm:py-7 lg:px-8 lg:py-8 pb-24 lg:pb-12 max-w-[1380px] w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-slate-200/90 dark:border-slate-800 bg-white/92 dark:bg-slate-900/92 backdrop-blur-md grid grid-cols-5 h-16 px-1"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 rounded-xl my-1 text-[11px] font-medium transition-colors",
                active
                  ? "text-blue-700 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40"
                  : "text-slate-500 dark:text-slate-400"
              )}
            >
              <Icon className={cn("h-5 w-5", active && "scale-105")} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
