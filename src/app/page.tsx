"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowRight,
  CalendarCheck,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  ScanLine,
  Sparkles,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AvatarInitials } from "@/components/ui/avatar-initials";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ReviewStateBadge, StatusBadge } from "@/components/ui/status-badge";
import { db } from "@/lib/db";
import { formatDisplayDate, isSameLocalDay } from "@/lib/utils";

const STATUS_COLORS: Record<string, string> = {
  Pending: "#64748b",
  Shortlisted: "#10b981",
  "Interview Scheduled": "#f59e0b",
  Selected: "#2563eb",
  Rejected: "#ef4444",
};

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid #e2e8f0",
  boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.08)",
  fontSize: "12px",
};

export default function DashboardPage() {
  const candidates = useLiveQuery(
    () => db.candidates.orderBy("scanDate").reverse().toArray(),
    [],
    []
  );
  const scanHistory = useLiveQuery(() => db.scanHistory.toArray(), [], []);

  const stats = useMemo(() => {
    const today = new Date();
    const totalCandidates = candidates.length;
    const totalScanned = Math.max(scanHistory.length, totalCandidates);
    const todaysScans = candidates.filter((c) =>
      isSameLocalDay(c.scanDate, today)
    ).length;
    const shortlisted = candidates.filter(
      (c) => c.status === "Shortlisted" || c.status === "Selected"
    ).length;
    const pendingReviews = candidates.filter(
      (c) => c.reviewState === "Needs Review"
    ).length;
    const approvedCount = candidates.filter(
      (c) => c.reviewState === "Approved"
    ).length;
    const avgOcr =
      candidates.length > 0
        ? Math.round(
            candidates.reduce((acc, c) => acc + (c.ocrConfidence || 0), 0) /
              candidates.length
          )
        : 0;

    return {
      totalCandidates,
      totalScanned,
      todaysScans,
      shortlisted,
      pendingReviews,
      approvedCount,
      avgOcr,
    };
  }, [candidates, scanHistory]);

  const dailyTrendData = useMemo(() => {
    const days: { dateKey: string; label: string; scans: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({
        dateKey: key,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        scans: candidates.filter((c) => isSameLocalDay(c.scanDate, d)).length,
      });
    }
    return days;
  }, [candidates]);

  const statusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of candidates) {
      counts.set(c.status, (counts.get(c.status) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
      color: STATUS_COLORS[name] || "#3b82f6",
    }));
  }, [candidates]);

  const topSkillsData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of candidates) {
      for (const s of c.technicalSkills) {
        counts.set(s, (counts.get(s) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([skill, count]) => ({ skill, count }));
  }, [candidates]);

  const recentCandidates = candidates.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Executive Header Strip */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-gradient-to-br from-white via-white to-blue-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/30 p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/70 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70">
              <Sparkles className="h-3 w-3" /> CVora Recruitment Command
            </div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
              Recruitment Overview
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Capture physical CVs with mobile camera OCR, review extracted candidate profiles side-by-side, and export formatted Excel workbooks offline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button asChild>
              <Link href="/scan">
                <Camera className="h-4 w-4" /> Scan Physical CV
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/upload">
                <Upload className="h-4 w-4" /> Upload Files
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/export">
                <FileSpreadsheet className="h-4 w-4" /> Export Excel
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Onboarding Banner when Empty */}
      {candidates.length === 0 && (
        <Card className="border-blue-200/90 bg-gradient-to-r from-blue-50/80 via-indigo-50/40 to-white dark:border-blue-900 dark:from-blue-950/40 dark:to-slate-900">
          <CardContent className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200 font-semibold text-sm">
                <Sparkles className="h-4 w-4" />
                Ready for Your Recruitment Event
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                Start scanning paper CVs with your mobile camera or upload batch PDFs and images to extract candidate records offline.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button asChild variant="outline" size="sm">
                <Link href="/upload">
                  <Upload className="h-4 w-4" /> Upload CVs
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/scan">
                  <Camera className="h-4 w-4" /> Start Scanning
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Candidates
              </span>
              <span className="h-8 w-8 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-300 flex items-center justify-center">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold mt-2.5 text-slate-900 dark:text-white tabular-nums">
              {stats.totalCandidates}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.approvedCount} finalized profiles
            </p>
          </CardContent>
        </Card>

        <Card className="hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total CVs Scanned
              </span>
              <span className="h-8 w-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                <ScanLine className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold mt-2.5 text-slate-900 dark:text-white tabular-nums">
              {stats.totalScanned}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {stats.avgOcr > 0 ? `Avg OCR ${stats.avgOcr}%` : "Local IndexedDB"}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Today&apos;s Scans
              </span>
              <span className="h-8 w-8 rounded-xl bg-sky-50 dark:bg-sky-950/70 text-sky-600 dark:text-sky-300 flex items-center justify-center">
                <CalendarCheck className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold mt-2.5 text-slate-900 dark:text-white tabular-nums">
              {stats.todaysScans}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Captured today
            </p>
          </CardContent>
        </Card>

        <Card className="hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Shortlisted
              </span>
              <span className="h-8 w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                <UserCheck className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold mt-2.5 text-slate-900 dark:text-white tabular-nums">
              {stats.shortlisted}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Shortlisted &amp; selected
            </p>
          </CardContent>
        </Card>

        <Card className="col-span-2 lg:col-span-1 hover:-translate-y-0.5 hover:shadow-md border-amber-200/70 dark:border-amber-900/60">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Reviews
              </span>
              <span className="h-8 w-8 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                <ClipboardCheck className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold mt-2.5 text-slate-900 dark:text-white tabular-nums">
              {stats.pendingReviews}
            </p>
            <Link
              href="/review"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-1 hover:underline"
            >
              Open Review Queue <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Analytics Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Daily Scanning Activity</CardTitle>
            <CardDescription>CV intake velocity over the last 7 days</CardDescription>
          </CardHeader>
          <CardContent className="h-64 min-w-0 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrendData}>
                <defs>
                  <linearGradient id="scanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#94a3b8"
                  strokeOpacity={0.22}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="scans"
                  name="Scans"
                  stroke="#1d4ed8"
                  strokeWidth={2.5}
                  fill="url(#scanGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Top Technical Skills</CardTitle>
            <CardDescription>Most frequent competencies detected</CardDescription>
          </CardHeader>
          <CardContent className="h-64 min-w-0 w-full">
            {topSkillsData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Scan or upload CVs to see skill breakdown
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topSkillsData} layout="vertical" margin={{ left: 6, right: 12 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#94a3b8"
                    strokeOpacity={0.2}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="skill"
                    width={92}
                    tick={{ fontSize: 11, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="count"
                    name="Candidates"
                    fill="#2563eb"
                    radius={[0, 6, 6, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Pipeline Status</CardTitle>
            <CardDescription>Stage distribution</CardDescription>
          </CardHeader>
          <CardContent className="h-64 min-w-0 w-full flex flex-col">
            {statusData.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                No candidate status data yet
              </div>
            ) : (
              <>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={70}
                        paddingAngle={3}
                      >
                        {statusData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 justify-center pt-1">
                  {statusData.map((s) => (
                    <span
                      key={s.name}
                      className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name} ({s.value})
                    </span>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recently Added Candidates */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <CardTitle>Recently Added Candidates</CardTitle>
            <CardDescription>
              Latest scanned and uploaded resumes across your recruitment batches
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/candidates">
              View Directory <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="pt-2">
          {recentCandidates.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No candidates stored yet. Use <strong>Scan Physical CV</strong> or{" "}
              <strong>Upload Files</strong> to begin.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentCandidates.map((cand) => (
                <div
                  key={cand.candidateId}
                  className="py-3.5 px-2 rounded-xl hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <AvatarInitials
                      name={cand.fullName}
                      seed={cand.candidateId}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {cand.candidateId}
                        </span>
                        <Link
                          href={
                            cand.reviewState === "Needs Review"
                              ? `/review?id=${cand.candidateId}`
                              : `/candidates/${cand.candidateId}`
                          }
                          className="font-semibold text-sm text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 break-words"
                        >
                          {cand.fullName}
                        </Link>
                        <StatusBadge status={cand.status} />
                        <ReviewStateBadge state={cand.reviewState} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="truncate max-w-full sm:max-w-[220px]">
                          {cand.email}
                        </span>
                        <span className="hidden sm:inline">•</span>
                        <span>{cand.phone}</span>
                        <span className="hidden sm:inline">•</span>
                        <span>{formatDisplayDate(cand.scanDate)}</span>
                        {cand.technicalSkills.slice(0, 3).map((sk) => (
                          <Badge
                            key={sk}
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 hidden md:inline-flex"
                          >
                            {sk}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 sm:pl-0">
                    {cand.reviewState === "Needs Review" ? (
                      <Button asChild size="sm" variant="amber">
                        <Link href={`/review?id=${cand.candidateId}`}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Review
                        </Link>
                      </Button>
                    ) : (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/candidates/${cand.candidateId}`}>
                          Profile <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
